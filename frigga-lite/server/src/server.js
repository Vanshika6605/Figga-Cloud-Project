import { env } from './config/env.js';
import { connect, disconnect } from './config/db.js';
import app from './app.js';
import { startScheduler } from './jobs/scheduler.js';
import { logger } from './utils/logger.js';

let server = null;
let stopScheduler = null;

/**
 * Connects to MongoDB, optionally starts the background worker, and starts the HTTP server.
 * @returns {Promise<import('http').Server>}
 */
export async function start() {
  await connect();
  if (env.ENABLE_WORKER) {
    stopScheduler = startScheduler();
  }
  server = app.listen(env.PORT, () => {
    logger.info('Server listening', {
      port: env.PORT,
      env: env.NODE_ENV,
      allowedOrigin: env.CLIENT_ORIGIN,
      workerEnabled: env.ENABLE_WORKER,
    });
  });
  return server;
}

/**
 * Gracefully stops the scheduler, HTTP server, and MongoDB connection.
 * @param {string} signal - Termination signal name.
 * @returns {Promise<void>}
 */
export async function shutdown(signal) {
  logger.info('Shutdown initiated', { signal });
  if (stopScheduler) {
    stopScheduler();
    stopScheduler = null;
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
    server = null;
  }
  await disconnect();
  process.exit(0);
}

process.on('SIGINT', () => {
  shutdown('SIGINT').catch((err) => {
    logger.error('Error during SIGINT shutdown', { error: err.message });
    process.exit(1);
  });
});

process.on('SIGTERM', () => {
  shutdown('SIGTERM').catch((err) => {
    logger.error('Error during SIGTERM shutdown', { error: err.message });
    process.exit(1);
  });
});

start().catch((err) => {
  logger.error('Failed to start server', { error: err.message });
  process.exit(1);
});
