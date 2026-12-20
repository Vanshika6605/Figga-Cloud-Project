/**
 * Pure health-check evaluation engine. No I/O, no Date.now(), no Math.random().
 */

/**
 * Evaluates a single health-check outcome against current service state and config.
 * @param {{
 *   consecutiveFailures?: number,
 *   consecutiveSuccesses?: number,
 *   consecutiveSlow?: number,
 *   consecutiveFast?: number,
 *   currentStatus?: 'UNKNOWN'|'UP'|'DEGRADED'|'DOWN'
 * }} state - Current persisted service counters and status.
 * @param {{ ok: boolean, latencyMs: number | null }} result - Probe result.
 * @param {{ serviceId: string, serviceName: string, latencyThresholdMs: number }} cfg - Service thresholds.
 * @returns {{
 *   nextState: {
 *     consecutiveFailures: number,
 *     consecutiveSuccesses: number,
 *     consecutiveSlow: number,
 *     consecutiveFast: number,
 *     currentStatus: 'UNKNOWN'|'UP'|'DEGRADED'|'DOWN'
 *   },
 *   actions: Array<Record<string, unknown>>
 * }}
 */
export function evaluateCheck(state, result, cfg) {
  const prevFailures = state.consecutiveFailures ?? 0;
  const prevSuccesses = state.consecutiveSuccesses ?? 0;
  const prevSlow = state.consecutiveSlow ?? 0;
  const prevFast = state.consecutiveFast ?? 0;
  const prevStatus = state.currentStatus ?? 'UNKNOWN';

  let consecutiveFailures;
  let consecutiveSuccesses;
  let consecutiveSlow;
  let consecutiveFast;

  if (!result.ok) {
    consecutiveFailures = prevFailures + 1;
    consecutiveSuccesses = 0;
    consecutiveSlow = 0;
    consecutiveFast = 0;
  } else {
    consecutiveFailures = 0;
    consecutiveSuccesses = prevSuccesses + 1;
    const isSlow =
      result.latencyMs !== null &&
      result.latencyMs !== undefined &&
      result.latencyMs > cfg.latencyThresholdMs;
    if (isSlow) {
      consecutiveSlow = prevSlow + 1;
      consecutiveFast = 0;
    } else {
      consecutiveSlow = 0;
      consecutiveFast = prevFast + 1;
    }
  }

  let currentStatus;
  if (consecutiveFailures >= 2) {
    currentStatus = 'DOWN';
  } else if (consecutiveFailures === 1) {
    currentStatus = prevStatus;
  } else if (prevStatus === 'DOWN' && consecutiveSuccesses < 2) {
    currentStatus = 'DOWN';
  } else if (consecutiveSlow >= 3) {
    currentStatus = 'DEGRADED';
  } else {
    currentStatus = 'UP';
  }

  const actions = [];
  const downDedupKey = `SERVICE_DOWN:${cfg.serviceId}`;
  const latencyDedupKey = `HIGH_LATENCY:${cfg.serviceId}`;
  const evidence = {
    failures: consecutiveFailures,
    latencyMs: result.latencyMs,
    threshold: cfg.latencyThresholdMs,
  };

  if (consecutiveFailures === 2) {
    actions.push({
      type: 'OPEN_INCIDENT',
      incidentType: 'SERVICE_DOWN',
      severity: 'HIGH',
      dedupKey: downDedupKey,
      title: `${cfg.serviceName} is down`,
      evidence,
    });
  } else if (consecutiveFailures === 6) {
    actions.push({
      type: 'OPEN_INCIDENT',
      incidentType: 'SERVICE_DOWN',
      severity: 'CRITICAL',
      dedupKey: downDedupKey,
      title: `${cfg.serviceName} is down`,
      evidence,
    });
  }

  if (consecutiveSuccesses === 2) {
    actions.push({
      type: 'RESOLVE_INCIDENT',
      incidentType: 'SERVICE_DOWN',
      dedupKey: downDedupKey,
      note: 'Recovered: 2 consecutive successful checks',
    });
  }

  if (consecutiveSlow === 3) {
    actions.push({
      type: 'OPEN_INCIDENT',
      incidentType: 'HIGH_LATENCY',
      severity: 'MEDIUM',
      dedupKey: latencyDedupKey,
      title: `${cfg.serviceName} high latency`,
      evidence,
    });
  }

  if (consecutiveFast === 2) {
    actions.push({
      type: 'RESOLVE_INCIDENT',
      incidentType: 'HIGH_LATENCY',
      dedupKey: latencyDedupKey,
      note: 'Recovered: 2 consecutive fast checks',
    });
  }

  return {
    nextState: {
      consecutiveFailures,
      consecutiveSuccesses,
      consecutiveSlow,
      consecutiveFast,
      currentStatus,
    },
    actions,
  };
}
