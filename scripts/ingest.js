import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../src/db/pool.js";
import { parseMarkdownDocument } from "../src/retrieval/parseDocument.js";
import { embedTexts, embeddingToPgVector } from "../src/retrieval/embeddings.js";
import { migrate } from "./migrate.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const documentsDir = path.join(repoRoot, "documents");
const EMBED_BATCH = 32;

async function listMarkdownFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listMarkdownFiles(fullPath)));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      files.push(fullPath);
    }
  }

  return files.sort();
}

async function loadTeamIds() {
  const result = await pool.query("SELECT id, slug FROM teams");
  const bySlug = new Map(result.rows.map((row) => [row.slug, row.id]));
  return bySlug;
}

export async function ingestCorpus({
  rootDir = documentsDir,
  embed = embedTexts
} = {}) {
  await migrate();
  const teamIds = await loadTeamIds();
  const files = await listMarkdownFiles(rootDir);
  let documentsUpserted = 0;
  let sectionsWritten = 0;

  for (const absolutePath of files) {
    const sourcePath = path.relative(repoRoot, absolutePath).split(path.sep).join("/");
    const raw = await fs.readFile(absolutePath, "utf8");
    const parsed = parseMarkdownDocument(raw, sourcePath);
    const teamId = teamIds.get(parsed.teamSlug);

    if (!teamId) {
      throw new Error(`Unknown team slug "${parsed.teamSlug}" for ${sourcePath}`);
    }

    const documentResult = await pool.query(
      `INSERT INTO documents (team_id, title, source_path, version, document_date)
       VALUES ($1, $2, $3, $4, $5::date)
       ON CONFLICT (source_path) DO UPDATE
       SET team_id = EXCLUDED.team_id,
           title = EXCLUDED.title,
           version = EXCLUDED.version,
           document_date = EXCLUDED.document_date
       RETURNING id`,
      [
        teamId,
        parsed.title,
        sourcePath,
        parsed.version,
        parsed.documentDate || null
      ]
    );

    const documentId = documentResult.rows[0].id;
    documentsUpserted += 1;

    await pool.query("DELETE FROM sections WHERE document_id = $1", [documentId]);

    for (let offset = 0; offset < parsed.sections.length; offset += EMBED_BATCH) {
      const batch = parsed.sections.slice(offset, offset + EMBED_BATCH);
      const texts = batch.map((section) => {
        const heading = section.heading ? `${section.heading}\n` : "";
        return `${heading}${section.content}`;
      });
      const embeddings = await embed(texts);

      for (let index = 0; index < batch.length; index += 1) {
        const section = batch[index];
        await pool.query(
          `INSERT INTO sections (
             document_id,
             section_key,
             heading,
             content,
             ordinal,
             embedding
           )
           VALUES ($1, $2, $3, $4, $5, $6::vector)`,
          [
            documentId,
            section.sectionKey,
            section.heading,
            section.content,
            section.ordinal,
            embeddingToPgVector(embeddings[index])
          ]
        );
        sectionsWritten += 1;
      }
    }
  }

  return { files: files.length, documentsUpserted, sectionsWritten };
}

function isDirectRun() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

if (isDirectRun()) {
  ingestCorpus()
    .then(async (summary) => {
      console.log(JSON.stringify(summary, null, 2));
      await pool.end();
    })
    .catch(async (error) => {
      console.error(error.message);
      await pool.end();
      process.exit(1);
    });
}