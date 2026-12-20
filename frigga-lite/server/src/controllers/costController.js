import { asyncHandler } from '../utils/asyncHandler.js';
import { getCostSummary, simulateCostSpike } from '../services/costSimulator.js';

/**
 * Handles GET /api/costs.
 */
export const list = asyncHandler(async (req, res) => {
  const result = await getCostSummary(req.user._id, req.query.days);
  res.status(200).json(result);
});

/**
 * Handles POST /api/costs/simulate-spike.
 */
export const simulateSpike = asyncHandler(async (req, res) => {
  const evaluation = await simulateCostSpike(
    req.user._id,
    req.body.serviceName,
    req.body.multiplier
  );
  res.status(200).json(evaluation);
});
