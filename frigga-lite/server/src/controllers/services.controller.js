import { Service } from '../models/Service.js';
import { CheckResult } from '../models/CheckResult.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { runCheckForService } from '../services/checker.service.js';
import { analyzeServiceCorrelation } from '../services/correlation.service.js';
import { summarizeChecks } from '../domain/evaluateCheck.js';

export const listServices = asyncHandler(async (req, res) => {
  const services = await Service.find({ ownerId: req.user._id }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: services });
});

export const createService = asyncHandler(async (req, res) => {
  const service = await Service.create({
    ...req.body,
    ownerId: req.user._id,
  });
  res.status(201).json({ success: true, data: service });
});

export const getService = asyncHandler(async (req, res) => {
  const service = await Service.findOne({ _id: req.params.id, ownerId: req.user._id }).lean();
  if (!service) {
    throw new AppError('Service not found', 404, 'SERVICE_NOT_FOUND');
  }

  const [checks, correlation] = await Promise.all([
    CheckResult.find({ serviceId: service._id }).sort({ checkedAt: -1 }).limit(30).lean(),
    analyzeServiceCorrelation(service._id, req.user._id),
  ]);

  res.json({
    success: true,
    data: {
      service,
      summary: summarizeChecks(checks),
      checks,
      correlation,
    },
  });
});

export const updateService = asyncHandler(async (req, res) => {
  const service = await Service.findOneAndUpdate(
    { _id: req.params.id, ownerId: req.user._id },
    { $set: req.body },
    { new: true, runValidators: true }
  );
  if (!service) {
    throw new AppError('Service not found', 404, 'SERVICE_NOT_FOUND');
  }
  res.json({ success: true, data: service });
});

export const deleteService = asyncHandler(async (req, res) => {
  const service = await Service.findOneAndDelete({ _id: req.params.id, ownerId: req.user._id });
  if (!service) {
    throw new AppError('Service not found', 404, 'SERVICE_NOT_FOUND');
  }
  await CheckResult.deleteMany({ serviceId: service._id });
  res.json({ success: true, data: { deleted: true } });
});

export const triggerServiceCheck = asyncHandler(async (req, res) => {
  const service = await Service.findOne({ _id: req.params.id, ownerId: req.user._id });
  if (!service) {
    throw new AppError('Service not found', 404, 'SERVICE_NOT_FOUND');
  }
  const checkResult = await runCheckForService(service);
  res.status(201).json({ success: true, data: checkResult });
});
