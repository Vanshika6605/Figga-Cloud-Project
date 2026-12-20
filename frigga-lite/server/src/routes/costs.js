import { Router } from 'express';
import { list, simulateSpike } from '../controllers/costController.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { listCostsQuerySchema, simulateSpikeSchema } from '../validators/costSchemas.js';

const router = Router();

router.use(requireAuth);

router.get('/', validate(listCostsQuerySchema, 'query'), list);
router.post('/simulate-spike', validate(simulateSpikeSchema), simulateSpike);

export default router;
