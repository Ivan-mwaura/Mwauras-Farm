import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { db } from '../../db/client';
import { eggRecords, flocks } from '../../db/schema';
import { requireAuth } from '../../middleware/auth.middleware';
import { asyncHandler } from '../../shared/http/asyncHandler';
import { NotFound } from '../../shared/errors/AppError';
import { openFlock } from '../../accounting/dairy';

export const poultryRouter = Router();
poultryRouter.use(requireAuth);

poultryRouter.get('/flocks', asyncHandler(async (_req, res) => res.json(await db.select().from(flocks).orderBy(desc(flocks.placedAt)))));

poultryRouter.get(
  '/flocks/:id',
  asyncHandler(async (req, res) => {
    const [flock] = await db.select().from(flocks).where(eq(flocks.id, req.params.id!));
    if (!flock) throw NotFound('Flock not found');
    res.json(flock);
  }),
);

/** Open a flock → cost centre + flock asset + capitalisation. */
poultryRouter.post('/flock-open', asyncHandler(async (req, res) => {
  const { document } = await openFlock(req.body, { sub: req.user?.sub, name: req.user?.name });
  res.status(201).json(document);
}));

poultryRouter.get(
  '/egg-records',
  asyncHandler(async (req, res) => {
    res.json(
      await db
        .select()
        .from(eggRecords)
        .where(req.query.flockId ? eq(eggRecords.flockId, req.query.flockId as string) : undefined)
        .orderBy(desc(eggRecords.date)),
    );
  }),
);
