import { Router } from 'express';
import { z } from 'zod';
import { listCosts, simulateCost } from '../controllers/costs.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const simulateSchema = z.object({
  serviceId: z.string().min(1),
  spike: z.boolean().optional().default(false),
});

router.use(requireAuth);
router.get('/', listCosts);
router.post('/simulate', validate(simulateSchema), simulateCost);

export default router;
