import { Router } from 'express';
import { asyncHandler } from '../../shared/http/asyncHandler';
import { requireAuth } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { documentsController } from './documents.controller';
import { documentFilterSchema, documentInputSchema, paymentInputSchema, reconcileSchema } from './documents.schema';

/** /documents */
export const documentsRouter = Router();
documentsRouter.use(requireAuth);
documentsRouter.get('/', validate(documentFilterSchema, 'query'), asyncHandler(documentsController.list));
documentsRouter.post('/', validate(documentInputSchema), asyncHandler(documentsController.create));
documentsRouter.get('/:id/flow', asyncHandler(documentsController.flow));
documentsRouter.get('/:id', asyncHandler(documentsController.getOne));
documentsRouter.post('/:id/void', asyncHandler(documentsController.void));

/** /payments */
export const paymentsRouter = Router();
paymentsRouter.use(requireAuth);
paymentsRouter.post('/', validate(paymentInputSchema), asyncHandler(documentsController.createPayment));

/** /reconcile — internal BP reconciliation (match on-account payments to invoices). */
export const reconcileRouter = Router();
reconcileRouter.use(requireAuth);
reconcileRouter.post('/', validate(reconcileSchema), asyncHandler(documentsController.reconcile));
