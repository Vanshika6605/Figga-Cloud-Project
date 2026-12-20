import { afterAll, beforeAll, beforeEach, describe, expect, test } from '@jest/globals';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/frigga-lite-costs-test';
process.env.JWT_SECRET = 'test-jwt-secret-at-least-16-chars';
process.env.NODE_ENV = 'test';

const { connect, disconnect } = await import('../../src/config/db.js');
const { User } = await import('../../src/models/User.js');
const { Service } = await import('../../src/models/Service.js');
const { CheckResult } = await import('../../src/models/CheckResult.js');
const { Incident } = await import('../../src/models/Incident.js');
const { CostLog } = await import('../../src/models/CostLog.js');
const { runCostTick, truncateToHour } = await import('../../src/services/costSimulator.js');
const { default: app } = await import('../../src/app.js');

async function createAuthUser(email) {
  const res = await request(app).post('/api/auth/register').send({
    name: 'FinOps',
    email,
    password: 'Password1',
  });
  return { user: res.body.user, token: res.body.token };
}

describe('Costs and Dashboard API', () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connect(mongoServer.getUri());
    await Promise.all([
      User.syncIndexes(),
      Service.syncIndexes(),
      Incident.syncIndexes(),
      CostLog.syncIndexes(),
    ]);
  }, 60000);

  afterAll(async () => {
    await disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Service.deleteMany({}),
      CheckResult.deleteMany({}),
      Incident.deleteMany({}),
      CostLog.deleteMany({}),
    ]);
  });

  test('runCostTick increments CostLogs and simulate-spike triggers budget and anomaly alerts', async () => {
    const owner = await createAuthUser('costs@example.com');
    await User.updateOne({ _id: owner.user._id }, { $set: { dailyBudgetCents: 1000 } });

    await Service.create({
      owner: owner.user._id,
      name: 'API',
      url: 'https://api.example.com',
    });

    const now = new Date();
    const currentBucket = truncateToHour(now);

    // Seed 24 previous full hours of RDS so anomaly detection has baseline
    const historyDocs = Array.from({ length: 24 }, (_, idx) => ({
      ownerId: owner.user._id,
      serviceName: 'RDS',
      bucket: new Date(currentBucket.getTime() - (idx + 1) * 3600 * 1000),
      amountCents: 100,
    }));
    await CostLog.insertMany(historyDocs);

    const tick = await runCostTick({ now, random: () => 0.5 });
    expect(tick.usersProcessed).toBe(1);

    const spikeRes = await request(app)
      .post('/api/costs/simulate-spike')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ serviceName: 'RDS', multiplier: 10 });

    expect(spikeRes.status).toBe(200);
    expect(spikeRes.body.overBudget).toBe(true);
    expect(spikeRes.body.anomalies).toContain('RDS');

    const costsRes = await request(app)
      .get('/api/costs?days=7')
      .set('Authorization', `Bearer ${owner.token}`);
    expect(costsRes.status).toBe(200);
    expect(costsRes.body.budgetCents).toBe(1000);
    expect(costsRes.body.days).toHaveLength(7);
    expect(costsRes.body.days.at(-1).overBudget).toBe(true);
  });

  test('GET /api/dashboard returns KPIs, uptime24hPct, openIncidents, latencySeries, and costSeries', async () => {
    const owner = await createAuthUser('dash@example.com');
    const svc = await Service.create({
      owner: owner.user._id,
      name: 'Web',
      url: 'https://web.example.com',
      currentStatus: 'UP',
    });

    const now = new Date();
    await CheckResult.insertMany([
      {
        serviceId: svc._id,
        ok: true,
        statusCode: 200,
        latencyMs: 100,
        ts: new Date(now.getTime() - 10 * 60000),
      },
      {
        serviceId: svc._id,
        ok: false,
        statusCode: 500,
        latencyMs: 200,
        ts: new Date(now.getTime() - 5 * 60000),
      },
    ]);

    await Incident.create({
      ownerId: owner.user._id,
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

    const dashRes = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${owner.token}`);

    expect(dashRes.status).toBe(200);
    expect(dashRes.body.kpis.totalServices).toBe(1);
    expect(dashRes.body.kpis.up).toBe(1);
    expect(dashRes.body.kpis.mttrMinutes).toBe(20);
    expect(dashRes.body.services[0].uptime24hPct).toBe(50);
    expect(dashRes.body.latencySeries[String(svc._id)]).toHaveLength(2);
    expect(dashRes.body.costSeries).toHaveLength(7);
  });
});
