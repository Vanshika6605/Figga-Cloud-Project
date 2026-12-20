/**
 * Pure state-transition rules for incidents and service health.
 */

export const INCIDENT_STATUS = Object.freeze({
  OPEN: 'open',
  ACKNOWLEDGED: 'acknowledged',
  RESOLVED: 'resolved',
});

export const INCIDENT_SEVERITY = Object.freeze({
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  CRITICAL: 'critical',
});

const ALLOWED_TRANSITIONS = {
  [INCIDENT_STATUS.OPEN]: new Set([INCIDENT_STATUS.ACKNOWLEDGED, INCIDENT_STATUS.RESOLVED]),
  [INCIDENT_STATUS.ACKNOWLEDGED]: new Set([INCIDENT_STATUS.RESOLVED]),
  [INCIDENT_STATUS.RESOLVED]: new Set([INCIDENT_STATUS.OPEN]),
};

export function canTransitionIncident(fromStatus, toStatus) {
  const allowed = ALLOWED_TRANSITIONS[fromStatus];
  return Boolean(allowed && allowed.has(toStatus));
}

/**
 * Determines whether consecutive failing checks should open an incident.
 */
export function shouldOpenIncident(recentStates = [], { failureThreshold = 2 } = {}) {
  if (recentStates.length < failureThreshold) return false;
  const window = recentStates.slice(0, failureThreshold);
  return window.every((s) => s === 'down');
}

/**
 * Determines whether consecutive healthy checks should auto-resolve an open incident.
 */
export function shouldResolveIncident(recentStates = [], { recoveryThreshold = 2 } = {}) {
  if (recentStates.length < recoveryThreshold) return false;
  const window = recentStates.slice(0, recoveryThreshold);
  return window.every((s) => s === 'healthy');
}

export function deriveSeverity({ consecutiveFailures = 0, isCostAnomaly = false, environment = 'prod' }) {
  if (environment === 'prod' && consecutiveFailures >= 3) return INCIDENT_SEVERITY.CRITICAL;
  if (consecutiveFailures >= 2) return INCIDENT_SEVERITY.HIGH;
  if (isCostAnomaly) return INCIDENT_SEVERITY.MEDIUM;
  return INCIDENT_SEVERITY.LOW;
}
