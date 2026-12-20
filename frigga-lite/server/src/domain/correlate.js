import { detectCostAnomaly } from './anomaly.js';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_SIGNALS = 10;

/**
 * Pure incident correlation engine. Finds related incidents, cost spikes, and slow checks
 * within +-15 minutes of incident.openedAt.
 * @param {{
 *   incident: { _id: unknown, serviceId?: unknown, openedAt: Date|string },
 *   otherIncidents?: Array<Record<string, unknown>>,
 *   costBuckets?: Array<{ serviceName: string, bucket: Date|string, amountCents: number }>,
 *   costHistoryByService?: Record<string, number[]>,
 *   slowChecks?: Array<{ serviceId: unknown, ts: Date|string, latencyMs: number | null }>,
 *   services?: Array<{ _id: unknown, name: string, latencyThresholdMs: number }>
 * }} input
 * @returns {Array<{ ts: Date, kind: 'INCIDENT'|'COST'|'LATENCY', text: string, offsetMinutes: number }>}
 */
export function buildSignals({
  incident,
  otherIncidents = [],
  costBuckets = [],
  costHistoryByService = {},
  slowChecks = [],
  services = [],
}) {
  const openedMs = new Date(incident.openedAt).getTime();
  const signals = [];

  const toOffsetMinutes = (ts) => Math.round((new Date(ts).getTime() - openedMs) / 60000);
  const inWindow = (ts) => Math.abs(new Date(ts).getTime() - openedMs) <= WINDOW_MS;

  for (const other of otherIncidents) {
    if (String(other._id) === String(incident._id)) continue;
    if (!inWindow(other.openedAt)) continue;

    signals.push({
      ts: new Date(other.openedAt),
      kind: 'INCIDENT',
      text: `${other.type}: ${other.title}`,
      offsetMinutes: toOffsetMinutes(other.openedAt),
    });
  }

  for (const entry of costBuckets) {
    if (!inWindow(entry.bucket)) continue;
    const history = costHistoryByService[entry.serviceName] || [];
    const anomaly = detectCostAnomaly(history, entry.amountCents, { sigmas: 2 });
    if (anomaly.isAnomaly) {
      signals.push({
        ts: new Date(entry.bucket),
        kind: 'COST',
        text: `${entry.serviceName} spend ${anomaly.ratio.toFixed(1)}x its hourly mean`,
        offsetMinutes: toOffsetMinutes(entry.bucket),
      });
    }
  }

  const serviceById = new Map(services.map((s) => [String(s._id), s]));

  for (const chk of slowChecks) {
    if (incident.serviceId && String(chk.serviceId) === String(incident.serviceId)) continue;
    if (!inWindow(chk.ts)) continue;
    const svc = serviceById.get(String(chk.serviceId));
    if (!svc || chk.latencyMs == null || chk.latencyMs <= svc.latencyThresholdMs) continue;

    signals.push({
      ts: new Date(chk.ts),
      kind: 'LATENCY',
      text: `${svc.name} latency ${chk.latencyMs} ms, threshold ${svc.latencyThresholdMs}`,
      offsetMinutes: toOffsetMinutes(chk.ts),
    });
  }

  signals.sort((a, b) => a.ts.getTime() - b.ts.getTime());
  return signals.slice(0, MAX_SIGNALS);
}
