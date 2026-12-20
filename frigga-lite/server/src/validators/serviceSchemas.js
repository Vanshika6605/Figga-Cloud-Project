import { URL } from 'node:url';
import { z } from 'zod';

const urlSchema = z
  .string()
  .trim()
  .max(2048, 'URL must be at most 2048 characters')
  .url('Valid URL is required')
  .refine(
    (val) => {
      try {
        const { protocol } = new URL(val);
        return protocol === 'http:' || protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'URL must use http or https protocol' }
  );

/**
 * Validation schema for POST /api/services.
 */
export const createServiceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(60, 'Name must be at most 60 characters'),
  url: urlSchema,
  expectedStatus: z.coerce.number().int().min(100).max(599).default(200),
  latencyThresholdMs: z.coerce.number().int().min(50).max(30000).default(800),
});

/**
 * Strict validation schema for PATCH /api/services/:id.
 */
export const updateServiceSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    url: urlSchema.optional(),
    expectedStatus: z.coerce.number().int().min(100).max(599).optional(),
    latencyThresholdMs: z.coerce.number().int().min(50).max(30000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

/**
 * Validation schema for POST /api/services/:id/simulate-outage.
 */
export const simulateOutageSchema = z.object({
  enabled: z.boolean(),
});

/**
 * Validation schema for GET /api/services/:id/checks query parameters.
 */
export const checksQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(60),
});
