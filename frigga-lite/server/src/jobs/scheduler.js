import cron from 'node-cron';
import { env } from '../config/env.js';
import { runAllActiveChecks } from '../services/checker.service.js';
import { runCostSimulationBatch } from '../services/costSimulator.service.js';
import { logger } from '../utils/logger.js';

let checkTask = null;
let costTask = null;

export function startScheduler() {
  if (checkTask || costTask) {
    return;
  }

  checkTask = cron.schedule(env.checkIntervalCron, async () => {
    logger.debug('Running scheduled health checks');
    await runAllActiveChecks();
  });

  costTask = cron.schedule(env.costIntervalCron, async () => {
    logger.debug('Running scheduled cost simulation');
    await runCostSimulationBatch();
  });

  logger.info('Background scheduler started', {
    checkCron: env.checkIntervalCron,
    costCron: env.costIntervalCron,
  });
}

export function stopScheduler() {
  checkTask?.stop();
  costTask?.stop();
  checkTask = null;
  costTask = null;
  logger.info('Background scheduler stopped');
}
