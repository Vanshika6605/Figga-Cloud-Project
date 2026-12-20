import { CostLog } from '../models/CostLog.js';
import { CheckResult } from '../models/CheckResult.js';
import { Incident } from '../models/Incident.js';
import { detectAnomaly } from '../domain/anomaly.js';

export async function checkRecentCostSpike(serviceId, windowMinutes = 60) {
  const since = new Date(Date.now() - windowMinutes * 60 * 1000);
  const recentSpike = await CostLog.findOne({
    serviceId,
    isAnomaly: true,
    recordedAt: { $gte: since },
  })
    .sort({ recordedAt: -1 })
    .lean();

  return {
    hasSpike: Boolean(recentSpike),
    spikeLog: recentSpike,
  };
}

export async function analyzeServiceCorrelation(serviceId, ownerId) {
  const [checks, costs, openIncidents] = await Promise.all([
    CheckResult.find({ serviceId }).sort({ checkedAt: -1 }).limit(24).lean(),
    CostLog.find({ serviceId, ownerId }).sort({ recordedAt: -1 }).limit(24).lean(),
    Incident.find({ serviceId, ownerId, status: { $ne: 'resolved' } }).lean(),
  ]);

  const latencies = checks.map((c) => c.latencyMs);
  const latestLatency = latencies[0] ?? 0;
  const latencyAnomaly = detectAnomaly(latestLatency, latencies.slice(1));

  const costAnomalies = costs.filter((c) => c.isAnomaly);
  const downCount = checks.filter((c) => c.state === 'down').length;

  let correlationSignal = 'normal';
  if (costAnomalies.length > 0 && (downCount > 0 || latencyAnomaly.isAnomaly)) {
    correlationSignal = 'cost_and_health_correlated';
  } else if (costAnomalies.length > 0) {
    correlationSignal = 'cost_spike_only';
  } else if (downCount > 0 || latencyAnomaly.isAnomaly) {
    correlationSignal = 'health_degradation_only';
  }

  return {
    serviceId,
    correlationSignal,
    openIncidentCount: openIncidents.length,
    costAnomalyCount: costAnomalies.length,
    latencyAnomaly,
    recentDownChecks: downCount,
  };
}
