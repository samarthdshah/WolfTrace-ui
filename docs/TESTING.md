# Browser E2E testing

The Playwright suite runs real Google Chrome sessions against the local Next.js
frontend and FastAPI backend. It does not mock API responses. Each scenario runs
from both `http://127.0.0.1:3000` and `http://localhost:3000` to catch local CORS
regressions.

## Setup

Requires Node.js 20.9+, Python with the backend dependencies installed, and Google
Chrome. Install frontend dependencies with `npm ci`.

Start the backend from the sibling `wolf-trace-backend` repository:

```bash
uv sync
cp -n .env.example .env
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Existing backend `.env` files must allow both frontend hostnames in
`CORS_ORIGINS`. The current backend `.env.example` contains all four local
origins on ports 3000 and 5173. Restart the backend after changing that setting.

Start the frontend from `WolfTrace-ui` in another terminal:

```bash
cp -n .env.local.example .env.local
npm run dev -- --hostname 127.0.0.1
```

The frontend `.env.local` should contain:

```dotenv
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
NEXT_PUBLIC_USE_BACKEND=true
```

Run the suite from `WolfTrace-ui` in a third terminal:

```bash
npm run test:e2e
npx tsc --noEmit --incremental false
```

`playwright.config.ts` uses the installed Google Chrome by default to avoid a
large browser download. On a machine without Chrome, install Playwright Chromium:

```bash
npx playwright install chromium
E2E_BROWSER_CHANNEL=chromium npm run test:e2e
```

`E2E_API_URL` can change the API target used by tests, but the frontend must also
be configured with the same URL. The default is `http://127.0.0.1:8000`.

Tests run sequentially with no retries and no video or trace recording to keep
disk usage low. Screenshots are saved on failure. `test-results/` and
`playwright-report/` are ignored by Git. The servers must already be running;
the runner does not start or stop them.

## Verified on December 13, 2026

Google Chrome, Node.js 24.10.0, Python 3.13.5, local backend without service keys:

| Scenario | 127.0.0.1 | localhost |
| --- | --- | --- |
| Demo login, real case loading, wall search, workspace, story API | Passed | Passed |
| Solved Wall resolved cases and case navigation | Passed | Passed |
| Settings badge ID and GROQ preference across reloads | Passed | Passed |
| Logout and unauthenticated navigation redirect | Passed | Passed |
| Demo Admin role reaches the Admin Dashboard | Passed | Passed |
| Local CORS, POST preflights, and unlisted-origin rejection | Passed | Passed |
| Browser POST report, WebSocket broadcast, API persistence, and case rendering | Passed | Passed |
| Public tip form submits through the API | Skipped: not implemented | Skipped: not implemented |

Final result: **14 passed, 2 skipped**, in 33.5 seconds. TypeScript checking also
passed. The browser harness fails on uncaught page errors, local HTTP 500
responses, and failed API requests.

The Admin scenario first reproduced an existing session bug: the login cookie
contained `Admin` while the provider retained `Detective` and an empty badge ID.
The bureau layout now passes its session into the provider; the regression test
passes for both hostnames.

## Coverage limits

- The public tip form currently generates a local reference code without calling
  `POST /api/report`. Its persistence test is explicitly marked `fixme`; it is
  not counted as passing. Report ingestion is tested separately through a real
  browser API request and real caseboard WebSocket.
- Report tests create labeled `E2E local smoke check` records in the running
  backend's in-memory state. They do not clear existing data. Use a development
  backend; a restart discards in-memory state when Neo4j is absent.
- Live AI provider behavior, Neo4j persistence, media forensics, TTS, and alert
  publication were not exercised. Service credentials are absent locally.
- A production build was not run because the machine has very little free disk
  space. Development compilation, navigation, and standalone type checking were
  verified. No CI workflow was added in this change.
