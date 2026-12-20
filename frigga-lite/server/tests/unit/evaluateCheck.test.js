import { describe, expect, test } from '@jest/globals';
import { evaluateCheck } from '../../src/domain/evaluateCheck.js';

const cfg = {
  serviceId: 'svc-1',
  serviceName: 'Core API',
  latencyThresholdMs: 800,
};

const baseState = {
  consecutiveFailures: 0,
  consecutiveSuccesses: 0,
  consecutiveSlow: 0,
  consecutiveFast: 0,
  currentStatus: 'UNKNOWN',
};

describe('evaluateCheck', () => {
  test('1st failure increments failures, resets ok counters, and keeps previous status unchanged', () => {
    const state = {
      consecutiveFailures: 0,
      consecutiveSuccesses: 5,
      consecutiveSlow: 2,
      consecutiveFast: 1,
      currentStatus: 'UP',
    };
    const { nextState, actions } = evaluateCheck(state, { ok: false, latencyMs: 250 }, cfg);

    expect(nextState).toEqual({
      consecutiveFailures: 1,
      consecutiveSuccesses: 0,
      consecutiveSlow: 0,
      consecutiveFast: 0,
      currentStatus: 'UP',
    });
    expect(actions).toEqual([]);
  });

  test('2nd consecutive failure sets status DOWN and emits HIGH SERVICE_DOWN OPEN_INCIDENT', () => {
    const state = { ...baseState, consecutiveFailures: 1, currentStatus: 'UP' };
    const { nextState, actions } = evaluateCheck(state, { ok: false, latencyMs: 500 }, cfg);

    expect(nextState.currentStatus).toBe('DOWN');
    expect(nextState.consecutiveFailures).toBe(2);
    expect(actions).toEqual([
      {
        type: 'OPEN_INCIDENT',
        incidentType: 'SERVICE_DOWN',
        severity: 'HIGH',
        dedupKey: 'SERVICE_DOWN:svc-1',
        title: 'Core API is down',
        evidence: { failures: 2, latencyMs: 500, threshold: 800 },
      },
    ]);
  });

  test('6th consecutive failure emits CRITICAL SERVICE_DOWN OPEN_INCIDENT', () => {
    const state = { ...baseState, consecutiveFailures: 5, currentStatus: 'DOWN' };
    const { nextState, actions } = evaluateCheck(state, { ok: false, latencyMs: 900 }, cfg);

    expect(nextState.consecutiveFailures).toBe(6);
    expect(nextState.currentStatus).toBe('DOWN');
    expect(actions).toHaveLength(1);
    expect(actions[0].severity).toBe('CRITICAL');
    expect(actions[0].incidentType).toBe('SERVICE_DOWN');
  });

  test('timeout result (ok false, latencyMs null) counts as a failure', () => {
    const state = { ...baseState, consecutiveFailures: 1, currentStatus: 'UP' };
    const { nextState, actions } = evaluateCheck(state, { ok: false, latencyMs: null }, cfg);

    expect(nextState.consecutiveFailures).toBe(2);
    expect(nextState.currentStatus).toBe('DOWN');
    expect(actions[0].evidence.latencyMs).toBeNull();
  });

  test('1st ok check while DOWN keeps status DOWN until 2 consecutive successes', () => {
    const state = { ...baseState, consecutiveFailures: 3, currentStatus: 'DOWN' };
    const { nextState, actions } = evaluateCheck(state, { ok: true, latencyMs: 150 }, cfg);

    expect(nextState.consecutiveFailures).toBe(0);
    expect(nextState.consecutiveSuccesses).toBe(1);
    expect(nextState.consecutiveFast).toBe(1);
    expect(nextState.currentStatus).toBe('DOWN');
    expect(actions).toEqual([]);
  });

  test('2nd consecutive ok check while DOWN sets status UP and resolves SERVICE_DOWN', () => {
    const state = {
      ...baseState,
      consecutiveSuccesses: 1,
      consecutiveFast: 1,
      currentStatus: 'DOWN',
    };
    const { nextState, actions } = evaluateCheck(state, { ok: true, latencyMs: 150 }, cfg);

    expect(nextState.currentStatus).toBe('UP');
    expect(nextState.consecutiveSuccesses).toBe(2);
    expect(nextState.consecutiveFast).toBe(2);
    expect(actions).toEqual([
      {
        type: 'RESOLVE_INCIDENT',
        incidentType: 'SERVICE_DOWN',
        dedupKey: 'SERVICE_DOWN:svc-1',
        note: 'Recovered: 2 consecutive successful checks',
      },
      {
        type: 'RESOLVE_INCIDENT',
        incidentType: 'HIGH_LATENCY',
        dedupKey: 'HIGH_LATENCY:svc-1',
        note: 'Recovered: 2 consecutive fast checks',
      },
    ]);
  });

  test('3rd consecutive slow ok check sets status DEGRADED and opens MEDIUM HIGH_LATENCY', () => {
    const state = {
      ...baseState,
      consecutiveSuccesses: 2,
      consecutiveSlow: 2,
      currentStatus: 'UP',
    };
    const { nextState, actions } = evaluateCheck(state, { ok: true, latencyMs: 1200 }, cfg);

    expect(nextState.consecutiveSlow).toBe(3);
    expect(nextState.consecutiveFast).toBe(0);
    expect(nextState.currentStatus).toBe('DEGRADED');
    expect(actions).toEqual([
      {
        type: 'OPEN_INCIDENT',
        incidentType: 'HIGH_LATENCY',
        severity: 'MEDIUM',
        dedupKey: 'HIGH_LATENCY:svc-1',
        title: 'Core API high latency',
        evidence: { failures: 0, latencyMs: 1200, threshold: 800 },
      },
    ]);
  });

  test('2nd consecutive fast check resolves HIGH_LATENCY and sets status UP', () => {
    const state = {
      ...baseState,
      consecutiveSuccesses: 4,
      consecutiveSlow: 0,
      consecutiveFast: 1,
      currentStatus: 'DEGRADED',
    };
    const { nextState, actions } = evaluateCheck(state, { ok: true, latencyMs: 200 }, cfg);

    expect(nextState.consecutiveFast).toBe(2);
    expect(nextState.currentStatus).toBe('UP');
    expect(actions).toEqual([
      {
        type: 'RESOLVE_INCIDENT',
        incidentType: 'HIGH_LATENCY',
        dedupKey: 'HIGH_LATENCY:svc-1',
        note: 'Recovered: 2 consecutive fast checks',
      },
    ]);
  });
});
