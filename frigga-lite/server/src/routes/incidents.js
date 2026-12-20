import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { acknowledge, getOne, list, resolve, summary } from '../controllers/incidentController.js';
import { requireAuth } from '../middleware/auth.js';
import { validate, validateObjectId } from '../middleware/validate.js';
import { listIncidentsQuerySchema } from '../validators/incidentSchemas.js';

const router = Router();

const summaryLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Try again in a minute.',
      details: null,
    },
  },
});

router.use(requireAuth);

router.get('/', validate(listIncidentsQuerySchema, 'query'), list);
router.get('/:id', validateObjectId('id'), getOne);
router.patch('/:id/acknowledge', validateObjectId('id'), acknowledge);
router.patch('/:id/resolve', validateObjectId('id'), resolve);
router.post('/:id/summary', summaryLimiter, validateObjectId('id'), summary);

export default router;
