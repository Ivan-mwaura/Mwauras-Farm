import { Router } from 'express';
import { asyncHandler } from '../../shared/http/asyncHandler';
import { requireAuth } from '../../middleware/auth.middleware';
import { accountingService } from '../accounting/accounting.service';
import { agingService } from '../../accounting/aging';
import { reportsService } from './reports.service';

/** /reports — grows each phase. */
export const reportsRouter = Router();
reportsRouter.use(requireAuth);

reportsRouter.get('/trial-balance', asyncHandler(async (_req, res) => res.json(await accountingService.trialBalance())));

reportsRouter.get(
  '/aging',
  asyncHandler(async (req, res) => {
    const direction = req.query.direction === 'payable' ? 'payable' : 'receivable';
    res.json(await agingService.aging(direction));
  }),
);

// Phase 5 — financial & enterprise reports (computed from the ledger)
reportsRouter.get('/pnl', asyncHandler(async (req, res) => res.json(await reportsService.pnl(req.query.costCentreId as string | undefined))));
reportsRouter.get('/balance-sheet', asyncHandler(async (_req, res) => res.json(await reportsService.balanceSheet())));
reportsRouter.get('/projects', asyncHandler(async (_req, res) => res.json(await reportsService.projects())));
reportsRouter.get('/dairy-per-cow', asyncHandler(async (_req, res) => res.json(await reportsService.dairyPerCow())));
reportsRouter.get('/crop-season', asyncHandler(async (_req, res) => res.json(await reportsService.cropSeasonReport())));
reportsRouter.get('/stock-audit', asyncHandler(async (_req, res) => res.json(await reportsService.stockAudit())));

/** Dashboard summary lives at root (`/dashboard`), not under /reports. */
export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);
dashboardRouter.get('/dashboard', asyncHandler(async (_req, res) => res.json(await reportsService.dashboard())));
