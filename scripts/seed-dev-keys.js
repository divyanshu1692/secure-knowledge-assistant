import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "../src/config/env.js";
import { TEAMS } from "../src/config/teams.js";
import { pool } from "../src/db/pool.js";
import { hashApiKey } from "../src/services/apiKeyHash.js";

const keyFile = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.dev-api-keys.json"
);

function generateKey() {
  return `ska_${randomBytes(32).toString("base64url")}`;
}

export async function seedDevKeys() {
  let stored = {};

  try {
    stored = JSON.parse(await fs.readFile(keyFile, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }

  const keys = {};

  for (const team of TEAMS) {
    const fromEnv = env[team.envKey];
    if (fromEnv) {
      keys[team.slug] = fromEnv;
    } else if (typeof stored[team.slug] === "string" && stored[team.slug]) {
      keys[team.slug] = stored[team.slug];
    } else {
      keys[team.slug] = generateKey();
    }
  }

  const unique = new Set(Object.values(keys));
  if (unique.size !== TEAMS.length) {
    throw new Error("Each team needs a distinct dev API key");
  }

  await fs.writeFile(keyFile, `${JSON.stringify(keys, null, 2)}\n`, { mode: 0o600 });
  await fs.chmod(keyFile, 0o600);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM api_keys WHERE label LIKE 'dev:%'");

    for (const team of TEAMS) {
      const inserted = await client.query(
        `INSERT INTO api_keys (team_id, key_hash, label)
         SELECT id, $2, $3 FROM teams WHERE slug = $1`,
        [team.slug, hashApiKey(keys[team.slug]), `dev:${team.slug}`]
      );

      if (inserted.rowCount !== 1) {
        throw new Error(`Team not found: ${team.slug}`);
      }
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

function isDirectRun() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

if (isDirectRun()) {
  seedDevKeys()
    .then(async () => {
      console.log("Seeded one dev API key per team. Keys are in .dev-api-keys.json");
      await pool.end();
    })
    .catch(async (error) => {
      console.error(error.message);
      await pool.end();
      process.exit(1);
    });
}
