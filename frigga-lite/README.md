# Frigga Lite

Lightweight cloud reliability, uptime monitoring, incident engine, and FinOps cost-anomaly correlation platform.

## Architecture

- **Server (`frigga-lite/server`)**: Express 4 + Mongoose + `node-cron` + Zod + JWT auth
  - `src/domain/`: Pure functions (`evaluateCheck.js`, `anomaly.js`, `transitions.js`)
  - `src/services/`: Health checker, incident engine, cost simulator, AI summary, correlation
  - `src/controllers/` & `src/routes/`: Thin REST controllers with Zod validation
  - `src/jobs/scheduler.js`: Periodic health check & cost simulation cron jobs
- **Client (`frigga-lite/client`)**: React + Vite + Tailwind CSS v4 + TanStack Query + Recharts

## Quick Start

### 1. Server
```bash
cd server
cp .env.example .env
npm install
npm run seed
npm run dev
```

### 2. Client
```bash
cd client
npm install
npm run dev
```

Demo credentials (created by `npm run seed`):
- Email: `demo@frigga.dev`
- Password: `password123`

## Tests

```bash
cd server
npm test
```
