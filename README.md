# Frigga-Lite

A one-page MERN control plane that unifies HTTP service health monitoring, deduplicated incident management, and simulated cloud cost tracking with budget and anomaly alerts.

- **Live App**: https://frigga-lite.vercel.app
- **API Health Check**: https://figga-cloud-project.onrender.com/health *(free-tier Render instance may take ~30 seconds to wake on the first request)*
- **Demo GIF**: `TODO` — record and add `frigga-lite/docs/demo.gif`
- **Repository**: https://github.com/Vanshika6605/Figga-Cloud-Project

> **Demo Login**  
> Email: `demo@frigga-lite.dev` | Password: `Demo1234!`  
> *(Use the "Use demo account" button on the login screen after seeding.)*

---

## 1. Project name and description

**Frigga-Lite** is a single-page cloud reliability and FinOps control plane built with MongoDB, Express.js, React 18, and Node.js. In many small engineering setups, uptime checks, incident timelines, and cloud spend live in separate tools, making it difficult to tell during an outage whether a latency spike or downtime coincided with a sudden cost surge. Frigga-Lite is built for on-call engineers and small product teams who want to monitor HTTP endpoints, manage incident lifecycles, and correlate reliability events with spend in one place. All cloud cost figures in this project are **simulated** on a 5-minute schedule and stored in integer cents rather than pulled from a live cloud billing provider.

---

## 2. Features and functionality

The primary user workflow is: sign in, register or toggle **Simulate Outage** on an HTTP service, watch the 30-second worker open and auto-resolve a deduplicated incident, and inspect correlated signals, charts, and an AI or template summary in the incident drawer.

### Service monitoring
- User-scoped CRUD for up to 10 HTTP/HTTPS services per account (`GET/POST /api/services`, `PATCH/DELETE /api/services/:id`).
- SSRF guard (`isSafeUrl`) blocking `localhost`, `127.0.0.1`, `0.0.0.0`, `::1`, and private IPv4 ranges outside `development`.
- Background `node-cron` checker every 30 seconds (`*/30 * * * * *`) with an in-process overlap guard, batches of 20 via `Promise.allSettled`, 5-second Axios timeout, and a 7-day TTL on `CheckResult` history.
- Per-service **Simulate Outage** toggle returning a synthetic `503` without network I/O.

### Incident engine
- Pure `evaluateCheck` state machine: opens `SERVICE_DOWN` (`HIGH` at 2 failures, `CRITICAL` at 6), opens `HIGH_LATENCY` (`MEDIUM` at 3 slow checks), and auto-resolves on 2 consecutive healthy/fast checks.
- Database-enforced deduplication using a partial unique index `{ ownerId: 1, dedupKey: 1 }` (`active: true`) and severity escalation on active duplicates.
- Optimistic status transitions (`OPEN -> ACKNOWLEDGED -> RESOLVED`) with timeline audit entries and automatic resolution when a service is deleted or paused (`isActive: false`).

### Cost tracking
- 5-minute `node-cron` cost simulator (`0 */5 * * * *`) upserting hourly UTC buckets in integer cents for `EC2`, `RDS`, `S3`, `Lambda`, and `CloudFront`.
- Daily UTC budget evaluation (`COST_BUDGET`) and per-service statistical z-score anomaly detection (`COST_ANOMALY`, 24-hour minimum baseline, `mean + 3 * std` with a 5% std floor).
- Demo spike trigger (`POST /api/costs/simulate-spike`) and 7-day stacked cost bar chart with over-budget indicators.

### Insights and AI summary
- ±15-minute signal correlation (`buildSignals` / `getRelatedSignals`) across other incidents, `sigmas: 2` cost spikes, and other services' slow checks.
- Server-side incident summary generation (`POST /api/incidents/:id/summary`) using Groq's OpenAI-compatible chat completions API (`llama-3.1-8b-instant`) or a Gemini branch, with a deterministic per-type template fallback (`TEMPLATE`) on any failure or missing key.
- Input sanitization stripping ASCII control characters and truncating evidence strings to 200 characters; response bodies are never sent to the LLM.

### Security and platform
- JWT authentication (`bcrypt` cost 10, `Authorization: Bearer <token>`, 401 on missing/invalid/expired tokens).
- Helmet security headers, `CLIENT_ORIGIN` CORS, `10kb` JSON body limit, `express-mongo-sanitize`, general rate limiting (100 req / 15 min), login rate limiting (10 req / 15 min), and summary rate limiting (5 req / min per user).
- Uniform JSON error format `{ error: { code, message, details } }` across all endpoints.

---

## 3. Technologies used

| Layer | Technology |
| --- | --- |
| Database | MongoDB (MongoDB Atlas), Mongoose |
| Backend Runtime & Framework | Node.js (ESM), Express.js |
| Validation & Scheduling | Zod, `node-cron`, Axios |
| Auth & Security | `bcrypt`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit`, `express-mongo-sanitize` |
| Frontend | React 18, Vite, React Router (`react-router-dom`), Tailwind CSS v4 |
| Data Fetching & Charts | TanStack Query (`@tanstack/react-query`), Axios, Recharts, Lucide React (`lucide-react`) |
| Testing & Code Quality | Jest, Supertest, `mongodb-memory-server`, ESLint, Prettier |
| Hosting | Vercel (client), Render (server), MongoDB Atlas (database) |
| Development Tooling | Code0 (`frigga-lite/docs/code0-log.md`) |

---

## 4. Application architecture

```mermaid
flowchart LR
  Client["React Dashboard (Vercel)"] -->|REST + JWT| API["Express API Layer"]
  API --> Services["Services (Auth, Service, IncidentEngine, CostSimulator, Correlation, AISummary)"]
  Services --> Domain["Pure Domain Functions (evaluateCheck, anomaly, budget, transitions, correlate, urlGuard)"]
  Services --> DB[(MongoDB Atlas)]
  Scheduler["Scheduler (node-cron)"] --> Services
  Services -->|HTTP GET Probes| Targets["Monitored URLs"]
  Services -.->|Optional Server-Side Call| LLM["Groq / Gemini API"]
```

### Data flow
The React dashboard polls `GET /api/dashboard` every 10 seconds via TanStack Query and sends mutations for service management, outage simulation, incident transitions, cost spikes, and AI summaries. On the server, `node-cron` runs health checks every 30 seconds and cost ticks every 5 minutes, passing raw probe and spend inputs into pure `domain/` functions before persisting `CheckResult`, `Service`, `CostLog`, and deduplicated `Incident` documents in MongoDB.

### Design decisions
- **Database-level incident deduplication**: A partial unique index on `{ ownerId: 1, dedupKey: 1 }` where `active: true` prevents concurrent worker ticks from opening duplicate incidents, without relying on race-prone find-then-insert checks.
- **Pure `domain/` functions**: `evaluateCheck`, `detectCostAnomaly`, `isOverBudget`, `applyTransition`, `buildSignals`, and `isSafeUrl` perform zero I/O and accept timestamps as arguments, making unit tests deterministic.
- **Integer cents for money**: All `CostLog.amountCents` and `User.dailyBudgetCents` values are stored and summed as integer cents and divided by 100 only at display time in `client/src/lib/format.js`.
- **Template fallback for AI summaries**: `aiSummary.js` enforces an 8-second timeout and falls back to deterministic per-type templates whenever `LLM_API_KEY` is absent or the provider fails.
- **App/server split**: `src/app.js` exports the Express app without calling `listen`, allowing Supertest suites to run against `app.js` without starting ports or cron jobs.

### Folder structure

```text
frigga-lite/
├── docs/
│   ├── code0-log.md
│   └── postman.json
├── server/
│   ├── eslint.config.js
│   ├── jest.config.js
│   ├── package.json
│   ├── .env.example
│   ├── scripts/
│   │   └── seed.js
│   ├── src/
│   │   ├── app.js
│   │   ├── server.js
│   │   ├── config/          (db.js, env.js)
│   │   ├── controllers/     (authController.js, costController.js, dashboardController.js, incidentController.js, serviceController.js)
│   │   ├── domain/          (anomaly.js, budget.js, correlate.js, evaluateCheck.js, transitions.js, urlGuard.js)
│   │   ├── jobs/            (scheduler.js)
│   │   ├── middleware/      (auth.js, errorHandler.js, rateLimit.js, validate.js)
│   │   ├── models/          (CheckResult.js, CostLog.js, Incident.js, Service.js, User.js, enums.js)
│   │   ├── routes/          (auth.js, costs.js, dashboard.js, incidents.js, services.js)
│   │   ├── services/        (aiSummary.js, authService.js, checker.js, correlation.js, costSimulator.js, dashboardService.js, incidentEngine.js, monitorService.js, serviceService.js)
│   │   ├── utils/           (AppError.js, asyncHandler.js, logger.js)
│   │   └── validators/      (costSchemas.js, incidentSchemas.js, serviceSchemas.js)
│   └── tests/
│       ├── env.js, helpers.js, setup.js
│       ├── integration/     (auth, contract, costs, health, incidents, monitor, services, summary)
│       └── unit/            (aiSummary, anomaly, budget, correlate, evaluateCheck, transitions, urlGuard)
└── client/
    ├── index.html
    ├── package.json
    ├── vercel.json
    ├── vite.config.js
    ├── .env.example
    └── src/
        ├── App.jsx, index.css, main.jsx
        ├── api/             (client.js, hooks.js)
        ├── components/      (CostChart.jsx, EmptyState.jsx, Header.jsx, IncidentDrawer.jsx, IncidentFeed.jsx, KpiCards.jsx, LatencyChart.jsx, ServiceGrid.jsx, ServiceModal.jsx, Skeleton.jsx, Toast.jsx)
        ├── hooks/           (useAuth.jsx)
        ├── lib/             (auth.js, format.js, queryClient.js)
        ├── pages/           (Dashboard.jsx, Login.jsx, Register.jsx)
        └── utils/           (format.js)
```

---

## 5. Setup and installation

### Prerequisites
- Node.js 20+ and npm
- MongoDB (local instance or MongoDB Atlas URI)

### Clone and install
```bash
git clone https://github.com/Vanshika6605/Figga-Cloud-Project.git
cd Figga-Cloud-Project/frigga-lite

# Server dependencies
cd server
npm install

# Client dependencies
cd ../client
npm install
```

### Environment variables

Server ([frigga-lite/server/.env.example](frigga-lite/server/.env.example)):

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `MONGODB_URI` | Required | — | MongoDB connection string |
| `JWT_SECRET` | Required | — | JWT signing key (minimum 16 characters) |
| `PORT` | Optional | `5000` | HTTP server port |
| `NODE_ENV` | Optional | `development` | `development`, `test`, or `production` |
| `JWT_EXPIRES_IN` | Optional | `1d` | JWT expiration duration |
| `CLIENT_ORIGIN` | Optional | `http://localhost:5173` | Allowed CORS origin |
| `ENABLE_WORKER` | Optional | `true` | Enables `node-cron` check and cost jobs |
| `LLM_PROVIDER` | Optional | `groq` | `groq` or `gemini` |
| `LLM_API_KEY` | Optional | — | API key for LLM summaries (falls back to template if unset) |
| `LLM_MODEL` | Optional | — | Override model name (defaults to `llama-3.1-8b-instant` / `gemini-2.0-flash`) |

Client ([frigga-lite/client/.env.example](frigga-lite/client/.env.example)):

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `VITE_API_URL` | Optional | `http://localhost:5000` | Base URL for backend API requests |

### Seed demo data
Create `frigga-lite/server/.env` with `MONGODB_URI` and `JWT_SECRET`, then run:
```bash
cd frigga-lite/server
npm run seed
```
This idempotently creates `demo@frigga-lite.dev` (`Demo1234!`), 4 monitored services, 7 days of deterministic hourly `CostLog` entries (with an 8x RDS spike 3 days ago), and 3 resolved historical incidents.

---

## 6. Instructions to run the application

### Development
Run the server and client in separate terminals:
```bash
# Terminal 1 (Server)
cd frigga-lite/server
npm run dev

# Terminal 2 (Client)
cd frigga-lite/client
npm run dev
```

### Try it in one minute
1. Open `http://localhost:5173` (or https://frigga-lite.vercel.app) and click **Use demo account** -> **Sign In**.
2. Toggle **Simulate Outage** on any service card and wait ~60 seconds (two 30-second check ticks) to see the card switch to `DOWN` and an active `SERVICE_DOWN` incident appear.
3. Click the incident row to open the drawer, inspect the timeline and correlated signals, click **Generate summary**, then **Acknowledge** and **Resolve** (or toggle the outage off to watch auto-resolution).

### Tests, lint, and production commands
```bash
# Server tests & coverage
cd frigga-lite/server
npm test
npm run test:coverage
npm run lint
npm run format

# Server production start
npm start

# Client production build & preview
cd frigga-lite/client
npm run build
npm run preview
```

### API overview
| Method & Path | Auth | Purpose |
| --- | --- | --- |
| `GET /health` | No | Liveness check (`{ status, uptime }`) |
| `POST /api/auth/register` | No | Register user (`201 { user, token }`) |
| `POST /api/auth/login` | No | Sign in (`200 { user, token }`, 10 req / 15 min) |
| `GET /api/auth/me` | Yes | Restore authenticated user |
| `GET /api/dashboard` | Yes | Aggregated KPIs, services with 24h uptime, open incidents, latency and cost series |
| `GET /api/services` | Yes | List user services |
| `POST /api/services` | Yes | Create service (SSRF guarded, max 10 per user) |
| `PATCH /api/services/:id` | Yes | Partial strict update |
| `DELETE /api/services/:id` | Yes | Delete service, checks, and auto-resolve active incidents |
| `POST /api/services/:id/simulate-outage` | Yes | Toggle synthetic `503` outage |
| `GET /api/services/:id/checks` | Yes | Recent check results (`limit` 1..200) |
| `GET /api/incidents` | Yes | Paginated, filtered incident list |
| `GET /api/incidents/:id` | Yes | Incident detail with timeline and correlated signals |
| `PATCH /api/incidents/:id/acknowledge` | Yes | Transition `OPEN` -> `ACKNOWLEDGED` |
| `PATCH /api/incidents/:id/resolve` | Yes | Transition `OPEN` or `ACKNOWLEDGED` -> `RESOLVED` |
| `POST /api/incidents/:id/summary` | Yes | Generate AI or template summary (5 req / min per user) |
| `GET /api/costs` | Yes | Daily spend totals by service (`days` 1..30) |
| `POST /api/costs/simulate-spike` | Yes | Inject cost spike and run budget/anomaly alerts |

---

## 7. Screenshots or a short demonstration

- **Live Demo**: https://frigga-lite.vercel.app
- **Demo GIF**: `TODO` — `frigga-lite/docs/demo.gif` is not yet recorded.

| View | File |
| --- | --- |
| Dashboard | `TODO` — add screenshot in `frigga-lite/docs/screenshots/` |
| Incident detail | `TODO` — add screenshot in `frigga-lite/docs/screenshots/` |
| Cost chart | `TODO` — add screenshot in `frigga-lite/docs/screenshots/` |

---

## 8. AI development experience

- I kept architecture notes in [frigga-lite/docs/code0-log.md](frigga-lite/docs/code0-log.md) covering the pure domain layer, the `app.js` / `server.js` split, and the offline-safe AI summary fallback.
- `TODO` — expand [frigga-lite/docs/code0-log.md](frigga-lite/docs/code0-log.md) with my first-person summary of planning, reviewing diffs, and verifying each phase before summarizing it here.

---

## 9. Specific tasks where I used Code0

[frigga-lite/docs/code0-log.md](frigga-lite/docs/code0-log.md) currently records three architectural decisions rather than individual prompt/verification entries:

1. **Pure Domain Layer (`server/src/domain`)**: Isolated `evaluateCheck.js`, `anomaly.js`, and `transitions.js` from Mongoose and HTTP transport for deterministic unit testing.
2. **Separated Express App (`app.js` vs `server.js`)**: Exported the configured Express instance without binding a port to enable Supertest integration tests.
3. **Offline-Safe AI Summary**: Structured AI summary generation to use an LLM key when configured and fall back to a deterministic structured summary when offline.

- `TODO` — add the 3 to 5 per-task entries (`Task`, `Prompt`, `How Code0 helped`, `What I verified myself`, `What was wrong or incomplete`, `Outcome` with commit link) to [frigga-lite/docs/code0-log.md](frigga-lite/docs/code0-log.md) and mirror them here.

---

## Testing

```bash
cd frigga-lite/server
npm test
npm run test:coverage
```

Observed results from running `npm run test:coverage` in `frigga-lite/server` (using Jest, Supertest, and `mongodb-memory-server`):
- **Test suites**: 15 passed, 15 total
- **Tests**: 55 passed, 55 total
- **`src/domain/` coverage**: 94.16% Statements, 82.03% Branches, 100% Functions, 99.13% Lines
- **`src/services/` coverage**: 96.84% Statements, 73.27% Branches, 100% Functions, 96.70% Lines

---

## Known limitations

- **Simulated cloud costs**: Cost data is generated by `costSimulator.js` rather than fetched from AWS Cost Explorer or another cloud billing API.
- **In-process scheduler**: `node-cron` runs inside the Express server process; running multiple server instances would duplicate check ticks (though the Mongo partial unique index still prevents duplicate incidents).
- **Polling instead of WebSockets**: The React dashboard polls `GET /api/dashboard` and `GET /api/incidents` every 10 seconds rather than using WebSockets or SSE.
- **No external notifications**: Incidents appear in the dashboard UI without email, Slack, or PagerDuty dispatch.
- **Free-tier sleep**: Render's free-tier web service sleeps after inactivity, which pauses background cron jobs unless an external pinger hits `/health`.
