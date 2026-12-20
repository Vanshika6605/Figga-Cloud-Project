import { Service } from '../models/Service.js';
import { CheckResult } from '../models/CheckResult.js';
import { evaluateCheck } from '../domain/evaluateCheck.js';
import { processCheckOutcome } from './incidentEngine.service.js';
import { logger } from '../utils/logger.js';

const PROBE_TIMEOUT_MS = 8000;

export async function probeUrl({ url, method = 'GET', timeoutMs = PROBE_TIMEOUT_MS }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = performance.now();

  try {
    const response = await fetch(url, {
      method,
      signal: controller.signal,
      redirect: 'follow',
    });
    const latencyMs = Math.round(performance.now() - startedAt);
    return { statusCode: response.status, latencyMs, error: null };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - startedAt);
    const error = err.name === 'AbortError' ? `Timeout after ${timeoutMs}ms` : err.message;
    return { statusCode: null, latencyMs, error };
  } finally {
    clearTimeout(timer);
  }
}

export async function runCheckForService(service, probeFn = probeUrl) {
  const probe = await probeFn({ url: service.url, method: service.method });
  const evaluation = evaluateCheck({
    statusCode: probe.statusCode,
    expectedStatus: service.expectedStatus,
    latencyMs: probe.latencyMs,
    latencyThresholdMs: service.latencyThresholdMs,
    error: probe.error,
  });

  const checkResult = await CheckResult.create({
    serviceId: service._id,
    ok: evaluation.ok,
    state: evaluation.state,
    statusCode: probe.statusCode,
    latencyMs: probe.latencyMs,
    reason: evaluation.reason,
    checkedAt: new Date(),
  });

  service.status = evaluation.state;
  service.lastCheckedAt = checkResult.checkedAt;
  service.lastLatencyMs = checkResult.latencyMs;
  await service.save();

  await processCheckOutcome(service, checkResult);

  return checkResult;
}

export async function runAllActiveChecks() {
  const services = await Service.find({ isActive: true });
  const results = [];

  for (const service of services) {
    try {
      const result = await runCheckForService(service);
      results.push({ serviceId: service._id, state: result.state, latencyMs: result.latencyMs });
    } catch (err) {
      logger.error('Failed running check for service', {
        serviceId: String(service._id),
        error: err.message,
      });
    }
  }

  return results;
}
