# Frigga Lite — Engineering Log

## Architecture Decisions
- **Pure Domain Layer (`server/src/domain`)**: Health evaluation (`evaluateCheck.js`), statistical z-score anomaly detection (`anomaly.js`), and incident state transitions (`transitions.js`) are isolated from Mongoose and HTTP transport for deterministic unit testing.
- **Separated Express App (`app.js` vs `server.js`)**: `app.js` exports the configured Express instance without binding a port, enabling fast Supertest integration tests.
- **Offline-Safe AI Summary**: `aiSummary.service.js` uses `GEMINI_API_KEY` when present and falls back to a deterministic structured summary when running offline.
