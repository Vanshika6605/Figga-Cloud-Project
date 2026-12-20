import { describe, expect, test } from '@jest/globals';
import request from 'supertest';
import app from '../../src/app.js';
import { CheckResult } from '../../src/models/CheckResult.js';
import { CostLog } from '../../src/models/CostLog.js';
import { Incident } from '../../src/models/Incident.js';
import { Service } from '../../src/models/Service.js';
import { User } from '../../src/models/User.js';
import {
  evaluateCostAlerts,
  runCostTick,
  truncateToHour,
} from '../../src/services/costSimulator.js';
import { authed, createUser } from '../helpers.js';

describe('Costs and Dashboard API', () => {
  test('spike opens one COST_BUDGET and one COST_ANOMALY incident and GET /api/costs returns documented shape', async () => {
    const { user, token } = await createUser();
    await User.updateOne({ _id: user._id }, { $set: { dailyBudgetCents: 1000 } });

    const now = new Date();
    const currentBucket = truncateToHour(now);
    const baseline = Array.from({ length: 24 }, (_, idx) => ({
      ownerId: user._id,
      serviceName: 'RDS',
      bucket: new Date(currentBucket.getTime() - (idx + 1) * 3600 * 1000),
      amountCents: 100,
    }));
    await CostLog.insertMany(baseline);

    const spikeRes = await authed(request(app).post('/api/costs/simulate-spike'), token).send({
      serviceName: 'RDS',
      multiplier: 10,
    });
    expect(spikeRes.status).toBe(200);
    expect(spikeRes.body.overBudget).toBe(true);
    expect(spikeRes.body.anomalies).toContain('RDS');

    expect(
      await Incident.countDocuments({ ownerId: user._id, type: 'COST_BUDGET', active: true })
    ).toBe(1);
    expect(
      await Incident.countDocuments({ ownerId: user._id, type: 'COST_ANOMALY', active: true })
    ).toBe(1);

    const costsRes = await authed(request(app).get('/api/costs?days=7'), token);
    expect(costsRes.status).toBe(200);
    expect(costsRes.body).toEqual(
      expect.objectContaining({
        budgetCents: 1000,
        todayTotalCents: expect.any(Number),
        days: expect.any(Array),
      })
    );
    expect(costsRes.body.days).toHaveLength(7);
    expect(costsRes.body.days[0]).toEqual(
      expect.objectContaining({
        date: expect.any(String),
        totalCents: expect.any(Number),
        overBudget: expect.any(Boolean),
        byService: expect.any(Object),
      })
    );
  });

  test('GET /api/dashboard returns every documented key and runCostTick updates CostLogs', async () => {
    const { user, token } = await createUser();
    const svc = await Service.create({
      owner: user._id,
      name: 'Portal',
      url: 'https://portal.example.com',
      currentStatus: 'UP',
    });

    const now = new Date();
    await runCostTick({ now, random: () => 0.5 });

    await CheckResult.insertMany([
      {
        serviceId: svc._id,
        ok: true,
        statusCode: 200,
        latencyMs: 90,
        ts: new Date(now.getTime() - 10 * 60000),
      },
      {
        serviceId: svc._id,
        ok: false,
        statusCode: 500,
        latencyMs: 220,
        ts: new Date(now.getTime() - 5 * 60000),
      },
    ]);

    await Incident.create({
      ownerId: user._id,
      serviceId: svc._id,
      type: 'SERVICE_DOWN',
      severity: 'HIGH',
      status: 'RESOLVED',
      active: false,
      dedupKey: `SERVICE_DOWN:${svc._id}`,
      title: 'Resolved outage',
      openedAt: new Date(now.getTime() - 30 * 60000),
      resolvedAt: new Date(now.getTime() - 10 * 60000),
      resolvedBy: 'USER',
    });

    const res = await authed(request(app).get('/api/dashboard'), token);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(
      expect.objectContaining({
        kpis: expect.objectContaining({
          totalServices: 1,
          up: 1,
          degraded: 0,
          down: 0,
          openIncidents: 0,
          todaySpendCents: expect.any(Number),
          dailyBudgetCents: expect.any(Number),
          mttrMinutes: 20,
        }),
        services: expect.any(Array),
        openIncidents: expect.any(Array),
        latencySeries: expect.any(Object),
        costSeries: expect.any(Array),
      })
    );
    expect(res.body.services[0].uptime24hPct).toBe(50);
    expect(res.body.latencySeries[String(svc._id)]).toHaveLength(2);

    const emptyUser = await createUser();
    const emptyDash = await authed(request(app).get('/api/dashboard'), emptyUser.token);
    expect(emptyDash.status).toBe(200);
    expect(emptyDash.body.kpis.totalServices).toBe(0);
    expect(emptyDash.body.kpis.mttrMinutes).toBeNull();

    const missingEval = await evaluateCostAlerts({ ownerId: '64b000000000000000000099' });
    expect(missingEval.overBudget).toBe(false);
  });
});
