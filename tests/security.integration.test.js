import { randomBytes } from "node:crypto";
import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthenticate } from "../src/api/middleware/authenticate.js";
import { pool } from "../src/db/pool.js";
import { migrate } from "../scripts/migrate.js";
import { hashApiKey } from "../src/services/apiKeyHash.js";
import { findTeamByApiKey } from "../src/services/apiKeys.js";
import { canReadDocumentTeam, listReadableDocuments } from "../src/services/access.js";
import { recordAudit } from "../src/services/audit.js";

const dbAvailable = await pool
  .query("SELECT 1")
  .then(() => true)
  .catch(() => false);

const describeIntegration = dbAvailable ? describe : describe.skip;

const suffix = randomBytes(6).toString("hex");
const engineeringKey = `ska_test_engineering_${suffix}`;
const hrKey = `ska_test_hr_${suffix}`;

let engineeringTeamId;
let hrTeamId;
let engineeringKeyId;
let startedAt;

function protectedApp() {
  const app = express();
  app.use(createAuthenticate());
  app.get("/protected", (req, res) => {
    res.status(200).json({ team: req.team.slug });
  });
  return app;
}

describeIntegration("security integration", () => {
  beforeAll(async () => {
    startedAt = new Date();
    await migrate();

    const teams = await pool.query("SELECT id, slug FROM teams");
    engineeringTeamId = teams.rows.find((team) => team.slug === "engineering").id;
    hrTeamId = teams.rows.find((team) => team.slug === "hr").id;

    const engineeringInsert = await pool.query(
      `INSERT INTO api_keys (team_id, key_hash, label)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [engineeringTeamId, hashApiKey(engineeringKey), `test:${suffix}:engineering`]
    );
    engineeringKeyId = engineeringInsert.rows[0].id;

    await pool.query(
      `INSERT INTO api_keys (team_id, key_hash, label)
       VALUES ($1, $2, $3)`,
      [hrTeamId, hashApiKey(hrKey), `test:${suffix}:hr`]
    );

    await pool.query(
      `INSERT INTO documents (team_id, title, source_path)
       VALUES ($1, 'Engineering runbook', $2), ($3, 'HR handbook', $4)`,
      [
        engineeringTeamId,
        `documents/engineering/runbook-${suffix}.docx`,
        hrTeamId,
        `documents/hr/handbook-${suffix}.pdf`
      ]
    );
  });

  afterAll(async () => {
    await pool.query("DELETE FROM documents WHERE source_path LIKE $1", [`%${suffix}%`]);
    await pool.query("DELETE FROM api_keys WHERE label LIKE $1", [`test:${suffix}:%`]);
    await pool.query(
      `DELETE FROM audit_logs
       WHERE created_at >= $1
         AND (query = $2 OR (tool = 'authenticate' AND query = ''))`,
      [startedAt, `question-${suffix}`]
    );
    await pool.end();
  });

  describe("team access", () => {
    it("stores four teams and general cross-team read access only", async () => {
      const teams = await pool.query("SELECT slug FROM teams ORDER BY slug");
      expect(teams.rows.map((row) => row.slug)).toEqual([
        "engineering",
        "finance",
        "general",
        "hr"
      ]);

      const crossAccess = await pool.query(
        `SELECT COUNT(*)::int AS count
         FROM team_document_access AS access
         JOIN teams AS reader ON reader.id = access.team_id
         JOIN teams AS owner ON owner.id = access.document_team_id
         WHERE reader.slug <> owner.slug`
      );

      expect(crossAccess.rows[0].count).toBe(3);
    });

    it("returns only the caller team's documents", async () => {
      expect(await canReadDocumentTeam(engineeringTeamId, engineeringTeamId)).toBe(true);
      expect(await canReadDocumentTeam(engineeringTeamId, hrTeamId)).toBe(false);

      const visible = await listReadableDocuments(engineeringTeamId);
      const titles = visible
        .filter((document) => document.source_path.includes(suffix))
        .map((document) => document.title);

      expect(titles).toEqual(["Engineering runbook"]);
    });
  });

  describe("API keys", () => {
    it("resolves a team from the key hash and ignores a revoked key", async () => {
      const team = await findTeamByApiKey(engineeringKey);
      expect(team).toMatchObject({ id: engineeringTeamId, slug: "engineering" });
      expect(team.key_hash).toBeUndefined();

      expect(await findTeamByApiKey("ska_missing")).toBeNull();

      await pool.query("UPDATE api_keys SET revoked_at = now() WHERE id = $1", [engineeringKeyId]);
      expect(await findTeamByApiKey(engineeringKey)).toBeNull();
      await pool.query("UPDATE api_keys SET revoked_at = NULL WHERE id = $1", [engineeringKeyId]);
    });
  });

  describe("audit log", () => {
    it("stores the call without a place for keys or document content", async () => {
      const columns = await pool.query(
        `SELECT column_name
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'audit_logs'
         ORDER BY column_name`
      );

      expect(columns.rows.map((row) => row.column_name)).toEqual([
        "created_at",
        "id",
        "outcome",
        "query",
        "team_id",
        "tool"
      ]);

      await recordAudit({
        teamId: hrTeamId,
        tool: "search_knowledge",
        query: `question-${suffix}`,
        outcome: "not_found"
      });

      const stored = await pool.query(
        "SELECT team_id, tool, query, outcome FROM audit_logs WHERE query = $1",
        [`question-${suffix}`]
      );

      expect(stored.rows).toEqual([
        {
          team_id: hrTeamId,
          tool: "search_knowledge",
          query: `question-${suffix}`,
          outcome: "not_found"
        }
      ]);
    });
  });

  describe("authentication middleware", () => {
    it("accepts a bearer key and rejects missing or unknown keys the same way", async () => {
      const app = protectedApp();

      const allowed = await request(app)
        .get("/protected")
        .set("Authorization", `Bearer ${hrKey}`);

      expect(allowed.status).toBe(200);
      expect(allowed.body).toEqual({ team: "hr" });

      const missing = await request(app).get("/protected");
      const unknown = await request(app)
        .get("/protected")
        .set("X-Api-Key", `ska_unknown_${suffix}`);

      expect(missing.status).toBe(401);
      expect(unknown.status).toBe(401);
      expect(missing.body).toEqual({ error: "unauthorized" });
      expect(unknown.body).toEqual(missing.body);
      expect(JSON.stringify(unknown.body)).not.toContain(suffix);

      const leaked = await pool.query(
        "SELECT COUNT(*)::int AS count FROM audit_logs WHERE query LIKE $1 OR tool LIKE $1",
        [`%${suffix}%`]
      );
      expect(leaked.rows[0].count).toBe(1);
    });
  });
});