import { Router } from 'express';
import { acknowledge, getOne, list, resolve } from '../controllers/incidentController.js';
import { requireAuth } from '../middleware/auth.js';
import { validate, validateObjectId } from '../middleware/validate.js';
import { listIncidentsQuerySchema } from '../validators/incidentSchemas.js';

const router = Router();

router.use(requireAuth);

router.get('/', validate(listIncidentsQuerySchema, 'query'), list);
router.get('/:id', validateObjectId('id'), getOne);
router.patch('/:id/acknowledge', validateObjectId('id'), acknowledge);
router.patch('/:id/resolve', validateObjectId('id'), resolve);

export default router;
