import { afterAll, beforeAll, beforeEach, describe, expect, test } from '@jest/globals';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/frigga-lite-monitor-test';
process.env.JWT_SECRET = 'test-jwt-secret-at-least-16-chars';
process.env.NODE_ENV = 'test';

const { connect, disconnect } = await import('../../src/config/db.js');
const { User } = await import('../../src/models/User.js');
const { Service } = await import('../../src/models/Service.js');
const { CheckResult } = await import('../../src/models/CheckResult.js');
const { Incident } = await import('../../src/models/Incident.js');
const { checkService } = await import('../../src/services/checker.js');
const { runChecksTick } = await import('../../src/services/monitorService.js');

describe('Checker and MonitorService', () => {
  let mongoServer;
  let owner;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connect(mongoServer.getUri());
    await Promise.all([User.syncIndexes(), Service.syncIndexes(), Incident.syncIndexes()]);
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
    ]);
    owner = await User.create({
      name: 'Monitor User',
      email: 'monitor@example.com',
      passwordHash: 'hashed',
    });
  });

  test('checkService returns synthetic 503 when simulateOutage is true', async () => {
    const res = await checkService({
      url: 'https://never-called.invalid',
      expectedStatus: 200,
      simulateOutage: true,
    });
    expect(res).toEqual({
      ok: false,
      statusCode: 503,
      latencyMs: null,
      error: 'Simulated outage',
    });
  });

  test('runChecksTick opens incident after 2 failures and auto-resolves after 2 recoveries', async () => {
    const svc = await Service.create({
      owner: owner._id,
      name: 'Checkout',
      url: 'https://checkout.example.com',
    });

    const failCheck = async () => ({
      ok: false,
      statusCode: 503,
      latencyMs: 120,
      error: 'Unexpected status 503',
    });

    const tick1 = await runChecksTick({ now: new Date('2026-12-20T06:00:00Z'), check: failCheck });
    expect(tick1).toEqual({ checked: 1, opened: 0, resolved: 0, errors: 0 });

    const tick2 = await runChecksTick({ now: new Date('2026-12-20T06:00:30Z'), check: failCheck });
    expect(tick2).toEqual({ checked: 1, opened: 1, resolved: 0, errors: 0 });

    const afterFail = await Service.findById(svc._id);
    expect(afterFail.currentStatus).toBe('DOWN');
    expect(await CheckResult.countDocuments({ serviceId: svc._id })).toBe(2);

    const okCheck = async () => ({ ok: true, statusCode: 200, latencyMs: 85, error: null });

    await runChecksTick({ now: new Date('2026-12-20T06:01:00Z'), check: okCheck });
    const tick4 = await runChecksTick({ now: new Date('2026-12-20T06:01:30Z'), check: okCheck });
    expect(tick4).toEqual({ checked: 1, opened: 0, resolved: 1, errors: 0 });

    const afterRecover = await Service.findById(svc._id);
    expect(afterRecover.currentStatus).toBe('UP');
  });

  test('runChecksTick isolates per-service errors and skips overlapping ticks', async () => {
    await Service.create([
      { owner: owner._id, name: 'Broken', url: 'https://broken.example.com' },
      { owner: owner._id, name: 'Healthy', url: 'https://healthy.example.com' },
    ]);

    let releaseFirst;
    const slowPromise = new Promise((resolve) => {
      releaseFirst = resolve;
    });

    const mixedCheck = async (svc) => {
      if (svc.name === 'Broken') {
        throw new Error('Unexpected check crash');
      }
      await slowPromise;
      return { ok: true, statusCode: 200, latencyMs: 50, error: null };
    };

    const firstRun = runChecksTick({ check: mixedCheck });
    const overlapping = await runChecksTick({ check: mixedCheck });
    expect(overlapping.skipped).toBe(true);

    releaseFirst();
    const summary = await firstRun;
    expect(summary).toEqual({ checked: 1, opened: 0, resolved: 0, errors: 1 });
  });
});
