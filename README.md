# RepoLens AI

AI-powered repository intelligence. Paste a public GitHub URL and RepoLens AI
analyzes the whole project for bugs, security vulnerabilities, performance issues,
code-quality problems and architectural flaws. Each finding explains why it matters,
shows the better approach with code, and feeds a prioritized roadmap. An AI assistant
answers questions grounded in your actual files.

## What it does

| Capability | How |
| --- | --- |
| Security / bug / performance / quality findings | Deterministic static rules + OSV.dev dependency audit + AI code review |
| Secret detection | Credentials are found and **masked before** source is stored or sent to any model |
| Explanation + better approach + code | Every finding; one click generates an AI fix for it |
| Architecture, folder structure, dependencies, scalability review | AI evaluation with scores and concrete suggestions |
| Prioritized roadmap | Phased plan; every critical/high finding is guaranteed a place; items are tickable |
| AI assistant | Streaming chat grounded in findings and the most relevant source files |
| Architecture graph, impact simulation, timeline, docs | Heuristic map of the repo (original Code Chronicle features) |
| Report export | Download the full report as Markdown |

AI findings are **verified**: the model must quote real code, which is located in the
named file; anything that cannot be found is discarded. If every AI provider is down
the scan still completes with static checks and says so in the report.

## Structure

- `server/` — Express 5 + MongoDB (Mongoose). `api/services/ai` holds the multi-provider
  router (Gemini, Cohere, OpenRouter, Groq, SambaNova) with automatic fallback and cooldowns;
  `api/services/analysis` is the analysis pipeline; `api/services/chat` builds assistant context.
- `client/` — React 18 + TypeScript + Vite + Tailwind + Framer Motion.

## Running locally

```
cd server && npm install && npm run dev     # http://localhost:5000
cd client && npm install && npm run dev     # http://localhost:5173
```

`server/.env`:

| Variable | Required | Notes |
| --- | --- | --- |
| `MONGO_URI` | yes | MongoDB connection string |
| `JWT_SECRET`, `JWT_EXPIRE` | yes | Token signing, e.g. `7d` |
| `GITHUB_TOKEN` | yes | Raises the GitHub rate limit |
| `GEMINI_API_KEY` | one AI key minimum | Also `COHERE_API_KEY`, `OPENROUTER_API_KEY`, `GROQ_API_KEY`, `SAMBANOVA_API_KEY` |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODELS` | no | Put fast models first; slow "thinking" models stall large reviews |
| `COHERE_MODELS`, `OPENROUTER_MODELS`, `GROQ_MODELS`, `SAMBANOVA_MODELS` | no | Comma-separated overrides |
| `AI_PROVIDER_ORDER` | no | e.g. `gemini,cohere,groq` |
| `AI_MAX_BATCHES` | no | Code-review batches per scan (default 8, ~60k chars each) |
| `MONGO_DB_NAME` | no | Overrides the database in the URI |
| `CLIENT_ORIGINS` | no | Comma-separated CORS origins |
| `SCANS_PER_HOUR` | no | Per-user scan limit (default 15) |
| `PORT`, `TRUST_PROXY` | no | |

`client/.env`: `VITE_API_URL` (defaults to `http://localhost:5000/api`).

Tests: `cd server && npm test`.

## Privacy and safety

- Only **public** repositories are accepted; private ones are rejected.
- Source is downloaded as an archive and read in memory — never written to disk or executed.
- Secrets are masked before storage and before any AI call. Masked source is kept per
  project so the assistant can quote it; deleting a project deletes it.
- Auth, scan and AI endpoints are rate limited; responses carry `helmet` headers.

## Deployment

The scan pipeline runs in the background after `POST /api/scans/start/:id` returns `202`.
A serverless function is frozen once it responds, so **deploy `server/` to a persistent
host** (Render, Railway, Fly, a container). Set `CLIENT_ORIGINS` to your frontend URL and
`TRUST_PROXY=1` behind a proxy. `recoverInterruptedScans()` fails scans orphaned by a restart.
