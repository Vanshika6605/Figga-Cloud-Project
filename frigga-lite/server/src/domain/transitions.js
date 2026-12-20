import { AppError } from '../utils/AppError.js';

/**
 * Pure incident state-transition logic. Does not mutate the input incident.
 * @param {{ status: string }} incident - Current incident object.
 * @param {'acknowledge'|'resolve'} action - Requested transition action.
 * @param {Date} now - Timestamp passed in by caller.
 * @param {'USER'|'AUTO'} [resolvedBy='USER'] - Actor resolving the incident.
 * @returns {{
 *   status: 'ACKNOWLEDGED'|'RESOLVED',
 *   active: boolean,
 *   acknowledgedAt?: Date,
 *   resolvedAt?: Date,
 *   resolvedBy?: 'USER'|'AUTO',
 *   timelineEntry: { at: Date, event: string, note: string }
 * }}
 */
export function applyTransition(incident, action, now, resolvedBy = 'USER') {
  const { status } = incident;

  if (action === 'acknowledge') {
    if (status !== 'OPEN') {
      throw new AppError(409, 'INVALID_TRANSITION', `Cannot acknowledge incident in status ${status}`);
    }
    return {
      status: 'ACKNOWLEDGED',
      active: true,
      acknowledgedAt: now,
      timelineEntry: {
        at: now,
        event: 'ACKNOWLEDGED',
        note: 'Incident acknowledged',
      },
    };
  }

  if (action === 'resolve') {
    if (status !== 'OPEN' && status !== 'ACKNOWLEDGED') {
      throw new AppError(409, 'INVALID_TRANSITION', `Cannot resolve incident in status ${status}`);
    }
    return {
      status: 'RESOLVED',
      active: false,
      resolvedAt: now,
      resolvedBy,
      timelineEntry: {
        at: now,
        event: resolvedBy === 'AUTO' ? 'AUTO_RESOLVED' : 'RESOLVED',
        note: resolvedBy === 'AUTO' ? 'Automatically resolved' : 'Resolved by user',
      },
    };
  }

  throw new AppError(409, 'INVALID_TRANSITION', `Unknown transition action: ${action}`);
}
