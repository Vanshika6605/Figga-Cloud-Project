import { describe, it, expect } from 'vitest';
import {
  INCIDENT_SEVERITY,
  INCIDENT_STATUS,
  canTransitionIncident,
  deriveSeverity,
  shouldOpenIncident,
  shouldResolveIncident,
} from '../../src/domain/transitions.js';

describe('incident transitions', () => {
  it('opens incident after consecutive down checks', () => {
    expect(shouldOpenIncident(['down', 'down', 'healthy'], { failureThreshold: 2 })).toBe(true);
    expect(shouldOpenIncident(['down', 'healthy', 'down'], { failureThreshold: 2 })).toBe(false);
  });

  it('resolves incident after consecutive healthy checks', () => {
    expect(shouldResolveIncident(['healthy', 'healthy', 'down'], { recoveryThreshold: 2 })).toBe(true);
    expect(shouldResolveIncident(['healthy', 'down'], { recoveryThreshold: 2 })).toBe(false);
  });

  it('validates allowed status transitions', () => {
    expect(canTransitionIncident(INCIDENT_STATUS.OPEN, INCIDENT_STATUS.ACKNOWLEDGED)).toBe(true);
    expect(canTransitionIncident(INCIDENT_STATUS.OPEN, INCIDENT_STATUS.RESOLVED)).toBe(true);
    expect(canTransitionIncident(INCIDENT_STATUS.ACKNOWLEDGED, INCIDENT_STATUS.OPEN)).toBe(false);
  });

  it('derives severity from environment, failures, and cost spike', () => {
    expect(deriveSeverity({ consecutiveFailures: 3, environment: 'prod' })).toBe(INCIDENT_SEVERITY.CRITICAL);
    expect(deriveSeverity({ consecutiveFailures: 2, environment: 'staging' })).toBe(INCIDENT_SEVERITY.HIGH);
    expect(deriveSeverity({ consecutiveFailures: 0, isCostAnomaly: true })).toBe(INCIDENT_SEVERITY.MEDIUM);
  });
});
