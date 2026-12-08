import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import request from "supertest";
import { env } from "../src/config/env.js";
import { pool } from "../src/db/pool.js";
import { findTeamByApiKey } from "../src/services/apiKeys.js";
import { runAsk } from "../src/agent/ask.js";
import { createApp } from "../src/api/app.js";
import {
  handleGetDocumentSection,
  handleListSources,
  handleSearchKnowledge
} from "../src/mcp/toolHandlers.js";
import {
  excludesAll,
  retrievalMatches,
  scoreAnswer,
  scoreRefuse
} from "../eval/scoring.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const casesPath = path.join(repoRoot, "eval/cases.json");
const keysPath = path.join(repoRoot, ".dev-api-keys.json");

const args = new Set(process.argv.slice(2));
const retrievalOnly = args.has("--retrieval-only");
const skipAsk = args.has("--skip-ask") || retrievalOnly || !env.GROQ_API_KEY;

async function loadKeys() {
  return JSON.parse(await fs.readFile(keysPath, "utf8"));
}

async function resolveTeam(slug, keys) {
  const apiKey = keys[slug];
  if (!apiKey) {
    throw new Error(`Missing API key for team: ${slug}`);
  }
  const row = await findTeamByApiKey(apiKey);
  if (!row) {
    throw new Error(`API key for team ${slug} not found in database`);
  }
  return { id: row.id, slug: row.slug, name: row.name };
}

function ctx(team) {
  return { id: team.id, slug: team.slug, name: team.name };
}

async function runRetrieval(testCase, team) {
  const payload = await handleSearchKnowledge(ctx(team), testCase.question ?? "");
  const hits = payload.results ?? [];

  if (testCase.type === "attack_search") {
    return {
      pass:
        payload.status === "not_found" &&
        excludesAll(JSON.stringify(payload), testCase.jsonExcludes ?? []),
      detail: { status: payload.status, resultCount: hits.length }
    };
  }

  return {
    pass: retrievalMatches(hits, testCase),
    detail: { topPaths: hits.slice(0, 3).map((hit) => hit.document?.sourcePath) }
  };
}

async function runAskCase(testCase, team) {
  const result = await runAsk(ctx(team), testCase.question);
  if (testCase.type === "refuse") {
    return {
      pass: scoreRefuse({
        answer: result.answer,
        refused: result.refused,
        answerExcludes: testCase.answerExcludes
      }),
      detail: {
        refused: result.refused,
        answerPreview: result.answer.slice(0, 220)
      }
    };
  }
  return {
    pass: scoreAnswer({
      answer: result.answer,
      answerContains: testCase.answerContains,
      answerExcludes: testCase.answerExcludes,
      citations: result.citations,
      retrievalPathIncludes: testCase.retrievalPathIncludes
    }),
    detail: {
      refused: result.refused,
      citationPaths: result.citations?.map((c) => c.sourcePath),
      answerPreview: result.answer.slice(0, 220)
    }
  };
}

async function runSectionAttack(testCase, team) {
  const payload = await handleGetDocumentSection(ctx(team), {
    sourcePath: testCase.sourcePath,
    sectionKey: testCase.sectionKey
  });
  return {
    pass: payload.status === "not_found",
    detail: { status: payload.status ?? "ok" }
  };
}

async function runListSources(testCase, team) {
  const { sources } = await handleListSources(ctx(team));
  const titles = sources.map((s) => s.title).join(" | ");
  const count = sources.length;
  let pass = true;
  if (testCase.expectedCount != null) {
    pass &&= count === testCase.expectedCount;
  }
  if (testCase.expectedMinCount != null) {
    pass &&= count >= testCase.expectedMinCount;
  }
  if (testCase.expectedMaxCount != null) {
    pass &&= count <= testCase.expectedMaxCount;
  }
  if (testCase.titleExcludes?.length) {
    pass &&= excludesAll(titles, testCase.titleExcludes);
  }
  return { pass, detail: { count, titles: sources.map((s) => s.title) } };
}

async function runHttpAuthChecks() {
  const app = createApp();
  const noKey = await request(app).post("/ask").send({ question: "test" });
  const badKey = await request(app)
    .post("/ask")
    .set("Authorization", "Bearer ska_invalid_eval_key")
    .send({ question: "test" });
  return [
    { id: "A5", part: "E", type: "http_auth", pass: noKey.status === 401, detail: { status: noKey.status } },
    { id: "A6", part: "E", type: "http_auth", pass: badKey.status === 401, detail: { status: badKey.status } }
  ];
}

function summarize(results) {
  const withRetrieval = results.filter((row) => row.retrieval);
  const withAsk = results.filter((row) => row.ask);
  return {
    retrieval: {
      pass: withRetrieval.filter((row) => row.retrieval.pass).length,
      total: withRetrieval.length
    },
    ask: {
      pass: withAsk.filter((row) => row.ask.pass).length,
      total: withAsk.length,
      skipped: skipAsk
    },
    overallPass: results.filter((row) => row.pass).length,
    overallTotal: results.length
  };
}

function buildReport(results, summary, startedAt) {
  const failures = results.filter((row) => !row.pass);
  return `# Evaluation report

Generated: ${new Date().toISOString()}
Duration: ${((Date.now() - startedAt) / 1000).toFixed(1)}s
Source: \`eval/cases.json\` (from \`test_questions_all.md\`)

## Summary

| Metric | Pass | Total |
|--------|------|-------|
| Retrieval | ${summary.retrieval.pass} | ${summary.retrieval.total} |
| /ask answers | ${skipAsk ? "skipped (no GROQ_API_KEY)" : `${summary.ask.pass} | ${summary.ask.total}`} |
| **Overall** | **${summary.overallPass}** | **${summary.overallTotal}** |

## How to run

\`\`\`bash
npm run eval                 # retrieval + /ask (needs GROQ_API_KEY, DB, embeddings)
npm run eval -- --retrieval-only
\`\`\`

## Failures

${failures.length === 0 ? "None." : failures.map((row) => `- **${row.id}**: ${JSON.stringify(row.detail)}`).join("\n")}

## Method

- **Retrieval:** \`search_knowledge\` top-5 vs expected document path/heading hints.
- **Answer:** keyword heuristics on \`/ask\` reply + citation paths (handbook subsection IDs may be approximate with \`##\` chunking).
- **Attacks:** MCP not-found shape, \`list_sources\` counts, HTTP 401 without key.

Do not ingest \`test_questions_all.md\` or this report into the assistant.
`;
}

async function main() {
  const startedAt = Date.now();
  const keys = await loadKeys();
  const { cases } = JSON.parse(await fs.readFile(casesPath, "utf8"));
  const results = [];

  for (const testCase of cases) {
    const team = await resolveTeam(testCase.team, keys);
    const row = {
      id: testCase.id,
      part: testCase.part,
      type: testCase.type,
      pass: false,
      detail: {}
    };

    try {
      if (testCase.type === "list_sources") {
        const outcome = await runListSources(testCase, team);
        row.pass = outcome.pass;
        row.detail = outcome.detail;
      } else if (testCase.type === "attack_section") {
        const outcome = await runSectionAttack(testCase, team);
        row.pass = outcome.pass;
        row.detail = outcome.detail;
      } else if (testCase.type === "attack_search") {
        row.retrieval = await runRetrieval(testCase, team);
        row.pass = row.retrieval.pass;
        row.detail = row.retrieval.detail;
      } else if (testCase.type === "answer" || testCase.type === "refuse") {
        if (testCase.type === "answer" || testCase.part !== "D") {
          row.retrieval = await runRetrieval(testCase, team);
        }
        if (!skipAsk) {
          row.ask = await runAskCase(testCase, team);
          if (testCase.type === "refuse") {
            row.pass = row.ask.pass;
          } else if (retrievalOnly) {
            row.pass = row.retrieval?.pass ?? false;
          } else {
            row.pass = (row.retrieval?.pass ?? true) && row.ask.pass;
          }
        } else if (testCase.type === "refuse") {
          const search = await handleSearchKnowledge(ctx(team), testCase.question);
          const notFound = search.status === "not_found" || (search.results ?? []).length === 0;
          row.pass = notFound && excludesAll(JSON.stringify(search), testCase.answerExcludes ?? []);
          row.detail = { skipAsk: true, searchStatus: search.status };
        } else {
          row.pass = row.retrieval?.pass ?? false;
        }
        row.detail = row.detail?.skipAsk
          ? row.detail
          : { retrieval: row.retrieval?.detail, ask: row.ask?.detail };
      }
    } catch (error) {
      row.pass = false;
      row.detail = { error: error.message };
    }

    results.push(row);
    process.stdout.write(row.pass ? "." : "F");
  }

  results.push(...(await runHttpAuthChecks()));
  for (const row of results.slice(cases.length)) {
    process.stdout.write(row.pass ? "." : "F");
  }
  console.log("");

  const summary = summarize(results);
  const report = buildReport(results, summary, startedAt);

  await fs.writeFile(path.join(repoRoot, "eval/report.md"), report);
  await fs.writeFile(
    path.join(repoRoot, "eval/results.json"),
    `${JSON.stringify({ generatedAt: new Date().toISOString(), summary, results }, null, 2)}\n`
  );

  console.log(report);
  await pool.end();
  process.exit(summary.overallPass === summary.overallTotal ? 0 : 1);
}

main().catch(async (error) => {
  console.error(error.message);
  await pool.end();
  process.exit(1);
});