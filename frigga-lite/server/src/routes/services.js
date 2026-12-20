import { Router } from 'express';
import {
  checks,
  create,
  list,
  remove,
  simulateOutage,
  update,
} from '../controllers/serviceController.js';
import { requireAuth } from '../middleware/auth.js';
import { validate, validateObjectId } from '../middleware/validate.js';
import {
  checksQuerySchema,
  createServiceSchema,
  simulateOutageSchema,
  updateServiceSchema,
} from '../validators/serviceSchemas.js';

const router = Router();

router.use(requireAuth);

router.get('/', list);
router.post('/', validate(createServiceSchema), create);
router.patch('/:id', validateObjectId('id'), validate(updateServiceSchema), update);
router.delete('/:id', validateObjectId('id'), remove);
router.post(
  '/:id/simulate-outage',
  validateObjectId('id'),
  validate(simulateOutageSchema),
  simulateOutage
);
router.get('/:id/checks', validateObjectId('id'), validate(checksQuerySchema, 'query'), checks);

export default router;
