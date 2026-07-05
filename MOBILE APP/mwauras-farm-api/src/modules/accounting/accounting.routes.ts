import { Router } from 'express';
import { asyncHandler } from '../../shared/http/asyncHandler';
import { requireAuth } from '../../middleware/auth.middleware';
import { accountingService } from './accounting.service';

/** Routes for GL drill-down. Mounted at root so paths match the app exactly. */
export const accountingRouter = Router();
accountingRouter.use(requireAuth);

accountingRouter.get('/journals', asyncHandler(async (_req, res) => res.json(await accountingService.journals())));
accountingRouter.get('/journals/:id', asyncHandler(async (req, res) => res.json(await accountingService.journal(req.params.id!))));
accountingRouter.get('/ledger/:id', asyncHandler(async (req, res) => res.json(await accountingService.ledger(req.params.id!))));
accountingRouter.get('/subledger/:id', asyncHandler(async (req, res) => res.json(await accountingService.subledger(req.params.id!))));
