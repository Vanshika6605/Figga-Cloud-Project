import { CheckResult } from '../models/CheckResult.js';
import { INCIDENT_STATUSES } from '../models/enums.js';
import { Incident } from '../models/Incident.js';
import { Service } from '../models/Service.js';
import { getCostSummary } from './costSimulator.js';

/**
 * Aggregates KPIs, service 24h uptime, open incidents, 60-min latency series, and 7-day cost series.
 * All queries are scoped to ownerId and use existing indexes.
 * @param {unknown} ownerId - Authenticated user ID.
 * @param {Date} [now] - Reference timestamp.
 * @returns {Promise<Record<string, unknown>>}
 */
export async function getDashboardData(ownerId, now = new Date()) {
  const since24h = new Date(now.getTime() - 24 * 3600 * 1000);
  const since60m = new Date(now.getTime() - 60 * 60 * 1000);
  const since7d = new Date(now.getTime() - 7 * 24 * 3600 * 1000);

  const [services, openIncidents, resolved7d, costSeries] = await Promise.all([
    Service.find({ owner: ownerId }).sort({ createdAt: -1 }).lean(),
    Incident.find({ ownerId, active: true })
      .populate('serviceId', 'name url currentStatus')
      .sort({ openedAt: -1 })
      .limit(10)
      .lean(),
    Incident.find({
      ownerId,
      status: INCIDENT_STATUSES[2],
      openedAt: { $gte: since7d },
      resolvedAt: { $ne: null },
    })
      .select('openedAt resolvedAt')
      .lean(),
    getCostSummary(ownerId, 7, now),
  ]);

  const serviceIds = services.map((s) => s._id);

  const [uptimeAgg, recentChecks] = await Promise.all([
    serviceIds.length
      ? CheckResult.aggregate([
          { $match: { serviceId: { $in: serviceIds }, ts: { $gte: since24h } } },
          {
            $group: {
              _id: '$serviceId',
              total: { $sum: 1 },
              okCount: { $sum: { $cond: ['$ok', 1, 0] } },
            },
          },
        ])
      : [],
    serviceIds.length
      ? CheckResult.find({ serviceId: { $in: serviceIds }, ts: { $gte: since60m } })
          .select('serviceId ts latencyMs ok')
          .sort({ ts: 1 })
          .lean()
      : [],
  ]);

  const uptimeByService = new Map(
    uptimeAgg.map((row) => [
      String(row._id),
      row.total > 0 ? Number(((row.okCount / row.total) * 100).toFixed(2)) : null,
    ])
  );

  const servicesWithUptime = services.map((svc) => ({
    ...svc,
    uptime24hPct: uptimeByService.get(String(svc._id)) ?? null,
  }));

  const latencySeries = {};
  for (const svc of services) {
    latencySeries[String(svc._id)] = [];
  }
  for (const check of recentChecks) {
    const key = String(check.serviceId);
    if (latencySeries[key]) {
      latencySeries[key].push({
        ts: check.ts,
        latencyMs: check.latencyMs,
        ok: check.ok,
      });
    }
  }

  let mttrMinutes = null;
  if (resolved7d.length > 0) {
    const totalMs = resolved7d.reduce(
      (sum, inc) => sum + (new Date(inc.resolvedAt).getTime() - new Date(inc.openedAt).getTime()),
      0
    );
    mttrMinutes = Math.round(totalMs / resolved7d.length / 60000);
  }

  const kpis = {
    totalServices: services.length,
    up: services.filter((s) => s.currentStatus === 'UP').length,
    degraded: services.filter((s) => s.currentStatus === 'DEGRADED').length,
    down: services.filter((s) => s.currentStatus === 'DOWN').length,
    openIncidents: openIncidents.length,
    todaySpendCents: costSeries.todayTotalCents,
    dailyBudgetCents: costSeries.budgetCents,
    mttrMinutes,
  };

  return {
    kpis,
    services: servicesWithUptime,
    openIncidents,
    latencySeries,
    costSeries: costSeries.days,
  };
}
