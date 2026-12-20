import { z } from 'zod';
import { INCIDENT_STATUSES, INCIDENT_TYPES } from '../models/enums.js';

const optionalEnum = (values) =>
  z.preprocess((val) => (val === '' ? undefined : val), z.enum(values).optional());

/**
 * Validation schema for GET /api/incidents query parameters.
 */
export const listIncidentsQuerySchema = z.object({
  status: optionalEnum(INCIDENT_STATUSES),
  type: optionalEnum(INCIDENT_TYPES),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
