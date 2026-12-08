import { describe, expect, it, beforeAll } from "vitest";
import { env } from "../src/config/env.js";
import { pool } from "../src/db/pool.js";
import { handleSearchKnowledge } from "../src/mcp/toolHandlers.js";

const dbAvailable = await pool
  .query("SELECT 1")
  .then(() => true)
  .catch(() => false);

async function embeddingAvailable() {
  try {
    const response = await fetch(`${env.EMBEDDING_SERVICE_URL}/health`);
    return response.ok;
  } catch {
    return false;
  }
}

const stackReady = dbAvailable && (await embeddingAvailable());
const describeIntegration = stackReady ? describe : describe.skip;

describeIntegration("search knowledge integration", () => {
  let hrTeam;

  beforeAll(async () => {
    const teams = await pool.query("SELECT id, slug FROM teams WHERE slug = 'hr'");
    hrTeam = teams.rows[0];
  });

  it("finds HR leave content for an HR-scoped search", async () => {
    const result = await handleSearchKnowledge(
      { id: hrTeam.id, slug: "hr", name: "HR" },
      "annual leave days"
    );

    expect(result.results?.length).toBeGreaterThan(0);
    expect(result.results[0].document.sourcePath).toContain("leave");
  });
});