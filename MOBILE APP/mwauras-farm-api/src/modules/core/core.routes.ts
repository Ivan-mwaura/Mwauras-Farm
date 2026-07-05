import { Router } from 'express';
import { asyncHandler } from '../../shared/http/asyncHandler';
import { requireAuth } from '../../middleware/auth.middleware';
import { coreService } from './core.service';

/**
 * Non-CRUD partner reads (statement & aging). The CRUD for partners, accounts,
 * cost-centres, etc. lives in the master-data module.
 */
export const coreRouter = Router();
coreRouter.use(requireAuth);

coreRouter.get('/partners/:id/statement', asyncHandler(async (req, res) => res.json(await coreService.partnerStatement(req.params.id!))));
coreRouter.get('/partners/:id/aging', asyncHandler(async (req, res) => res.json(await coreService.partnerAging(req.params.id!))));
coreRouter.get(
  '/partners/:id/open-items',
  asyncHandler(async (req, res) => {
    const direction = req.query.direction === 'payable' ? 'payable' : req.query.direction === 'receivable' ? 'receivable' : undefined;
    res.json(await coreService.openItems(req.params.id!, direction));
  }),
);
