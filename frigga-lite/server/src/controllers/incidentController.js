import { asyncHandler } from '../utils/asyncHandler.js';
import { generateSummary } from '../services/aiSummary.js';
import { getRelatedSignals } from '../services/correlation.js';
import {
  acknowledgeIncident,
  getIncidentById,
  listIncidents,
  resolveIncident,
} from '../services/incidentEngine.js';

/**
 * Handles GET /api/incidents.
 */
export const list = asyncHandler(async (req, res) => {
  const result = await listIncidents(req.user._id, req.query);
  res.status(200).json(result);
});

/**
 * Handles GET /api/incidents/:id.
 */
export const getOne = asyncHandler(async (req, res) => {
  const incident = await getIncidentById(req.params.id, req.user._id);
  const signals = await getRelatedSignals(incident);
  res.status(200).json({ incident, signals });
});

/**
 * Handles PATCH /api/incidents/:id/acknowledge.
 */
export const acknowledge = asyncHandler(async (req, res) => {
  const incident = await acknowledgeIncident(req.params.id, req.user._id);
  res.status(200).json({ incident });
});

/**
 * Handles PATCH /api/incidents/:id/resolve.
 */
export const resolve = asyncHandler(async (req, res) => {
  const incident = await resolveIncident(req.params.id, req.user._id);
  res.status(200).json({ incident });
});

/**
 * Handles POST /api/incidents/:id/summary.
 */
export const summary = asyncHandler(async (req, res) => {
  const aiSummary = await generateSummary(req.params.id, req.user._id);
  res.status(200).json({ aiSummary });
});
