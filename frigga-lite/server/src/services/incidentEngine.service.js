import { CheckResult } from '../models/CheckResult.js';
import { Incident } from '../models/Incident.js';
import {
  INCIDENT_STATUS,
  canTransitionIncident,
  deriveSeverity,
  shouldOpenIncident,
  shouldResolveIncident,
} from '../domain/transitions.js';
import { AppError } from '../utils/AppError.js';
import { generateIncidentSummary } from './aiSummary.service.js';
import { checkRecentCostSpike } from './correlation.service.js';

export async function processCheckOutcome(service, latestCheck) {
  const recentChecks = await CheckResult.find({ serviceId: service._id })
    .sort({ checkedAt: -1 })
    .limit(5)
    .lean();

  const recentStates = recentChecks.map((c) => c.state);
  const openIncident = await Incident.findOne({
    serviceId: service._id,
    status: { $in: [INCIDENT_STATUS.OPEN, INCIDENT_STATUS.ACKNOWLEDGED] },
  });

  if (!openIncident && shouldOpenIncident(recentStates, { failureThreshold: 2 })) {
    const consecutiveFailures = recentStates.filter((s) => s === 'down').length;
    const costSpike = await checkRecentCostSpike(service._id);
    const severity = deriveSeverity({
      consecutiveFailures,
      isCostAnomaly: costSpike.hasSpike,
      environment: service.environment,
    });

    const summary = await generateIncidentSummary({
      service,
      latestCheck,
      costSpike,
      consecutiveFailures,
    });

    return Incident.create({
      serviceId: service._id,
      ownerId: service.ownerId,
      title: `${service.name} is unreachable (${latestCheck.reason})`,
      description: `Automated health check detected ${consecutiveFailures} consecutive failures for ${service.url}.`,
      status: INCIDENT_STATUS.OPEN,
      severity,
      rootCauseHint: summary.rootCauseHint,
      aiSummary: summary.aiSummary,
      correlatedCostSpike: costSpike.hasSpike,
      openedAt: new Date(),
    });
  }

  if (openIncident && shouldResolveIncident(recentStates, { recoveryThreshold: 2 })) {
    openIncident.status = INCIDENT_STATUS.RESOLVED;
    openIncident.resolvedAt = new Date();
    await openIncident.save();
    return openIncident;
  }

  return openIncident;
}

export async function transitionIncidentStatus(incidentId, ownerId, nextStatus) {
  const incident = await Incident.findOne({ _id: incidentId, ownerId });
  if (!incident) {
    throw new AppError('Incident not found', 404, 'INCIDENT_NOT_FOUND');
  }

  if (!canTransitionIncident(incident.status, nextStatus)) {
    throw new AppError(
      `Cannot transition incident from ${incident.status} to ${nextStatus}`,
      400,
      'INVALID_TRANSITION'
    );
  }

  incident.status = nextStatus;
  if (nextStatus === INCIDENT_STATUS.ACKNOWLEDGED) {
    incident.acknowledgedAt = new Date();
  } else if (nextStatus === INCIDENT_STATUS.RESOLVED) {
    incident.resolvedAt = new Date();
  } else if (nextStatus === INCIDENT_STATUS.OPEN) {
    incident.resolvedAt = null;
  }

  await incident.save();
  return incident;
}
