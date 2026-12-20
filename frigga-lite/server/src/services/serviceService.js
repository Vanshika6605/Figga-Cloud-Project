import { env } from '../config/env.js';
import { isSafeUrl } from '../domain/urlGuard.js';
import { CheckResult } from '../models/CheckResult.js';
import { INCIDENT_RESOLVED_BY, INCIDENT_STATUSES } from '../models/enums.js';
import { Incident } from '../models/Incident.js';
import { Service } from '../models/Service.js';
import { AppError } from '../utils/AppError.js';

const MAX_SERVICES_PER_USER = 10;

/**
 * Ensures a URL passes the SSRF guard for the current environment.
 * @param {string} url - Candidate service URL.
 */
function assertSafeUrl(url) {
  if (!isSafeUrl(url, env.NODE_ENV)) {
    throw new AppError(400, 'UNSAFE_URL', 'URL points to a disallowed or private host');
  }
}

/**
 * Lists all services owned by the user, newest first.
 * @param {string} userId - Authenticated user ID.
 * @returns {Promise<Array>}
 */
export async function listServices(userId) {
  return Service.find({ owner: userId }).sort({ createdAt: -1 });
}

/**
 * Creates a new monitored service for the user (max 10 per user).
 * @param {string} userId - Authenticated user ID.
 * @param {Record<string, unknown>} data - Validated service payload.
 * @returns {Promise<import('mongoose').Document>}
 */
export async function createService(userId, data) {
  assertSafeUrl(data.url);

  const count = await Service.countDocuments({ owner: userId });
  if (count >= MAX_SERVICES_PER_USER) {
    throw new AppError(400, 'SERVICE_LIMIT', `Maximum of ${MAX_SERVICES_PER_USER} services allowed`);
  }

  try {
    return await Service.create({ ...data, owner: userId });
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(409, 'SERVICE_EXISTS', 'A service with that name already exists');
    }
    throw err;
  }
}

/**
 * Partially updates a user-owned service.
 * @param {string} userId - Authenticated user ID.
 * @param {string} serviceId - Service document ID.
 * @param {Record<string, unknown>} updates - Validated partial update payload.
 * @returns {Promise<import('mongoose').Document>}
 */
export async function updateService(userId, serviceId, updates) {
  if (updates.url !== undefined) {
    assertSafeUrl(updates.url);
  }

  let service;
  try {
    service = await Service.findOneAndUpdate(
      { _id: serviceId, owner: userId },
      { $set: updates },
      { new: true, runValidators: true }
    );
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(409, 'SERVICE_EXISTS', 'A service with that name already exists');
    }
    throw err;
  }

  if (!service) {
    throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service not found');
  }

  return service;
}

/**
 * Deletes a user-owned service, its check results, and resolves any active incidents.
 * @param {string} userId - Authenticated user ID.
 * @param {string} serviceId - Service document ID.
 * @returns {Promise<void>}
 */
export async function deleteService(userId, serviceId) {
  const service = await Service.findOneAndDelete({ _id: serviceId, owner: userId });
  if (!service) {
    throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service not found');
  }

  const now = new Date();
  await Promise.all([
    CheckResult.deleteMany({ serviceId: service._id }),
    Incident.updateMany(
      { ownerId: userId, serviceId: service._id, active: true },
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
            note: 'Service deleted',
          },
        },
      }
    ),
  ]);
}

/**
 * Toggles simulateOutage on a user-owned service.
 * @param {string} userId - Authenticated user ID.
 * @param {string} serviceId - Service document ID.
 * @param {boolean} enabled - Whether simulated outage is enabled.
 * @returns {Promise<import('mongoose').Document>}
 */
export async function setSimulateOutage(userId, serviceId, enabled) {
  const service = await Service.findOneAndUpdate(
    { _id: serviceId, owner: userId },
    { $set: { simulateOutage: enabled } },
    { new: true }
  );

  if (!service) {
    throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service not found');
  }

  return service;
}

/**
 * Returns the latest CheckResults for a user-owned service, newest first.
 * @param {string} userId - Authenticated user ID.
 * @param {string} serviceId - Service document ID.
 * @param {number} [limit=60] - Maximum results to return (1..200).
 * @returns {Promise<Array>}
 */
export async function getServiceChecks(userId, serviceId, limit = 60) {
  const exists = await Service.exists({ _id: serviceId, owner: userId });
  if (!exists) {
    throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service not found');
  }

  return CheckResult.find({ serviceId }).sort({ ts: -1 }).limit(limit);
}
