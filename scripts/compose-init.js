import path from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "./migrate.js";
import { seedDevKeys } from "./seed-dev-keys.js";
import { ingestCorpus } from "./ingest.js";
import { pool } from "../src/db/pool.js";

export async function composeInit() {
  console.log("Running migrations...");
  await migrate();

  console.log("Seeding dev API keys (per team)...");
  await seedDevKeys();

  console.log("Ingesting document corpus...");
  const summary = await ingestCorpus();
  console.log(JSON.stringify(summary, null, 2));

  console.log("Setup complete. Dev API keys are in .dev-api-keys.json (if generated).");
}

function isDirectRun() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

if (isDirectRun()) {
  composeInit()
    .then(async () => {
      await pool.end();
    })
    .catch(async (error) => {
      console.error(error.message);
      await pool.end();
      process.exit(1);
    });
}