import { Router } from 'express';
import { z } from 'zod';
import {
  getIncident,
  listIncidents,
  updateIncidentStatus,
} from '../controllers/incidents.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const statusSchema = z.object({
  status: z.enum(['open', 'acknowledged', 'resolved']),
});

router.use(requireAuth);
router.get('/', listIncidents);
router.get('/:id', getIncident);
router.patch('/:id/status', validate(statusSchema), updateIncidentStatus);

export default router;
