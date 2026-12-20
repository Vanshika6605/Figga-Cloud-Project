import { applyTransition } from '../domain/transitions.js';
import { INCIDENT_RESOLVED_BY, INCIDENT_STATUSES } from '../models/enums.js';
import { Incident } from '../models/Incident.js';
import { AppError } from '../utils/AppError.js';

const SEVERITY_RANK = Object.freeze({
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  CRITICAL: 4,
});

/**
 * Opens an incident or deduplicates against an existing active incident via Mongo unique index.
 * Escalates severity if an active duplicate exists and the new severity is higher.
 * @param {{
 *   ownerId: unknown,
 *   serviceId?: unknown,
 *   type: string,
 *   severity: string,
 *   dedupKey: string,
 *   title: string,
 *   details?: Record<string, unknown>,
 *   now?: Date
 * }} params
 * @returns {Promise<{ incident: import('mongoose').Document, created: boolean }>}
 */
export async function openIncident({
  ownerId,
  serviceId = null,
  type,
  severity,
  dedupKey,
  title,
  details = {},
  now = new Date(),
}) {
  try {
    const incident = await Incident.create({
      ownerId,
      serviceId,
      type,
      severity,
      status: INCIDENT_STATUSES[0],
      active: true,
      dedupKey,
      title,
      details,
      openedAt: now,
      timeline: [{ at: now, event: 'OPENED', note: title }],
    });
    return { incident, created: true };
  } catch (err) {
    if (err?.code !== 11000) {
      throw err;
    }

    const existing = await Incident.findOne({ ownerId, dedupKey, active: true });
    if (!existing) {
      throw err;
    }

    if ((SEVERITY_RANK[severity] ?? 0) > (SEVERITY_RANK[existing.severity] ?? 0)) {
      const updated = await Incident.findOneAndUpdate(
        { _id: existing._id, active: true },
        {
          $set: { severity },
          $push: {
            timeline: {
              at: now,
              event: 'ESCALATED',
              note: `Severity raised from ${existing.severity} to ${severity}`,
            },
          },
        },
        { new: true }
      );
      return { incident: updated ?? existing, created: false };
    }

    return { incident: existing, created: false };
  }
}

/**
 * Automatically resolves an active incident matching ownerId and dedupKey using optimistic status check.
 * @param {{ ownerId: unknown, dedupKey: string, note?: string, now?: Date }} params
 * @returns {Promise<import('mongoose').Document | null>}
 */
export async function resolveByDedupKey({ ownerId, dedupKey, note, now = new Date() }) {
  const incident = await Incident.findOne({ ownerId, dedupKey, active: true });
  if (!incident) {
    return null;
  }

  const transition = applyTransition(incident, 'resolve', now, INCIDENT_RESOLVED_BY[1]);
  if (note) {
    transition.timelineEntry.note = note;
  }

  return Incident.findOneAndUpdate(
    { _id: incident._id, status: incident.status },
    {
      $set: {
        status: transition.status,
        active: transition.active,
        resolvedAt: transition.resolvedAt,
        resolvedBy: transition.resolvedBy,
      },
      $push: { timeline: transition.timelineEntry },
    },
    { new: true }
  );
}

/**
 * Applies a user-triggered transition ('acknowledge' or 'resolve') with optimistic concurrency check.
 * @param {string} id - Incident ID.
 * @param {unknown} ownerId - Authenticated user ID.
 * @param {'acknowledge'|'resolve'} action - Transition action.
 * @param {Date} [now] - Timestamp.
 * @returns {Promise<import('mongoose').Document>}
 */
async function transitionOwnedIncident(id, ownerId, action, now = new Date()) {
  const incident = await Incident.findOne({ _id: id, ownerId });
  if (!incident) {
    throw new AppError(404, 'INCIDENT_NOT_FOUND', 'Incident not found');
  }

  const transition = applyTransition(incident, action, now, INCIDENT_RESOLVED_BY[0]);

  const updateFields = {
    status: transition.status,
    active: transition.active,
  };
  if (transition.acknowledgedAt) {
    updateFields.acknowledgedAt = transition.acknowledgedAt;
  }
  if (transition.resolvedAt) {
    updateFields.resolvedAt = transition.resolvedAt;
  }
  if (transition.resolvedBy) {
    updateFields.resolvedBy = transition.resolvedBy;
  }

  const updated = await Incident.findOneAndUpdate(
    { _id: incident._id, ownerId, status: incident.status },
    {
      $set: updateFields,
      $push: { timeline: transition.timelineEntry },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError(409, 'INVALID_TRANSITION', 'Incident status changed concurrently');
  }

  return updated;
}

/**
 * Acknowledges an OPEN incident owned by the user.
 * @param {string} id - Incident ID.
 * @param {unknown} ownerId - Authenticated user ID.
 * @param {Date} [now] - Timestamp.
 * @returns {Promise<import('mongoose').Document>}
 */
export async function acknowledgeIncident(id, ownerId, now = new Date()) {
  return transitionOwnedIncident(id, ownerId, 'acknowledge', now);
}

/**
 * Resolves an OPEN or ACKNOWLEDGED incident owned by the user.
 * @param {string} id - Incident ID.
 * @param {unknown} ownerId - Authenticated user ID.
 * @param {Date} [now] - Timestamp.
 * @returns {Promise<import('mongoose').Document>}
 */
export async function resolveIncident(id, ownerId, now = new Date()) {
  return transitionOwnedIncident(id, ownerId, 'resolve', now);
}

/**
 * Translates evaluateCheck actions into openIncident / resolveByDedupKey calls.
 * @param {{ _id: unknown, owner: unknown }} service - Service document.
 * @param {Array<Record<string, unknown>>} actions - Actions returned by evaluateCheck.
 * @param {Date} [now] - Timestamp.
 * @returns {Promise<{ opened: number, resolved: number }>}
 */
export async function applyActions(service, actions, now = new Date()) {
  let opened = 0;
  let resolved = 0;

  for (const action of actions) {
    if (action.type === 'OPEN_INCIDENT') {
      const { created } = await openIncident({
        ownerId: service.owner,
        serviceId: service._id,
        type: action.incidentType,
        severity: action.severity,
        dedupKey: action.dedupKey,
        title: action.title,
        details: action.evidence ?? {},
        now,
      });
      if (created) opened += 1;
    } else if (action.type === 'RESOLVE_INCIDENT') {
      const updated = await resolveByDedupKey({
        ownerId: service.owner,
        dedupKey: action.dedupKey,
        note: action.note,
        now,
      });
      if (updated) resolved += 1;
    }
  }

  return { opened, resolved };
}

/**
 * Auto-resolves all active incidents for a service (e.g. when deleted or set inactive).
 * @param {unknown} serviceId - Service document ID.
 * @param {unknown} ownerId - Authenticated user ID.
 * @param {Date} [now] - Timestamp.
 * @param {string} [note='Service inactive'] - Timeline note.
 * @returns {Promise<number>} Number of resolved incidents.
 */
export async function resolveActiveForService(
  serviceId,
  ownerId,
  now = new Date(),
  note = 'Service inactive'
) {
  const result = await Incident.updateMany(
    { ownerId, serviceId, active: true },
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
          note,
        },
      },
    }
  );
  return result.modifiedCount ?? 0;
}

/**
 * Lists paginated incidents for the authenticated user, sorted by openedAt descending.
 * @param {unknown} ownerId - Authenticated user ID.
 * @param {{ status?: string, type?: string, page?: number, limit?: number }} query
 * @returns {Promise<{ items: Array, page: number, limit: number, total: number }>}
 */
export async function listIncidents(ownerId, { status, type, page = 1, limit = 20 } = {}) {
  const filter = { ownerId };
  if (status) filter.status = status;
  if (type) filter.type = type;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Incident.find(filter)
      .populate('serviceId', 'name url currentStatus')
      .sort({ openedAt: -1 })
      .skip(skip)
      .limit(limit),
    Incident.countDocuments(filter),
  ]);

  return { items, page, limit, total };
}

/**
 * Fetches a single incident owned by the user.
 * @param {string} id - Incident ID.
 * @param {unknown} ownerId - Authenticated user ID.
 * @returns {Promise<import('mongoose').Document>}
 */
export async function getIncidentById(id, ownerId) {
  const incident = await Incident.findOne({ _id: id, ownerId }).populate(
    'serviceId',
    'name url currentStatus'
  );
  if (!incident) {
    throw new AppError(404, 'INCIDENT_NOT_FOUND', 'Incident not found');
  }
  return incident;
}
