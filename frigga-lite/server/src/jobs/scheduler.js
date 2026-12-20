import cron from 'node-cron';
import { runCostTick } from '../services/costSimulator.js';
import { runChecksTick } from '../services/monitorService.js';
import { logger } from '../utils/logger.js';

const CHECK_CRON_EXPRESSION = '*/30 * * * * *';
const COST_CRON_EXPRESSION = '0 */5 * * * *';

/**
 * Starts the 30-second health-check and 5-minute cost-simulation cron jobs and returns a stop() handle.
 * @returns {() => void} Function to stop all scheduled cron jobs.
 */
export function startScheduler() {
  const checkTask = cron.schedule(CHECK_CRON_EXPRESSION, () => {
    runChecksTick().catch((err) => {
      logger.error('Unhandled error in scheduled check tick', { error: err.message });
    });
  });

  const costTask = cron.schedule(COST_CRON_EXPRESSION, () => {
    runCostTick().catch((err) => {
      logger.error('Unhandled error in scheduled cost tick', { error: err.message });
    });
  });

  logger.info('Background schedulers started', {
    checkCron: CHECK_CRON_EXPRESSION,
    costCron: COST_CRON_EXPRESSION,
  });

  return function stop() {
    checkTask.stop();
    costTask.stop();
    logger.info('Background schedulers stopped');
  };
}
