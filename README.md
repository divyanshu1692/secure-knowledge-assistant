# Secure Knowledge Assistant

This project answers employee questions from internal policies and handbooks. Every answer should cite the source section. Access is enforced on the server by API key (HR vs finance vs general), and if nothing relevant is available—or the user is not allowed to see it—the assistant responds with a plain “I don’t know” instead of leaking titles or snippets.

You can talk to it over HTTP (`POST /ask`) or wire it into Claude via MCP. The assignment spec is in [requirement.md](./requirement.md); build status lives in [task.md](./task.md).

## Layout

The Node API and auth middleware sit under `src/api/`. The LangGraph agent is in `src/agent/`. Ingestion and vector search are in `src/retrieval/` plus `scripts/ingest.js`. MCP stdio server is `src/mcp/`. Embeddings are a small Python service in `embedding-service/` (FastEmbed on ONNX). Sample markdown lives in `documents/` (12 files). There is a Vite/React chat demo in `web/`. Evaluation questions are mirrored in `eval/cases.json`; the answer key file `test_questions_all.md` is for grading only—do not ingest it.

## How it fits together

```mermaid
flowchart LR
  UI[Demo UI :5173]
  Client[HTTP / MCP clients]
  API[Node API :3000]
  MCP[MCP stdio]
  Agent[LangGraph agent]
  DB[(Postgres + pgvector)]
  Emb[Embeddings :8000]

  UI -->|/api proxy| API
  Client -->|Bearer API key| API
  Client -->|SKA_MCP_API_KEY| MCP
  API --> Agent
  Agent --> DB
  Agent --> Emb
  MCP --> DB
  MCP --> Emb
```

For `/ask`, the graph retrieves sections, may rewrite the query once if hits look weak, retrieves again, then either composes an answer with citations or refuses. MCP tools hit the same database and embedding service; the user’s team always comes from the API key, never from the question text.

## Before you run anything

You will want Docker with Compose v2 for the easy path. Node 20+ is enough for the API and tests. If you run the embedding service on the host instead of in Docker, use Python 3.12 (`embedding-service/setup-venv.sh` assumes that).

Groq is used for the final answer step on `/ask`. Search and MCP tools do not need it, but chatting through the agent does.

Copy the example env and create an empty file for generated dev keys (Docker bind-mounts it):

```bash
cp .env.example .env
touch .dev-api-keys.json
```

Open `.env` and set at least `POSTGRES_PASSWORD` and `GROQ_API_KEY`. Match `DATABASE_URL` to your Postgres user/password/db name. For local Node (not inside Compose), keep `EMBEDDING_SERVICE_URL=http://localhost:8000`. The Compose file points the API container at `http://embeddings:8000` for you. Optional: `GROQ_MODEL` defaults to `openai/gpt-oss-20b`. Do not commit `.env` or `.dev-api-keys.json`.

## Running everything with Docker

This is what I use day to day: Postgres with pgvector, the embedding container, and the API.

```bash
cp .env.example .env
# edit POSTGRES_PASSWORD and GROQ_API_KEY

touch .dev-api-keys.json

docker compose up -d --build
npm run compose:setup
```

`npm run compose:setup` is the same as `docker compose --profile setup run --rm setup`. It migrates the schema, writes per-team keys into `.dev-api-keys.json`, and ingests everything under `documents/`.

Sanity checks:

```bash
cat .dev-api-keys.json
curl -s http://127.0.0.1:3000/health
curl -s http://127.0.0.1:8000/health
```

Try a question with the HR key:

```bash
curl -s -X POST http://127.0.0.1:3000/ask \
  -H "Authorization: Bearer $(jq -r .hr .dev-api-keys.json)" \
  -H "Content-Type: application/json" \
  -d '{"question":"How many days of annual leave do employees get?"}'
```

Ports: API on 3000, embeddings on 8000, Postgres on 5432 (all bound to localhost). If you change documents, run `npm run compose:setup` again. `docker compose down` stops containers; add `-v` only if you intend to wipe the database volume.

## Running on the host (Postgres in Docker)

Sometimes it is easier to debug the Node or Python processes directly. I usually still let Docker run Postgres (and often embeddings).

Terminal 1:

```bash
docker compose up -d postgres embeddings
```

Terminal 2, if you are not using the Docker embeddings service:

```bash
cd embedding-service
bash setup-venv.sh
source .venv/bin/activate
uvicorn main:app --host 127.0.0.1 --port 8000
```

Terminal 3:

```bash
npm ci
npm run migrate
npm run seed:dev-keys
npm run ingest
npm run dev
```

The API listens on http://127.0.0.1:3000. Use `npm start` if you do not want nodemon.

## Demo UI

Under `web/` there is a single-page chat. Vite proxies `/api` to port 3000, so the API has to be up first—otherwise the browser shows a generic 500 and the Vite log will say `ECONNREFUSED` on 127.0.0.1:3000.

Start the API (Compose `api` service or `npm run dev` in the repo root), then in another terminal:

```bash
cd web && npm ci && npm run dev
```

Open http://127.0.0.1:5173. From the root you can also run `npm run dev:web`. Paste a key from `.dev-api-keys.json`. The team dropdown is only there to help you remember which key you pasted; authorization is entirely the Bearer token. Keys are kept in session storage for that tab. For a static build, `npm run build:web`; without the dev proxy set `VITE_API_BASE=http://127.0.0.1:3000` in `web/.env`.

## MCP

Point `SKA_MCP_API_KEY` at one of the dev team keys and run the stdio server:

```bash
SKA_MCP_API_KEY="$(jq -r .hr .dev-api-keys.json)" npm run mcp
```

Exposed tools: `list_sources`, `get_document_section`, `search_knowledge`.

## Tests and evaluation

```bash
npm test
```

With Postgres running and data ingested, integration tests should pass (roughly 27 cases). Without a database or embedding health, several tests skip.

Eval cases are in `eval/cases.json`. Full run needs Groq, keys, and ingested data:

```bash
npm run eval
npm run eval:retrieval   # search only, no LLM scoring on answers
```

Reports land in `eval/report.md` and `eval/results.json`.

## When something breaks

If the demo UI fails with “Request failed (500)” and Vite mentions connection refused on port 3000, the API simply is not running yet.

`/ask` returning `internal_error` is often a missing `GROQ_API_KEY` in the environment the API sees, or Postgres/embeddings not healthy inside Compose.

401 means the Bearer key is wrong or absent.

Local ingest failing usually means nothing is listening on :8000, or the embedding venv was created with the wrong Python version—stick to 3.12 for `embedding-service`.

If HR leave questions come back with 20 days instead of 24, both versions of the leave policy may be in the index; that is a known quirk if you are chasing the sample answer key.

## License

ISC — see `package.json`.