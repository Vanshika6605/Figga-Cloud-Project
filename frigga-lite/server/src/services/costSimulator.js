import { detectCostAnomaly } from '../domain/anomaly.js';
import { isOverBudget } from '../domain/budget.js';
import { CostLog } from '../models/CostLog.js';
import { CLOUD_SERVICES, INCIDENT_RESOLVED_BY, INCIDENT_STATUSES } from '../models/enums.js';
import { Incident } from '../models/Incident.js';
import { Service } from '../models/Service.js';
import { User } from '../models/User.js';
import { logger } from '../utils/logger.js';
import { openIncident, resolveByDedupKey } from './incidentEngine.js';

/**
 * Base hourly cost in integer cents per simulated cloud service.
 */
export const BASE_HOURLY_CENTS = Object.freeze({
  EC2: 190,
  RDS: 125,
  S3: 35,
  Lambda: 25,
  CloudFront: 15,
});

/**
 * Returns a new Date truncated to the start of its UTC hour.
 * @param {Date|string|number} date - Input date.
 * @returns {Date}
 */
export function truncateToHour(date) {
  const d = new Date(date);
  d.setUTCMinutes(0, 0, 0);
  return d;
}

/**
 * Formats a Date as YYYY-MM-DD in UTC.
 * @param {Date} date
 * @returns {string}
 */
function utcDateKey(date) {
  return date.toISOString().slice(0, 10);
}

/**
 * Evaluates daily budget and per-service anomaly alerts for a user.
 * @param {{ ownerId: unknown, now?: Date }} params
 * @returns {Promise<{ todayTotalCents: number, budgetCents: number, overBudget: boolean, anomalies: string[] }>}
 */
export async function evaluateCostAlerts({ ownerId, now = new Date() }) {
  const user = await User.findById(ownerId);
  if (!user) {
    return { todayTotalCents: 0, budgetCents: 0, overBudget: false, anomalies: [] };
  }

  const todayStr = utcDateKey(now);
  const dayStart = new Date(`${todayStr}T00:00:00.000Z`);
  const dayEnd = new Date(dayStart.getTime() + 24 * 3600 * 1000);

  const todayLogs = await CostLog.find({
    ownerId,
    bucket: { $gte: dayStart, $lt: dayEnd },
  }).lean();

  const todayTotalCents = todayLogs.reduce((sum, l) => sum + l.amountCents, 0);
  const overBudget = isOverBudget(todayTotalCents, user.dailyBudgetCents);
  const todayDedupKey = `COST_BUDGET:${todayStr}`;

  if (overBudget) {
    await openIncident({
      ownerId,
      serviceId: null,
      type: 'COST_BUDGET',
      severity: 'HIGH',
      dedupKey: todayDedupKey,
      title: `Daily budget exceeded (${todayTotalCents}c > ${user.dailyBudgetCents}c)`,
      details: {
        date: todayStr,
        totalCents: todayTotalCents,
        budgetCents: user.dailyBudgetCents,
      },
      now,
    });
  }

  await Incident.updateMany(
    {
      ownerId,
      type: 'COST_BUDGET',
      active: true,
      dedupKey: { $ne: todayDedupKey },
    },
    {
      $set: {
        status: INCIDENT_STATUSES[2],
        active: false,
        resolvedAt: now,
        resolvedBy: INCIDENT_RESOLVED_BY[1],
      },
      $push: {
        timeline: {
          at: now,
          event: 'AUTO_RESOLVED',
          note: 'New UTC day started',
        },
      },
    }
  );

  const currentBucket = truncateToHour(now);
  const historyStart = new Date(currentBucket.getTime() - 48 * 3600 * 1000);
  const anomalies = [];

  for (const serviceName of CLOUD_SERVICES) {
    const logs = await CostLog.find({
      ownerId,
      serviceName,
      bucket: { $gte: historyStart, $lte: currentBucket },
    })
      .sort({ bucket: 1 })
      .lean();

    const currentLog = logs.find((l) => l.bucket.getTime() === currentBucket.getTime());
    const current = currentLog ? currentLog.amountCents : 0;
    const history = logs
      .filter((l) => l.bucket.getTime() < currentBucket.getTime())
      .map((l) => l.amountCents);

    const result = detectCostAnomaly(history, current);
    const dedupKey = `COST_ANOMALY:${serviceName}`;

    if (result.isAnomaly) {
      anomalies.push(serviceName);
      await openIncident({
        ownerId,
        serviceId: null,
        type: 'COST_ANOMALY',
        severity: 'MEDIUM',
        dedupKey,
        title: `${serviceName} cost anomaly (${result.ratio.toFixed(1)}x mean)`,
        details: {
          serviceName,
          currentCents: current,
          mean: Math.round(result.mean),
          threshold: Math.round(result.threshold),
          ratio: Number(result.ratio.toFixed(2)),
        },
        now,
      });
    } else {
      await resolveByDedupKey({
        ownerId,
        dedupKey,
        note: 'Hourly cost returned within normal range',
        now,
      });
    }
  }

  return {
    todayTotalCents,
    budgetCents: user.dailyBudgetCents,
    overBudget,
    anomalies,
  };
}

/**
 * Increments current-hour CostLog buckets for all users owning at least one service,
 * then evaluates budget and anomaly alerts.
 * @param {{ now?: Date, random?: () => number }} [options]
 * @returns {Promise<{ usersProcessed: number }>}
 */
export async function runCostTick({ now = new Date(), random = Math.random } = {}) {
  const ownerIds = await Service.distinct('owner');
  const bucket = truncateToHour(now);

  for (const ownerId of ownerIds) {
    try {
      for (const serviceName of CLOUD_SERVICES) {
        const delta = Math.round((BASE_HOURLY_CENTS[serviceName] / 12) * (0.8 + 0.4 * random()));
        await CostLog.updateOne(
          { ownerId, serviceName, bucket },
          { $inc: { amountCents: delta } },
          { upsert: true }
        );
      }
      await evaluateCostAlerts({ ownerId, now });
    } catch (err) {
      logger.error('Failed cost tick for user', {
        ownerId: String(ownerId),
        error: err.message,
      });
    }
  }

  logger.info('Cost tick completed', { usersProcessed: ownerIds.length });
  return { usersProcessed: ownerIds.length };
}

/**
 * Injects a simulated cost spike into the current UTC hour and evaluates alerts immediately.
 * @param {unknown} ownerId - Authenticated user ID.
 * @param {string} serviceName - Cloud service name.
 * @param {number} multiplier - Spike multiplier (2..20).
 * @param {Date} [now] - Timestamp.
 * @returns {Promise<{ todayTotalCents: number, budgetCents: number, overBudget: boolean, anomalies: string[] }>}
 */
export async function simulateCostSpike(ownerId, serviceName, multiplier, now = new Date()) {
  const bucket = truncateToHour(now);
  const delta = (multiplier - 1) * BASE_HOURLY_CENTS[serviceName];

  await CostLog.updateOne(
    { ownerId, serviceName, bucket },
    { $inc: { amountCents: delta } },
    { upsert: true }
  );

  return evaluateCostAlerts({ ownerId, now });
}

/**
 * Aggregates daily cloud spend over the last N UTC days for the authenticated user.
 * @param {unknown} ownerId - Authenticated user ID.
 * @param {number} [days=7] - Number of UTC days (1..30).
 * @param {Date} [now] - Reference timestamp.
 * @returns {Promise<{ budgetCents: number, todayTotalCents: number, days: Array }>}
 */
export async function getCostSummary(ownerId, days = 7, now = new Date()) {
  const user = await User.findById(ownerId).lean();
  const budgetCents = user?.dailyBudgetCents ?? 12000;

  const todayStr = utcDateKey(now);
  const todayStart = new Date(`${todayStr}T00:00:00.000Z`);
  const rangeStart = new Date(todayStart.getTime() - (days - 1) * 24 * 3600 * 1000);
  const rangeEnd = new Date(todayStart.getTime() + 24 * 3600 * 1000);

  const rows = await CostLog.aggregate([
    {
      $match: {
        ownerId,
        bucket: { $gte: rangeStart, $lt: rangeEnd },
      },
    },
    {
      $group: {
        _id: {
          date: { $dateToString: { format: '%Y-%m-%d', date: '$bucket', timezone: 'UTC' } },
          serviceName: '$serviceName',
        },
        cents: { $sum: '$amountCents' },
      },
    },
    {
      $group: {
        _id: '$_id.date',
        totalCents: { $sum: '$cents' },
        services: { $push: { k: '$_id.serviceName', v: '$cents' } },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  const byDate = new Map(
    rows.map((r) => [
      r._id,
      {
        totalCents: r.totalCents,
        byService: Object.fromEntries(r.services.map((s) => [s.k, s.v])),
      },
    ])
  );

  const dayEntries = [];
  for (let i = 0; i < days; i += 1) {
    const d = new Date(rangeStart.getTime() + i * 24 * 3600 * 1000);
    const dateKey = utcDateKey(d);
    const entry = byDate.get(dateKey);
    const totalCents = entry?.totalCents ?? 0;
    dayEntries.push({
      date: dateKey,
      totalCents,
      overBudget: isOverBudget(totalCents, budgetCents),
      byService: entry?.byService ?? {},
    });
  }

  const todayEntry = dayEntries.find((d) => d.date === todayStr);
  return {
    budgetCents,
    todayTotalCents: todayEntry?.totalCents ?? 0,
    days: dayEntries,
  };
}
