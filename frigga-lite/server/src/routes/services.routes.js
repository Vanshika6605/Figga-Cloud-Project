import { Router } from 'express';
import { z } from 'zod';
import {
  createService,
  deleteService,
  getService,
  listServices,
  triggerServiceCheck,
  updateService,
} from '../controllers/services.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const createServiceSchema = z.object({
  name: z.string().trim().min(2).max(100),
  url: z.string().trim().url(),
  method: z.enum(['GET', 'HEAD', 'POST']).default('GET'),
  expectedStatus: z.coerce.number().int().min(100).max(599).default(200),
  latencyThresholdMs: z.coerce.number().int().min(50).max(30000).default(800),
  environment: z.enum(['prod', 'staging', 'dev']).default('prod'),
  region: z.string().trim().min(2).max(40).default('us-east-1'),
  monthlyBudgetUsd: z.coerce.number().min(0).default(150),
  isActive: z.boolean().default(true),
});

const updateServiceSchema = createServiceSchema.partial();

router.use(requireAuth);
router.get('/', listServices);
router.post('/', validate(createServiceSchema), createService);
router.get('/:id', getService);
router.patch('/:id', validate(updateServiceSchema), updateService);
router.delete('/:id', deleteService);
router.post('/:id/check', triggerServiceCheck);

export default router;
