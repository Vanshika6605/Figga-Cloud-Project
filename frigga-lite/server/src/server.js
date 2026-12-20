import { env } from './config/env.js';
import { connect, disconnect } from './config/db.js';
import app from './app.js';
import { logger } from './utils/logger.js';

let server = null;

/**
 * Connects to MongoDB and starts the HTTP server.
 * @returns {Promise<import('http').Server>}
 */
export async function start() {
  await connect();
  server = app.listen(env.PORT, () => {
    logger.info('Server listening', { port: env.PORT, env: env.NODE_ENV });
  });
  return server;
}

/**
 * Gracefully closes the HTTP server and MongoDB connection.
 * @param {string} signal - Termination signal name.
 * @returns {Promise<void>}
 */
export async function shutdown(signal) {
  logger.info('Shutdown initiated', { signal });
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
