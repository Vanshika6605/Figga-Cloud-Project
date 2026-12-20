import cron from 'node-cron';
import { runChecksTick } from '../services/monitorService.js';
import { logger } from '../utils/logger.js';

const CHECK_CRON_EXPRESSION = '*/30 * * * * *';

/**
 * Starts the 30-second background health-check cron job and returns a stop() handle.
 * @returns {() => void} Function to stop the scheduled cron job.
 */
export function startScheduler() {
  const task = cron.schedule(CHECK_CRON_EXPRESSION, () => {
    runChecksTick().catch((err) => {
      logger.error('Unhandled error in scheduled check tick', { error: err.message });
    });
  });

  logger.info('Background check scheduler started', { cron: CHECK_CRON_EXPRESSION });

  return function stop() {
    task.stop();
    logger.info('Background check scheduler stopped');
  };
}
