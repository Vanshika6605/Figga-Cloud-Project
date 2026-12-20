import { Service } from '../models/Service.js';
import { CostLog } from '../models/CostLog.js';
import { detectAnomaly } from '../domain/anomaly.js';
import { logger } from '../utils/logger.js';

const ENV_MULTIPLIER = {
  prod: 1.0,
  staging: 0.45,
  dev: 0.2,
};

function roundUsd(value) {
  return Number(value.toFixed(4));
}

export function simulateServiceCostSample(service, { spike = false } = {}) {
  const multiplier = ENV_MULTIPLIER[service.environment] ?? 0.5;
  const baseCompute = (service.monthlyBudgetUsd / 720) * 0.65 * multiplier;
  const baseNetwork = (service.monthlyBudgetUsd / 720) * 0.25 * multiplier;
  const baseStorage = (service.monthlyBudgetUsd / 720) * 0.1 * multiplier;

  const jitter = () => 0.85 + Math.random() * 0.3;
  const spikeFactor = spike ? 2.6 + Math.random() * 0.8 : 1.0;

  const computeUsd = roundUsd(Math.max(0.01, baseCompute * jitter() * spikeFactor));
  const networkUsd = roundUsd(Math.max(0.005, baseNetwork * jitter() * spikeFactor));
  const storageUsd = roundUsd(Math.max(0.002, baseStorage * jitter()));
  const totalUsd = roundUsd(computeUsd + networkUsd + storageUsd);

  return { computeUsd, networkUsd, storageUsd, totalUsd };
}

export async function recordSimulatedCostForService(service, options = {}) {
  const recentLogs = await CostLog.find({ serviceId: service._id })
    .sort({ recordedAt: -1 })
    .limit(12)
    .lean();

  const baseline = recentLogs.map((log) => log.totalUsd);
  const sample = simulateServiceCostSample(service, options);
  const anomaly = detectAnomaly(sample.totalUsd, baseline, { zThreshold: 2.0, minRatio: 1.5 });

  return CostLog.create({
    serviceId: service._id,
    ownerId: service.ownerId,
    ...sample,
    isAnomaly: anomaly.isAnomaly,
    zScore: anomaly.z,
    recordedAt: new Date(),
  });
}

export async function runCostSimulationBatch() {
  const services = await Service.find({ isActive: true });
  const created = [];

  for (const service of services) {
    try {
      const injectSpike = Math.random() < 0.08;
      const log = await recordSimulatedCostForService(service, { spike: injectSpike });
      created.push(log);
    } catch (err) {
      logger.error('Failed simulating cost for service', {
        serviceId: String(service._id),
        error: err.message,
      });
    }
  }

  return created;
}
