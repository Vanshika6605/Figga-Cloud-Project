import { describe, expect, test } from '@jest/globals';
import { applyTransition } from '../../src/domain/transitions.js';

describe('applyTransition', () => {
  const now = new Date('2026-12-20T06:00:00Z');

  test('transitions OPEN to ACKNOWLEDGED without mutating input', () => {
    const incident = { status: 'OPEN', active: true };
    const result = applyTransition(incident, 'acknowledge', now);

    expect(incident.status).toBe('OPEN');
    expect(result).toEqual({
      status: 'ACKNOWLEDGED',
      active: true,
      acknowledgedAt: now,
      timelineEntry: {
        at: now,
        event: 'ACKNOWLEDGED',
        note: 'Incident acknowledged',
      },
    });
  });

  test('transitions OPEN to RESOLVED', () => {
    const result = applyTransition({ status: 'OPEN' }, 'resolve', now, 'USER');

    expect(result.status).toBe('RESOLVED');
    expect(result.active).toBe(false);
    expect(result.resolvedAt).toBe(now);
    expect(result.resolvedBy).toBe('USER');
    expect(result.timelineEntry.event).toBe('RESOLVED');
  });

  test('transitions ACKNOWLEDGED to RESOLVED', () => {
    const result = applyTransition({ status: 'ACKNOWLEDGED' }, 'resolve', now, 'AUTO');

    expect(result.status).toBe('RESOLVED');
    expect(result.active).toBe(false);
    expect(result.resolvedBy).toBe('AUTO');
    expect(result.timelineEntry.event).toBe('AUTO_RESOLVED');
  });

  test('throws 409 INVALID_TRANSITION on double resolve', () => {
    expect(() => applyTransition({ status: 'RESOLVED' }, 'resolve', now)).toThrow(
      expect.objectContaining({ statusCode: 409, code: 'INVALID_TRANSITION' })
    );
  });

  test('throws 409 INVALID_TRANSITION when acknowledging ACKNOWLEDGED or RESOLVED', () => {
    expect(() => applyTransition({ status: 'ACKNOWLEDGED' }, 'acknowledge', now)).toThrow(
      expect.objectContaining({ statusCode: 409, code: 'INVALID_TRANSITION' })
    );
    expect(() => applyTransition({ status: 'RESOLVED' }, 'acknowledge', now)).toThrow(
      expect.objectContaining({ statusCode: 409, code: 'INVALID_TRANSITION' })
    );
  });
});
