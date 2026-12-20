import { describe, expect, test } from '@jest/globals';
import { buildSignals } from '../../src/domain/correlate.js';

describe('buildSignals', () => {
  const openedAt = new Date('2026-12-20T10:00:00Z');
  const incident = { _id: 'inc-1', serviceId: 'svc-1', openedAt };

  test('collects incidents, cost spikes (sigmas=2), and slow checks in +-15m window sorted by time', () => {
    const services = [
      { _id: 'svc-1', name: 'Auth', latencyThresholdMs: 800 },
      { _id: 'svc-2', name: 'api', latencyThresholdMs: 800 },
    ];

    const otherIncidents = [
      {
        _id: 'inc-2',
        type: 'COST_BUDGET',
        title: 'Budget exceeded',
        openedAt: new Date('2026-12-20T10:05:00Z'),
      },
      {
        _id: 'inc-old',
        type: 'SERVICE_DOWN',
        title: 'Too old',
        openedAt: new Date('2026-12-20T09:30:00Z'),
      },
    ];

    const costHistoryByService = {
      RDS: Array.from({ length: 24 }, (_, i) => 100 + (i % 2 === 0 ? 5 : -5)),
    };
    const costBuckets = [
      { serviceName: 'RDS', bucket: new Date('2026-12-20T09:58:00Z'), amountCents: 340 },
    ];

    const slowChecks = [
      { serviceId: 'svc-2', ts: new Date('2026-12-20T09:59:00Z'), latencyMs: 1200 },
      { serviceId: 'svc-1', ts: new Date('2026-12-20T09:59:00Z'), latencyMs: 1500 },
    ];

    const signals = buildSignals({
      incident,
      otherIncidents,
      costBuckets,
      costHistoryByService,
      slowChecks,
      services,
    });

    expect(signals).toHaveLength(3);
    expect(signals[0].kind).toBe('COST');
    expect(signals[0].offsetMinutes).toBe(-2);
    expect(signals[0].text).toContain('RDS spend 3.4x its hourly mean');

    expect(signals[1].kind).toBe('LATENCY');
    expect(signals[1].offsetMinutes).toBe(-1);
    expect(signals[1].text).toBe('api latency 1200 ms, threshold 800');

    expect(signals[2].kind).toBe('INCIDENT');
    expect(signals[2].offsetMinutes).toBe(5);
  });
});
