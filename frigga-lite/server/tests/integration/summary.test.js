import { describe, expect, test } from '@jest/globals';
import request from 'supertest';
import app from '../../src/app.js';
import { CheckResult } from '../../src/models/CheckResult.js';
import { CostLog } from '../../src/models/CostLog.js';
import { Incident } from '../../src/models/Incident.js';
import { Service } from '../../src/models/Service.js';
import { generateSummary } from '../../src/services/aiSummary.js';
import { truncateToHour } from '../../src/services/costSimulator.js';
import { openIncident } from '../../src/services/incidentEngine.js';
import { authed, createUser } from '../helpers.js';

describe('Incident correlation and AI summary', () => {
  test('GET /api/incidents/:id returns { incident, signals } with correlated slow check', async () => {
    const { user, token } = await createUser();
    const svcA = await Service.create({ owner: user._id, name: 'Auth', url: 'https://a.example.com' });
    const svcB = await Service.create({
      owner: user._id,
      name: 'Billing',
      url: 'https://b.example.com',
      latencyThresholdMs: 500,
    });

    const openedAt = new Date('2026-12-20T10:00:00Z');
    const { incident } = await openIncident({
      ownerId: user._id,
      serviceId: svcA._id,
      type: 'SERVICE_DOWN',
      severity: 'HIGH',
      dedupKey: `SERVICE_DOWN:${svcA._id}`,
      title: 'Auth down',
      now: openedAt,
    });

    await CheckResult.create({
      serviceId: svcB._id,
      ts: new Date('2026-12-20T09:58:00Z'),
      ok: true,
      statusCode: 200,
      latencyMs: 950,
    });

    const currentHour = truncateToHour(openedAt);
    await CostLog.insertMany([
      ...Array.from({ length: 24 }, (_, i) => ({
        ownerId: user._id,
        serviceName: 'RDS',
        bucket: new Date(currentHour.getTime() - (i + 1) * 3600 * 1000),
        amountCents: 100,
      })),
      { ownerId: user._id, serviceName: 'RDS', bucket: currentHour, amountCents: 400 },
    ]);

    const res = await authed(request(app).get(`/api/incidents/${incident._id}`), token);
    expect(res.status).toBe(200);
    expect(res.body.incident._id).toBe(String(incident._id));
    expect(res.body.signals.length).toBeGreaterThanOrEqual(2);
    expect(res.body.signals.some((s) => s.kind === 'LATENCY')).toBe(true);
    expect(res.body.signals.some((s) => s.kind === 'COST')).toBe(true);
  });

  test('generateSummary saves LLM output on success and falls back to TEMPLATE on timeout or empty body', async () => {
    const { user } = await createUser();
    const svc = await Service.create({ owner: user._id, name: 'Core', url: 'https://c.example.com' });
    const { incident } = await openIncident({
      ownerId: user._id,
      serviceId: svc._id,
      type: 'SERVICE_DOWN',
      severity: 'HIGH',
      dedupKey: `SERVICE_DOWN:${svc._id}`,
      title: 'Core down',
      details: { failures: 2 },
    });

    const llmOk = await generateSummary(String(incident._id), user._id, {
      llmCall: async () => 'Upstream timed out. Restart the worker pool.',
    });
    expect(llmOk.source).toBe('LLM');
    expect(llmOk.text).toBe('Upstream timed out. Restart the worker pool.');

    const llmTimeout = await generateSummary(String(incident._id), user._id, {
      llmCall: async () => {
        throw new Error('timeout of 8000ms exceeded');
      },
    });
    expect(llmTimeout.source).toBe('TEMPLATE');
    expect(llmTimeout.text).toContain('Core failed 2 consecutive checks');

    const llmEmpty = await generateSummary(String(incident._id), user._id, {
      llmCall: async () => '   ',
    });
    expect(llmEmpty.source).toBe('TEMPLATE');

    const saved = await Incident.findById(incident._id);
    expect(saved.timeline.some((t) => t.event === 'SUMMARY_GENERATED')).toBe(true);
  });

  test('POST /api/incidents/:id/summary rate limits after 5 requests per minute per user', async () => {
    const { user, token } = await createUser();
    const svc = await Service.create({ owner: user._id, name: 'Edge', url: 'https://e.example.com' });
    const { incident } = await openIncident({
      ownerId: user._id,
      serviceId: svc._id,
      type: 'SERVICE_DOWN',
      severity: 'HIGH',
      dedupKey: `SERVICE_DOWN:${svc._id}`,
      title: 'Edge down',
    });

    for (let i = 0; i < 5; i += 1) {
      const ok = await authed(request(app).post(`/api/incidents/${incident._id}/summary`), token);
      expect(ok.status).toBe(200);
      expect(ok.body.aiSummary.source).toBe('TEMPLATE');
    }

    const sixth = await authed(request(app).post(`/api/incidents/${incident._id}/summary`), token);
    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe('RATE_LIMITED');
  });
});
