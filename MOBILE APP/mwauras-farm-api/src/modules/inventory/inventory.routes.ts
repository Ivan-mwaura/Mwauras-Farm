import { Router } from 'express';
import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from '../../db/client';
import { stockBatches, stockMovements } from '../../db/schema';
import { requireAuth } from '../../middleware/auth.middleware';
import { asyncHandler } from '../../shared/http/asyncHandler';

/** /stock — read access to FIFO batches & movements (writes happen via posting). */
export const inventoryRouter = Router();
inventoryRouter.use(requireAuth);

inventoryRouter.get(
  '/batches',
  asyncHandler(async (req, res) => {
    const where = [];
    if (req.query.itemId) where.push(eq(stockBatches.itemId, req.query.itemId as string));
    if (req.query.storeId) where.push(eq(stockBatches.storeId, req.query.storeId as string));
    res.json(
      await db
        .select()
        .from(stockBatches)
        .where(where.length ? and(...where) : undefined)
        .orderBy(asc(stockBatches.receivedAt)),
    );
  }),
);

inventoryRouter.get(
  '/movements',
  asyncHandler(async (req, res) => {
    res.json(
      await db
        .select()
        .from(stockMovements)
        .where(req.query.itemId ? eq(stockMovements.itemId, req.query.itemId as string) : undefined)
        .orderBy(desc(stockMovements.createdAt))
        .limit(300),
    );
  }),
);
