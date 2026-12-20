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
| `PORT` | `5000` | HTTP server port |
| `NODE_ENV` | `development` | Runtime environment |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/frigga-lite` | MongoDB connection string |
| `JWT_SECRET` | — | Secret key for signing JWTs |
| `JWT_EXPIRES_IN` | `7d` | JWT expiration window |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed CORS origin |
| `CHECK_INTERVAL_CRON` | `*/1 * * * *` | Cron schedule for service health checks |
| `COST_INTERVAL_CRON` | `*/5 * * * *` | Cron schedule for cost simulation |
| `GEMINI_API_KEY` | *(optional)* | Enables LLM-generated incident summaries |

### Demo Credentials

Running `npm run seed` creates a pre-populated account with sample services, check history, cost logs, and an open incident:

- **Email**: `demo@frigga.dev`
- **Password**: `password123`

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
