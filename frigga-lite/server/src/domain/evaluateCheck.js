/**
 * Pure domain logic for evaluating health check outcomes.
 */

export const HEALTH_STATES = Object.freeze({
  HEALTHY: 'healthy',
  DEGRADED: 'degraded',
  DOWN: 'down',
});

/**
 * Evaluates a single HTTP/TCP check outcome against service thresholds.
 */
export function evaluateCheck({
  statusCode = null,
  expectedStatus = 200,
  latencyMs = 0,
  latencyThresholdMs = 800,
  error = null,
}) {
  if (error) {
    return {
      ok: false,
      state: HEALTH_STATES.DOWN,
      reason: `Check failed: ${error}`,
    };
  }

  if (statusCode !== expectedStatus) {
    return {
      ok: false,
      state: HEALTH_STATES.DOWN,
      reason: `Unexpected status ${statusCode} (expected ${expectedStatus})`,
    };
  }

  if (latencyMs > latencyThresholdMs) {
    return {
      ok: true,
      state: HEALTH_STATES.DEGRADED,
      reason: `High latency ${latencyMs}ms > ${latencyThresholdMs}ms`,
    };
  }

  return {
    ok: true,
    state: HEALTH_STATES.HEALTHY,
    reason: 'OK',
  };
}

/**
 * Computes uptime percentage and average latency from check results.
 */
export function summarizeChecks(checks = []) {
  if (!checks.length) {
    return { total: 0, healthy: 0, degraded: 0, down: 0, uptimePct: 100, avgLatencyMs: 0 };
  }

  let healthy = 0;
  let degraded = 0;
  let down = 0;
  let latencySum = 0;

  for (const c of checks) {
    if (c.state === HEALTH_STATES.HEALTHY) healthy += 1;
    else if (c.state === HEALTH_STATES.DEGRADED) degraded += 1;
    else down += 1;
    latencySum += Number(c.latencyMs) || 0;
  }

  const total = checks.length;
  const upCount = healthy + degraded;
  const uptimePct = Number(((upCount / total) * 100).toFixed(2));
  const avgLatencyMs = Math.round(latencySum / total);

  return { total, healthy, degraded, down, uptimePct, avgLatencyMs };
}
