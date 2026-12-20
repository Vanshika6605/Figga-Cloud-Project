import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createService,
  deleteService,
  getServiceChecks,
  listServices,
  setSimulateOutage,
  updateService,
} from '../services/serviceService.js';

/**
 * Handles GET /api/services.
 */
export const list = asyncHandler(async (req, res) => {
  const services = await listServices(req.user._id);
  res.status(200).json({ services });
});

/**
 * Handles POST /api/services.
 */
export const create = asyncHandler(async (req, res) => {
  const service = await createService(req.user._id, req.body);
  res.status(201).json({ service });
});

/**
 * Handles PATCH /api/services/:id.
 */
export const update = asyncHandler(async (req, res) => {
  const service = await updateService(req.user._id, req.params.id, req.body);
  res.status(200).json({ service });
});

/**
 * Handles DELETE /api/services/:id.
 */
export const remove = asyncHandler(async (req, res) => {
  await deleteService(req.user._id, req.params.id);
  res.status(204).send();
});

/**
 * Handles POST /api/services/:id/simulate-outage.
 */
export const simulateOutage = asyncHandler(async (req, res) => {
  const service = await setSimulateOutage(req.user._id, req.params.id, req.body.enabled);
  res.status(200).json({ service });
});

/**
 * Handles GET /api/services/:id/checks.
 */
export const checks = asyncHandler(async (req, res) => {
  const results = await getServiceChecks(req.user._id, req.params.id, req.query.limit);
  res.status(200).json({ checks: results });
});
