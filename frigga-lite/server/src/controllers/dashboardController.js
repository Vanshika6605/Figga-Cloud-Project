import { asyncHandler } from '../utils/asyncHandler.js';
import { getDashboardData } from '../services/dashboardService.js';

/**
 * Handles GET /api/dashboard.
 */
export const overview = asyncHandler(async (req, res) => {
  const data = await getDashboardData(req.user._id);
  res.status(200).json(data);
});
