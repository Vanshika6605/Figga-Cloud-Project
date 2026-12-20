import { buildSignals } from '../domain/correlate.js';
import { CheckResult } from '../models/CheckResult.js';
import { CostLog } from '../models/CostLog.js';
import { Incident } from '../models/Incident.js';
import { Service } from '../models/Service.js';
import { truncateToHour } from './costSimulator.js';

const WINDOW_MS = 15 * 60 * 1000;

/**
 * Loads correlated incidents, cost buckets, and slow checks within +-15 minutes
 * of an incident and returns up to 10 sorted signals.
 * @param {{ _id: unknown, ownerId: unknown, serviceId?: unknown, openedAt: Date }} incident
 * @returns {Promise<Array<{ ts: Date, kind: 'INCIDENT'|'COST'|'LATENCY', text: string, offsetMinutes: number }>>}
 */
export async function getRelatedSignals(incident) {
  const openedMs = new Date(incident.openedAt).getTime();
  const windowStart = new Date(openedMs - WINDOW_MS);
  const windowEnd = new Date(openedMs + WINDOW_MS);
  const windowHourStart = truncateToHour(windowStart);
  const historyStart = new Date(windowHourStart.getTime() - 48 * 3600 * 1000);

  const [otherIncidents, services, costLogs] = await Promise.all([
    Incident.find({
      ownerId: incident.ownerId,
      _id: { $ne: incident._id },
      openedAt: { $gte: windowStart, $lte: windowEnd },
    })
      .select('_id type title openedAt')
      .lean(),
    Service.find({ owner: incident.ownerId }).select('_id name latencyThresholdMs').lean(),
    CostLog.find({
      ownerId: incident.ownerId,
      bucket: { $gte: historyStart, $lte: windowEnd },
    })
      .select('serviceName bucket amountCents')
      .lean(),
  ]);

  const otherServiceIds = services
    .map((s) => s._id)
    .filter((id) => !incident.serviceId || String(id) !== String(incident.serviceId));

  const slowChecks = otherServiceIds.length
    ? await CheckResult.find({
        serviceId: { $in: otherServiceIds },
        ts: { $gte: windowStart, $lte: windowEnd },
        ok: true,
      })
        .select('serviceId ts latencyMs')
        .lean()
    : [];

  const costBuckets = [];
  const costHistoryByService = {};

  for (const log of costLogs) {
    const bucketMs = new Date(log.bucket).getTime();
    if (Math.abs(bucketMs - openedMs) <= WINDOW_MS) {
      costBuckets.push(log);
    } else if (bucketMs < openedMs) {
      if (!costHistoryByService[log.serviceName]) {
        costHistoryByService[log.serviceName] = [];
      }
      costHistoryByService[log.serviceName].push(log.amountCents);
    }
  }

  return buildSignals({
    incident,
    otherIncidents,
    costBuckets,
    costHistoryByService,
    slowChecks,
    services,
  });
}
