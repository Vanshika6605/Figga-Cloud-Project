import bcrypt from 'bcrypt';
import { connect, disconnect } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { CheckResult } from '../src/models/CheckResult.js';
import { CostLog } from '../src/models/CostLog.js';
import { CLOUD_SERVICES } from '../src/models/enums.js';
import { Incident } from '../src/models/Incident.js';
import { Service } from '../src/models/Service.js';
import { User } from '../src/models/User.js';
import { BASE_HOURLY_CENTS, truncateToHour } from '../src/services/costSimulator.js';
import { logger } from '../src/utils/logger.js';

/**
 * Deterministic PRNG (mulberry32) so seeded cost data is identical on every run.
 * @param {number} seed
 * @returns {() => number}
 */
function createSeededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Idempotently seeds the demo user, 4 services, 7 days of hourly CostLogs, and 3 resolved incidents.
 * @returns {Promise<void>}
 */
async function seed() {
  await connect();

  const demoEmail = 'demo@frigga-lite.dev';
  const existingUser = await User.findOne({ email: demoEmail });
  if (existingUser) {
    const existingServices = await Service.find({ owner: existingUser._id }).select('_id').lean();
    const svcIds = existingServices.map((s) => s._id);
    await Promise.all([
      CheckResult.deleteMany({ serviceId: { $in: svcIds } }),
      Service.deleteMany({ owner: existingUser._id }),
      Incident.deleteMany({ ownerId: existingUser._id }),
      CostLog.deleteMany({ ownerId: existingUser._id }),
      User.deleteOne({ _id: existingUser._id }),
    ]);
  }

  const passwordHash = await bcrypt.hash('Demo1234!', 10);
  const user = await User.create({
    email: demoEmail,
    passwordHash,
    name: 'Demo',
    dailyBudgetCents: 12000,
  });

  const apiBaseUrl = (
    process.env.SEED_API_URL ||
    process.env.API_BASE_URL ||
    `http://localhost:${env.PORT}`
  ).replace(/\/+$/, '');

  const services = await Service.insertMany([
    {
      owner: user._id,
      name: 'Example Portal',
      url: 'https://example.com',
      currentStatus: 'UP',
      lastLatencyMs: 95,
      lastStatusCode: 200,
      lastCheckedAt: new Date(),
    },
    {
      owner: user._id,
      name: 'Wikipedia Edge',
      url: 'https://www.wikipedia.org',
      currentStatus: 'UP',
      lastLatencyMs: 140,
      lastStatusCode: 200,
      lastCheckedAt: new Date(),
    },
    {
      owner: user._id,
      name: 'GitHub API',
      url: 'https://api.github.com',
      currentStatus: 'UP',
      lastLatencyMs: 110,
      lastStatusCode: 200,
      lastCheckedAt: new Date(),
    },
    {
      owner: user._id,
      name: 'Frigga-Lite API',
      url: `${apiBaseUrl}/health`,
      currentStatus: 'UP',
      lastLatencyMs: 18,
      lastStatusCode: 200,
      lastCheckedAt: new Date(),
    },
  ]);

  const now = new Date();
  const currentHour = truncateToHour(now);
  const todayUtcStart = new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`);
  const threeDaysAgoStr = new Date(todayUtcStart.getTime() - 3 * 24 * 3600 * 1000)
    .toISOString()
    .slice(0, 10);

  const rand = createSeededRandom(42);
  const costDocs = [];

  for (let dayOffset = 6; dayOffset >= 0; dayOffset -= 1) {
    const dayStart = new Date(todayUtcStart.getTime() - dayOffset * 24 * 3600 * 1000);
    const dayStr = dayStart.toISOString().slice(0, 10);

    for (let hour = 0; hour < 24; hour += 1) {
      const bucket = new Date(dayStart.getTime() + hour * 3600 * 1000);
      if (bucket > currentHour) continue;

      for (const serviceName of CLOUD_SERVICES) {
        const factor = 0.85 + 0.3 * rand();
        let amountCents = Math.round(BASE_HOURLY_CENTS[serviceName] * factor);

        if (dayStr === threeDaysAgoStr && serviceName === 'RDS' && hour >= 14 && hour <= 17) {
          amountCents *= 8;
        }

        costDocs.push({
          ownerId: user._id,
          serviceName,
          bucket,
          amountCents,
        });
      }
    }
  }

  await CostLog.insertMany(costDocs);

  const h = (hoursAgo) => new Date(now.getTime() - hoursAgo * 3600 * 1000);

  await Incident.insertMany([
    {
      ownerId: user._id,
      serviceId: services[2]._id,
      type: 'SERVICE_DOWN',
      severity: 'HIGH',
      status: 'RESOLVED',
      active: false,
      dedupKey: `SERVICE_DOWN:${services[2]._id}`,
      title: 'GitHub API is down',
      details: { failures: 2, latencyMs: null, threshold: 800 },
      openedAt: h(72),
      acknowledgedAt: new Date(h(72).getTime() + 5 * 60000),
      resolvedAt: new Date(h(72).getTime() + 18 * 60000),
      resolvedBy: 'USER',
      timeline: [
        { at: h(72), event: 'OPENED', note: 'GitHub API is down' },
        {
          at: new Date(h(72).getTime() + 5 * 60000),
          event: 'ACKNOWLEDGED',
          note: 'Investigating upstream 502',
        },
        {
          at: new Date(h(72).getTime() + 18 * 60000),
          event: 'RESOLVED',
          note: 'Resolved by user',
        },
      ],
    },
    {
      ownerId: user._id,
      serviceId: null,
      type: 'COST_BUDGET',
      severity: 'HIGH',
      status: 'RESOLVED',
      active: false,
      dedupKey: `COST_BUDGET:${threeDaysAgoStr}`,
      title: `Daily budget exceeded on ${threeDaysAgoStr}`,
      details: { date: threeDaysAgoStr, budgetCents: 12000 },
      openedAt: h(60),
      acknowledgedAt: new Date(h(60).getTime() + 10 * 60000),
      resolvedAt: new Date(h(60).getTime() + 40 * 60000),
      resolvedBy: 'AUTO',
      timeline: [
        { at: h(60), event: 'OPENED', note: `Daily budget exceeded on ${threeDaysAgoStr}` },
        {
          at: new Date(h(60).getTime() + 10 * 60000),
          event: 'ACKNOWLEDGED',
          note: 'RDS read-replica spike identified',
        },
        {
          at: new Date(h(60).getTime() + 40 * 60000),
          event: 'AUTO_RESOLVED',
          note: 'New UTC day started',
        },
      ],
    },
    {
      ownerId: user._id,
      serviceId: services[1]._id,
      type: 'HIGH_LATENCY',
      severity: 'MEDIUM',
      status: 'RESOLVED',
      active: false,
      dedupKey: `HIGH_LATENCY:${services[1]._id}`,
      title: 'Wikipedia Edge high latency',
      details: { failures: 0, latencyMs: 1120, threshold: 800 },
      openedAt: h(24),
      acknowledgedAt: new Date(h(24).getTime() + 4 * 60000),
      resolvedAt: new Date(h(24).getTime() + 12 * 60000),
      resolvedBy: 'AUTO',
      timeline: [
        { at: h(24), event: 'OPENED', note: 'Wikipedia Edge high latency' },
        {
          at: new Date(h(24).getTime() + 4 * 60000),
          event: 'ACKNOWLEDGED',
          note: 'Monitoring edge latency',
        },
        {
          at: new Date(h(24).getTime() + 12 * 60000),
          event: 'AUTO_RESOLVED',
          note: 'Recovered: 2 consecutive fast checks',
        },
      ],
    },
  ]);

  logger.info('Seed completed', {
    email: demoEmail,
    services: services.length,
    costLogs: costDocs.length,
  });

  await disconnect();
}

seed().catch((err) => {
  logger.error('Seed failed', { error: err.message });
  process.exit(1);
});
