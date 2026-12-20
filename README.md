# Frigga-Lite

A unified control plane for **service health monitoring**, **incident management**, and **cloud cost telemetry**.

## Overview

Modern teams often split uptime checks, incident timelines, and cloud spend across separate tools—making it hard to see when a latency spike or outage coincides with a sudden cost surge. **Frigga-Lite** brings these three signals into a single dashboard with automated health probing, stateful incident lifecycle management, statistical cost anomaly detection, and correlated root-cause summaries.

## Features

- **Automated Health Checker**: Periodic `node-cron` probes with configurable expected HTTP status codes and latency thresholds (`healthy`, `degraded`, `down`).
- **Incident Engine**: Opens incidents after consecutive failures (2-failure rule), prevents duplicate active incidents, supports `open → acknowledged → resolved` transitions, and auto-resolves on recovery.
- **Cloud Cost Simulation & Anomaly Detection**: Tracks compute, network, and storage spend per service and flags statistical spikes using z-score anomaly detection.
- **Signal Correlation & AI Summary**: Correlates active incidents with recent cost spikes and latency anomalies, generating a concise root-cause summary (uses `GEMINI_API_KEY` when configured, with a deterministic offline fallback).
- **Interactive Dashboard**: React + Tailwind CSS console with KPI cards, service health grid, live latency and cost charts, and an incident detail drawer.
- **Security & Validation**: JWT authentication, `bcryptjs` password hashing, Zod request validation, Helmet headers, CORS, and rate limiting.

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Node.js, Express, Mongoose (MongoDB), `node-cron`, Zod, JWT, `bcryptjs` |
| **Frontend** | React 18, Vite, Tailwind CSS v4, TanStack Query, Recharts, Axios, Lucide Icons |
| **Testing** | Vitest, Supertest |

## Architecture

```mermaid
flowchart LR
  Client["React Dashboard (Vite)"] -->|REST + JWT| API["Express API Layer"]
  API --> Services["Services (Checker, Incident Engine, Cost Simulator, Correlation, AI Summary)"]
  Services --> Domain["Pure Domain Logic (evaluateCheck, anomaly, transitions)"]
  Services --> DB[(MongoDB)]
  Cron["Scheduler (node-cron)"] --> Services
  Services -->|HTTP Probes| Targets["Monitored Endpoints"]
  Services -.->|Optional| Gemini["Gemini API"]
```

### Key Design Decisions

- **Pure Domain Layer (`server/src/domain/`)**: Health evaluation, z-score anomaly detection, and incident transition rules are pure functions with zero database or network side effects, making unit tests fast and deterministic.
- **App/Server Separation (`app.js` vs `server.js`)**: `app.js` exports the Express application without binding a port or starting cron jobs, allowing Supertest integration tests to run cleanly.
- **Offline-Safe AI Summaries**: `aiSummary.service.js` calls the Gemini API only on the server when `GEMINI_API_KEY` is set and falls back to a structured heuristic summary otherwise.

## Repository Structure

```text
frigga-lite/
├── docs/
│   ├── code0-log.md          # Engineering & AI workflow notes
│   └── postman.json          # Postman API collection
├── server/
│   ├── app.js                # Express app configuration (no listen)
│   ├── server.js             # DB connection, cron scheduler, HTTP server
│   ├── scripts/seed.js       # Demo user, services, checks, costs, and incident
│   ├── src/
│   │   ├── config/           # env.js, db.js
│   │   ├── models/           # User, Service, CheckResult, Incident, CostLog
│   │   ├── domain/           # evaluateCheck.js, anomaly.js, transitions.js
│   │   ├── services/         # checker, incidentEngine, costSimulator, correlation, aiSummary
│   │   ├── controllers/      # Thin HTTP handlers
│   │   ├── routes/           # auth, services, incidents, costs, dashboard
│   │   ├── middleware/       # auth, validate, errorHandler, rateLimit
│   │   ├── jobs/             # scheduler.js
│   │   └── utils/            # AppError, asyncHandler, logger
│   └── tests/                # unit/ and integration/ Vitest suites
└── client/
    └── src/
        ├── api/              # Axios client and TanStack Query hooks
        ├── components/       # KpiCards, ServiceGrid, IncidentFeed, IncidentDrawer, LatencyChart, CostChart
        ├── pages/            # Login, Register, Dashboard
        ├── hooks/            # Auth context & hook
        ├── lib/              # QueryClient setup
        └── utils/            # Formatting and status badge styles
```

## Setup & Installation

### Prerequisites

- **Node.js** v20+ (tested on v22.13.1)
- **MongoDB** (local instance or MongoDB Atlas URI)

### 1. Server Setup

```bash
cd frigga-lite/server
cp .env.example .env
npm install
npm run seed
npm run dev
```

### 2. Client Setup

```bash
cd frigga-lite/client
npm install
npm run dev
```

The client runs on `http://localhost:5173` and proxies `/api` requests to `http://localhost:5000`.

### Environment Variables (`frigga-lite/server/.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `MONGODB_URI` | *(required)* | MongoDB connection string |
| `JWT_SECRET` | *(required, min 16 chars)* | Secret key for signing JWTs |
| `PORT` | `5000` | HTTP server port |
| `NODE_ENV` | `development` | Runtime environment |
| `JWT_EXPIRES_IN` | `1d` | JWT expiration window |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed CORS origin |
| `ENABLE_WORKER` | `true` | Enables background health-check and cost cron jobs |
| `LLM_PROVIDER` | *(optional, default `groq`)* | LLM provider (`groq` or `gemini`) |
| `LLM_API_KEY` | *(optional)* | Provider API key (falls back to template without it) |
| `LLM_MODEL` | *(optional)* | Model override (e.g. `llama-3.1-8b-instant`) |

### Demo Credentials

Running `npm run seed` creates a pre-populated account with sample services, check history, cost logs, and an open incident:

- **Email**: `demo@frigga-lite.dev`
- **Password**: `Demo1234!`

## Deployment (Render + Vercel + MongoDB Atlas)

### Environment Variables by Platform

| App | Platform | Variable | Value / Notes |
| --- | --- | --- | --- |
| Server | Render | `MONGODB_URI` | MongoDB Atlas connection string |
| Server | Render | `JWT_SECRET` | Random string (minimum 16 characters) |
| Server | Render | `JWT_EXPIRES_IN` | `1d` |
| Server | Render | `NODE_ENV` | `production` |
| Server | Render | `PORT` | `5000` (or platform-assigned) |
| Server | Render | `CLIENT_ORIGIN` | Exact Vercel frontend URL (no trailing slash) |
| Server | Render | `ENABLE_WORKER` | `true` |
| Server | Render | `LLM_PROVIDER` | `groq` or `gemini` (optional) |
| Server | Render | `LLM_API_KEY` | Provider API key (optional; template fallback works without it) |
| Server | Render | `LLM_MODEL` | e.g. `llama-3.1-8b-instant` (optional) |
| Client | Vercel | `VITE_API_URL` | Deployed Render backend URL (no trailing slash) |

### Deployment Order

1. **MongoDB Atlas**: Create a cluster and database user, and allow network access (`0.0.0.0/0` for Render's dynamic IPs).
2. **Render (Backend)**: Create a Web Service with root directory `frigga-lite/server`, build command `npm install`, start command `npm start` (`node src/server.js`), and set the Server environment variables above.
3. **Seed Demo Data**: Run `npm run seed` once against the Atlas `MONGODB_URI` (and optionally set `SEED_API_URL` to your Render URL).
4. **Vercel (Frontend)**: Import the repo with root directory `frigga-lite/client`, set `VITE_API_URL` to the Render URL, and deploy (`vercel.json` rewrites non-file routes to `/index.html` for React Router).
5. **Update CORS**: Set `CLIENT_ORIGIN` on Render to the deployed Vercel URL and redeploy.
6. **Keep-Alive**: Render free-tier web services sleep when idle (which pauses `node-cron`); configure an external pinger on `GET /health` every 5 minutes if using a free tier.

## Testing & Build

```bash
# Run server unit and integration tests
cd frigga-lite/server
npm test

# Build client production bundle
cd frigga-lite/client
npm run build
```

## Known Limitations

- **Simulated Cloud Costs**: Spend metrics are generated by `costSimulator.service.js` rather than fetched from a live cloud billing API.
- **In-Process Scheduler**: `node-cron` runs inside the Express process; horizontal scaling across multiple server instances would require an external job queue or distributed leader lock.
- **Polling Updates**: The dashboard refreshes via TanStack Query polling rather than WebSockets.
- **No External Alert Channels**: Incidents are surfaced in the UI without email or Slack webhook dispatch.
