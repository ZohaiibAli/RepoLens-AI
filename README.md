# Code Chronicle

Scans a public GitHub repository and turns it into a living architecture picture: a
dependency graph, a health/risk score per component, a blast-radius impact
simulator, a commit-history timeline, and generated documentation.

## Structure

- `server/` — Express 5 + MongoDB (Mongoose) API. Real GitHub REST API calls
  (no fabricated data) drive a structural-heuristic analysis in
  `server/api/utils/repoAnalyzer.js`.
- `client/` — React 18 + TypeScript + Vite + Tailwind CSS + Framer Motion frontend.

## Running locally

**Server**

```
cd server
npm install
npm run dev      # nodemon, http://localhost:5000
```

`server/.env`:

| Variable | Required | Notes |
| --- | --- | --- |
| `MONGO_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | Signing secret for auth tokens |
| `JWT_EXPIRE` | yes | e.g. `7d` |
| `GITHUB_TOKEN` | yes | Personal access token; raises the GitHub rate limit |
| `PORT` | no | Defaults to `5000` |
| `CLIENT_ORIGINS` | no | Comma-separated allowed CORS origins. Falls back to the deployed frontend + localhost. |

**Client**

```
cd client
npm install
npm run dev       # http://localhost:5173
```

`client/.env` needs `VITE_API_URL` (defaults to `http://localhost:5000/api` if unset).

## Deployment

- **Client** — Vercel: `https://code-chronicle-repo.vercel.app`
- **Server** — currently Vercel: `https://code-chronicle-backend.vercel.app`

`server/api/index.js` detects the platform via the `VERCEL` env var. On a
persistent host it calls `app.listen()` and runs interrupted-scan recovery on
startup; on Vercel it does neither and simply exports the Express app as the
serverless handler.

### Known constraint: scans need a persistent host

`POST /api/scans/start/:projectId` responds `202` immediately and then runs
`runScanPipeline` in the background. A serverless function is frozen as soon as
it sends its response, so **on Vercel that background work does not finish** and
the scan stays stuck at `queued`/`running`.

The scan pipeline needs a long-lived process. Either:

1. Deploy `server/` to a persistent host (Render, Railway, Fly, a container), or
2. Keep Vercel and move the pipeline to a queue plus a worker that survives the
   response.

Option 1 is the smaller change — the code already supports it, and
`recoverInterruptedScans()` (which clears scans orphaned by a restart) only runs
there.
