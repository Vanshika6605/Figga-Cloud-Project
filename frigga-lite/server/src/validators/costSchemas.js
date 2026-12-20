import { z } from 'zod';
import { CLOUD_SERVICES } from '../models/enums.js';

/**
 * Validation schema for GET /api/costs query parameters.
 */
export const listCostsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(30).default(7),
});

/**
 * Validation schema for POST /api/costs/simulate-spike.
 */
export const simulateSpikeSchema = z.object({
  serviceName: z.enum(CLOUD_SERVICES),
  multiplier: z.coerce.number().min(2).max(20),
});
