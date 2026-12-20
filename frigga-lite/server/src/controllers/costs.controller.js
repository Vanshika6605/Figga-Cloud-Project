import { CostLog } from '../models/CostLog.js';
import { Service } from '../models/Service.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { recordSimulatedCostForService } from '../services/costSimulator.service.js';

export const listCosts = asyncHandler(async (req, res) => {
  const filter = { ownerId: req.user._id };
  if (req.query.serviceId) {
    filter.serviceId = req.query.serviceId;
  }

  const logs = await CostLog.find(filter)
    .populate('serviceId', 'name environment monthlyBudgetUsd')
    .sort({ recordedAt: -1 })
    .limit(100)
    .lean();

  const totalSpendUsd = Number(logs.reduce((sum, l) => sum + l.totalUsd, 0).toFixed(2));
  const anomalyCount = logs.filter((l) => l.isAnomaly).length;

  res.json({
    success: true,
    data: {
      logs,
      summary: {
        totalSpendUsd,
        anomalyCount,
        sampleCount: logs.length,
      },
    },
  });
});

export const simulateCost = asyncHandler(async (req, res) => {
  const service = await Service.findOne({ _id: req.body.serviceId, ownerId: req.user._id });
  if (!service) {
    throw new AppError('Service not found', 404, 'SERVICE_NOT_FOUND');
  }

  const log = await recordSimulatedCostForService(service, { spike: Boolean(req.body.spike) });
  res.status(201).json({ success: true, data: log });
});
