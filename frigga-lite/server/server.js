import app from './app.js';
import { env } from './src/config/env.js';
import { connectDB, disconnectDB } from './src/config/db.js';
import { startScheduler, stopScheduler } from './src/jobs/scheduler.js';
import { logger } from './src/utils/logger.js';

let server;

async function bootstrap() {
  await connectDB();
  startScheduler();

  server = app.listen(env.port, () => {
    logger.info(`Frigga Lite server listening on port ${env.port}`, { env: env.nodeEnv });
  });
}

async function shutdown(signal) {
  logger.info(`Received ${signal}, shutting down gracefully`);
  stopScheduler();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

bootstrap().catch((err) => {
  logger.error('Failed to start server', { error: err.message, stack: err.stack });
  process.exit(1);
});
