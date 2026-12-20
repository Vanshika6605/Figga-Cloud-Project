import { describe, it, expect } from 'vitest';
import { HEALTH_STATES, evaluateCheck, summarizeChecks } from '../../src/domain/evaluateCheck.js';

describe('evaluateCheck', () => {
  it('returns healthy when status matches and latency is within threshold', () => {
    const res = evaluateCheck({
      statusCode: 200,
      expectedStatus: 200,
      latencyMs: 120,
      latencyThresholdMs: 800,
    });
    expect(res).toEqual({
      ok: true,
      state: HEALTH_STATES.HEALTHY,
      reason: 'OK',
    });
  });

  it('returns degraded when latency exceeds threshold', () => {
    const res = evaluateCheck({
      statusCode: 200,
      expectedStatus: 200,
      latencyMs: 1250,
      latencyThresholdMs: 800,
    });
    expect(res.ok).toBe(true);
    expect(res.state).toBe(HEALTH_STATES.DEGRADED);
  });

  it('returns down on unexpected status code', () => {
    const res = evaluateCheck({
      statusCode: 503,
      expectedStatus: 200,
      latencyMs: 200,
    });
    expect(res.ok).toBe(false);
    expect(res.state).toBe(HEALTH_STATES.DOWN);
  });

  it('returns down when probe error is present', () => {
    const res = evaluateCheck({
      statusCode: null,
      latencyMs: 8000,
      error: 'Timeout after 8000ms',
    });
    expect(res.ok).toBe(false);
    expect(res.state).toBe(HEALTH_STATES.DOWN);
    expect(res.reason).toContain('Timeout');
  });
});

describe('summarizeChecks', () => {
  it('computes uptime percentage and average latency', () => {
    const summary = summarizeChecks([
      { state: 'healthy', latencyMs: 100 },
      { state: 'degraded', latencyMs: 900 },
      { state: 'down', latencyMs: 200 },
      { state: 'healthy', latencyMs: 200 },
    ]);
    expect(summary.total).toBe(4);
    expect(summary.uptimePct).toBe(75);
    expect(summary.avgLatencyMs).toBe(350);
  });
});
