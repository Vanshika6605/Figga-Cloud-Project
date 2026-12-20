import { Incident } from '../models/Incident.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { transitionIncidentStatus } from '../services/incidentEngine.service.js';

export const listIncidents = asyncHandler(async (req, res) => {
  const filter = { ownerId: req.user._id };
  if (req.query.status) {
    filter.status = req.query.status;
  }
  if (req.query.severity) {
    filter.severity = req.query.severity;
  }

  const incidents = await Incident.find(filter)
    .populate('serviceId', 'name url environment region')
    .sort({ openedAt: -1 })
    .limit(100)
    .lean();

  res.json({ success: true, data: incidents });
});

export const getIncident = asyncHandler(async (req, res) => {
  const incident = await Incident.findOne({ _id: req.params.id, ownerId: req.user._id })
    .populate('serviceId', 'name url environment region')
    .lean();

  if (!incident) {
    throw new AppError('Incident not found', 404, 'INCIDENT_NOT_FOUND');
  }
  res.json({ success: true, data: incident });
});

export const updateIncidentStatus = asyncHandler(async (req, res) => {
  const incident = await transitionIncidentStatus(req.params.id, req.user._id, req.body.status);
  res.json({ success: true, data: incident });
});
