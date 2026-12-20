import { evaluateCheck } from '../domain/evaluateCheck.js';
import { CheckResult } from '../models/CheckResult.js';
import { Service } from '../models/Service.js';
import { logger } from '../utils/logger.js';
import { checkService } from './checker.js';
import { applyActions } from './incidentEngine.js';

const BATCH_SIZE = 20;

let isRunning = false;

/**
 * Runs one health-check tick across all active services in batches of 20.
 * Skips execution if a previous tick is still running.
 * @param {{ now?: Date, check?: Function }} [options]
 * @returns {Promise<{ checked: number, opened: number, resolved: number, errors: number, skipped?: boolean }>}
 */
export async function runChecksTick({ now = new Date(), check = checkService } = {}) {
  if (isRunning) {
    logger.warn('Check tick skipped: previous tick is still running');
    return { checked: 0, opened: 0, resolved: 0, errors: 0, skipped: true };
  }

  isRunning = true;
  let checked = 0;
  let opened = 0;
  let resolved = 0;
  let errors = 0;

  try {
    const services = await Service.find({ isActive: true }).lean();
    const checkDocs = [];
    const evaluated = [];

    for (let i = 0; i < services.length; i += BATCH_SIZE) {
      const batch = services.slice(i, i + BATCH_SIZE);
      const settled = await Promise.allSettled(batch.map((svc) => check(svc)));

      for (let j = 0; j < batch.length; j += 1) {
        const svc = batch[j];
        const outcome = settled[j];

        if (outcome.status === 'rejected') {
          errors += 1;
          logger.error('Service check rejected unexpectedly', {
            serviceId: String(svc._id),
            error: outcome.reason?.message || 'Unknown error',
          });
          continue;
        }

        const result = outcome.value;
        checked += 1;
        checkDocs.push({
          serviceId: svc._id,
          ts: now,
          ok: result.ok,
          statusCode: result.statusCode,
          latencyMs: result.latencyMs,
          error: result.error,
        });
        evaluated.push({ svc, result });
      }
    }

    if (checkDocs.length > 0) {
      await CheckResult.insertMany(checkDocs);
    }

    for (const { svc, result } of evaluated) {
      try {
        const { nextState, actions } = evaluateCheck(svc, result, {
          serviceId: String(svc._id),
          serviceName: svc.name,
          latencyThresholdMs: svc.latencyThresholdMs,
        });

        await Service.updateOne(
          { _id: svc._id },
          {
            $set: {
              ...nextState,
              lastCheckedAt: now,
              lastLatencyMs: result.latencyMs,
              lastStatusCode: result.statusCode,
            },
          }
        );

        const counts = await applyActions(svc, actions, now);
        opened += counts.opened;
        resolved += counts.resolved;
      } catch (err) {
        errors += 1;
        logger.error('Failed processing check outcome for service', {
          serviceId: String(svc._id),
          error: err.message,
        });
      }
    }

    const summary = { checked, opened, resolved, errors };
    logger.info('Check tick completed', summary);
    return summary;
  } finally {
    isRunning = false;
  }
}
