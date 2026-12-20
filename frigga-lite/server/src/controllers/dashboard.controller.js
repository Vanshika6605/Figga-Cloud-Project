import { Service } from '../models/Service.js';
import { CheckResult } from '../models/CheckResult.js';
import { Incident } from '../models/Incident.js';
import { CostLog } from '../models/CostLog.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { summarizeChecks } from '../domain/evaluateCheck.js';

export const getDashboardOverview = asyncHandler(async (req, res) => {
  const ownerId = req.user._id;
  const services = await Service.find({ ownerId }).lean();
  const serviceIds = services.map((s) => s._id);

  const [recentChecks, openIncidents, recentCosts] = await Promise.all([
    CheckResult.find({ serviceId: { $in: serviceIds } })
      .sort({ checkedAt: -1 })
      .limit(120)
      .lean(),
    Incident.find({ ownerId, status: { $in: ['open', 'acknowledged'] } })
      .populate('serviceId', 'name environment')
      .sort({ openedAt: -1 })
      .limit(20)
      .lean(),
    CostLog.find({ ownerId }).sort({ recordedAt: -1 }).limit(60).lean(),
  ]);

  const checkSummary = summarizeChecks(recentChecks);
  const totalSpendUsd = Number(recentCosts.reduce((sum, c) => sum + c.totalUsd, 0).toFixed(2));
  const costAnomalies = recentCosts.filter((c) => c.isAnomaly).length;

  const serviceMap = new Map(services.map((s) => [String(s._id), s.name]));

  const latencySeries = [...recentChecks]
    .reverse()
    .slice(-30)
    .map((c) => ({
      time: new Date(c.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      latencyMs: c.latencyMs,
      service: serviceMap.get(String(c.serviceId)) || 'Service',
      state: c.state,
    }));

  const costSeries = [...recentCosts]
    .reverse()
    .slice(-24)
    .map((c) => ({
      time: new Date(c.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      totalUsd: c.totalUsd,
      computeUsd: c.computeUsd,
      networkUsd: c.networkUsd,
      isAnomaly: c.isAnomaly,
    }));

  res.json({
    success: true,
    data: {
      kpis: {
        totalServices: services.length,
        healthyServices: services.filter((s) => s.status === 'healthy').length,
        degradedServices: services.filter((s) => s.status === 'degraded').length,
        downServices: services.filter((s) => s.status === 'down').length,
        openIncidents: openIncidents.length,
        uptimePct: checkSummary.uptimePct,
        avgLatencyMs: checkSummary.avgLatencyMs,
        totalSpendUsd,
        costAnomalies,
      },
      services,
      incidents: openIncidents,
      latencySeries,
      costSeries,
    },
  });
});
