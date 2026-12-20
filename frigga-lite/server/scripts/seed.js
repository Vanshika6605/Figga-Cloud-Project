import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Service } from '../src/models/Service.js';
import { CheckResult } from '../src/models/CheckResult.js';
import { Incident } from '../src/models/Incident.js';
import { CostLog } from '../src/models/CostLog.js';
import { logger } from '../src/utils/logger.js';

async function seed() {
  await connectDB();

  const demoEmail = 'demo@frigga.dev';
  let user = await User.findOne({ email: demoEmail });
  if (!user) {
    const passwordHash = await bcrypt.hash('password123', 10);
    user = await User.create({
      name: 'Demo SRE',
      email: demoEmail,
      passwordHash,
      role: 'admin',
    });
  }

  await Promise.all([
    Service.deleteMany({ ownerId: user._id }),
    Incident.deleteMany({ ownerId: user._id }),
    CostLog.deleteMany({ ownerId: user._id }),
  ]);

  const services = await Service.insertMany([
    {
      ownerId: user._id,
      name: 'Core Auth API',
      url: 'https://httpbin.org/status/200',
      environment: 'prod',
      region: 'us-east-1',
      status: 'healthy',
      lastLatencyMs: 142,
      lastCheckedAt: new Date(),
      monthlyBudgetUsd: 320,
    },
    {
      ownerId: user._id,
      name: 'Billing Webhook Gateway',
      url: 'https://httpbin.org/delay/1',
      environment: 'prod',
      region: 'eu-west-1',
      status: 'degraded',
      latencyThresholdMs: 700,
      lastLatencyMs: 965,
      lastCheckedAt: new Date(),
      monthlyBudgetUsd: 240,
    },
    {
      ownerId: user._id,
      name: 'Inference Worker Pool',
      url: 'https://httpbin.org/status/503',
      environment: 'staging',
      region: 'us-west-2',
      status: 'down',
      lastLatencyMs: 410,
      lastCheckedAt: new Date(),
      monthlyBudgetUsd: 480,
    },
  ]);

  const now = Date.now();
  const checkDocs = [];
  const costDocs = [];

  for (const svc of services) {
    for (let i = 12; i >= 1; i -= 1) {
      const ts = new Date(now - i * 5 * 60 * 1000);
      const isDown = svc.status === 'down' && i <= 3;
      const isDegraded = svc.status === 'degraded' && i <= 4;
      const latencyMs = isDown ? 420 : isDegraded ? 920 + i * 15 : 110 + (i % 5) * 18;

      checkDocs.push({
        serviceId: svc._id,
        ok: !isDown,
        state: isDown ? 'down' : isDegraded ? 'degraded' : 'healthy',
        statusCode: isDown ? 503 : 200,
        latencyMs,
        reason: isDown ? 'Unexpected status 503 (expected 200)' : isDegraded ? 'High latency' : 'OK',
        checkedAt: ts,
      });

      const isSpike = svc.status === 'down' && i === 2;
      const base = svc.monthlyBudgetUsd / 720;
      const computeUsd = Number((base * 0.65 * (isSpike ? 2.9 : 1)).toFixed(4));
      const networkUsd = Number((base * 0.25 * (isSpike ? 2.7 : 1)).toFixed(4));
      const storageUsd = Number((base * 0.1).toFixed(4));

      costDocs.push({
        serviceId: svc._id,
        ownerId: user._id,
        computeUsd,
        networkUsd,
        storageUsd,
        totalUsd: Number((computeUsd + networkUsd + storageUsd).toFixed(4)),
        isAnomaly: isSpike,
        zScore: isSpike ? 3.12 : 0.2,
        recordedAt: ts,
      });
    }
  }

  await CheckResult.insertMany(checkDocs);
  await CostLog.insertMany(costDocs);

  await Incident.create({
    serviceId: services[2]._id,
    ownerId: user._id,
    title: 'Inference Worker Pool is unreachable (Unexpected status 503)',
    description: 'Automated health check detected 3 consecutive failures for Inference Worker Pool.',
    status: 'open',
    severity: 'high',
    rootCauseHint: 'Concurrent compute/network cost spike suggests retry storm or autoscaling loop.',
    aiSummary:
      'Service "Inference Worker Pool" (staging, us-west-2) entered an incident state after 3 consecutive HTTP 503 responses. Cost correlation detected an anomalous spend spike (z=3.12) in the same window.',
    correlatedCostSpike: true,
    openedAt: new Date(now - 10 * 60 * 1000),
  });

  logger.info('Seed completed successfully', { email: demoEmail, services: services.length });
  await disconnectDB();
}

seed().catch((err) => {
  logger.error('Seed failed', { error: err.message });
  process.exit(1);
});
