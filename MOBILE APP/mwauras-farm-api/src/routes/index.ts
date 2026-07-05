import { Router } from 'express';
import { healthRouter } from '../modules/health/health.routes';
import { authRouter } from '../modules/auth/auth.routes';
import { coreRouter } from '../modules/core/core.routes';
import { masterDataRouter } from '../modules/masterdata/masterdata.routes';
import { documentsRouter, paymentsRouter, reconcileRouter } from '../modules/documents/documents.routes';
import { accountingRouter } from '../modules/accounting/accounting.routes';
import { inventoryRouter } from '../modules/inventory/inventory.routes';
import { reportsRouter, dashboardRouter } from '../modules/reports/reports.routes';
import { poultryRouter } from '../modules/poultry/poultry.routes';
import { dairyRouter } from '../modules/dairy/dairy.routes';
import { cropsRouter } from '../modules/crops/crops.routes';
import { assetsRouter } from '../modules/assets/assets.routes';
import { systemRouter } from '../modules/system/system.routes';

/**
 * Root API router. Each module mounts its own sub-router so the surface matches
 * the app's `endpoints.ts` exactly (no `/api` prefix).
 */
export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);

// Phase 1 — accounting core
apiRouter.use('/documents', documentsRouter);
apiRouter.use('/payments', paymentsRouter);
apiRouter.use('/reconcile', reconcileRouter);
apiRouter.use('/reports', reportsRouter);
apiRouter.use('/', accountingRouter); // /journals, /ledger/:id, /subledger/:id

// Phase 2 — master data CRUD + inventory
apiRouter.use('/', masterDataRouter); // /accounts, /partners, /items, /item-groups, /gl-rules, /stores, /uom-groups, /dimensions, /boms, /users, /cost-centres
apiRouter.use('/', coreRouter); // /partners/:id/statement, /partners/:id/aging
apiRouter.use('/stock', inventoryRouter); // /stock/batches, /stock/movements

// Phase 4 — enterprises
apiRouter.use('/', poultryRouter); // /flocks, /flock-open, /egg-records
apiRouter.use('/', dairyRouter); // /cows, /ration-templates, /milk-*, /feed-issue, /silage-*
apiRouter.use('/', cropsRouter); // /crop-seasons

// Phase 5 — assets & reports
apiRouter.use('/', assetsRouter); // /fixed-assets, /assets/biological
apiRouter.use('/', dashboardRouter); // /dashboard

// Phase 6 — hardening (audit trail, period lock)
apiRouter.use('/', systemRouter); // /audit, /periods/lock
