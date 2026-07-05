import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/client';
import { cows, milkRecords, rationTemplates, silageBatches } from '../../db/schema';
import { requireAuth } from '../../middleware/auth.middleware';
import { asyncHandler } from '../../shared/http/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { NotFound } from '../../shared/errors/AppError';
import { crudService } from '../../shared/crud/crud.factory';
import { crudRouter } from '../../shared/crud/crud.router';
import { uuid } from '../../shared/utils/id';
import { createSilageBatch, extendSilage, postFeedIssue, postMilkSession } from '../../accounting/dairy';
import { rationTemplateSchema } from '../../schemas/dairy';

/* eslint-disable @typescript-eslint/no-explicit-any */
const actorOf = (req: any) => ({ sub: req.user?.sub, name: req.user?.name });

const cowSchema = z.object({
  name: z.string().min(1),
  tag: z.string().min(1),
  breed: z.string().optional(),
  status: z.enum(['milking', 'dry', 'pregnant', 'sold', 'heifer']),
  avgDailyLitresMilli: z.number().optional(),
  rationId: z.string().optional(),
  active: z.boolean().optional(),
  carryingMinor: z.number().optional(),
  acquisitionType: z.enum(['bought', 'home-bred']).optional(),
  acquiredAt: z.union([z.number(), z.string()]).optional(),
  costCentreId: z.string().optional(),
});

const prepareCow = (data: Record<string, unknown>) => ({ ...data, acquiredAt: data.acquiredAt ? new Date(data.acquiredAt as any) : undefined });
const prepareRation = (data: Record<string, unknown>) => ({
  ...data,
  lines: ((data.lines as any[]) ?? []).map((l) => ({ id: l.id ?? uuid(), itemId: l.itemId, qtyMilli: l.qtyMilli })),
});

export const dairyRouter = Router();
dairyRouter.use(requireAuth);

// CRUD — cows & ration templates
dairyRouter.use('/cows', crudRouter({ service: crudService(cows), createSchema: cowSchema, prepareCreate: prepareCow, prepareUpdate: prepareCow }));
dairyRouter.use('/ration-templates', crudRouter({ service: crudService(rationTemplates), createSchema: rationTemplateSchema, prepareCreate: prepareRation, prepareUpdate: prepareRation }));

// Milk
dairyRouter.get('/milk-records', asyncHandler(async (_req, res) => res.json(await db.select().from(milkRecords).orderBy(desc(milkRecords.date)).limit(300))));
dairyRouter.post('/milk-session', asyncHandler(async (req, res) => {
  const { document } = await postMilkSession(req.body, actorOf(req));
  res.status(201).json(document);
}));

// Feed for production (concentrate FIFO + forage cost-pool)
dairyRouter.post('/feed-issue', asyncHandler(async (req, res) => {
  const { document } = await postFeedIssue(req.body, actorOf(req));
  res.status(201).json(document);
}));

// Silage (forage) cost pools
dairyRouter.get('/silage-batches', asyncHandler(async (_req, res) => res.json(await db.select().from(silageBatches).orderBy(desc(silageBatches.startDate)))));
dairyRouter.get('/silage-batches/:id', asyncHandler(async (req, res) => {
  const [b] = await db.select().from(silageBatches).where(eq(silageBatches.id, req.params.id!));
  if (!b) throw NotFound('Silage batch not found');
  res.json(b);
}));
dairyRouter.post('/silage-batches', asyncHandler(async (req, res) => res.status(201).json(await createSilageBatch(req.body, actorOf(req)))));
dairyRouter.post('/silage-extend', validate(z.object({ id: z.string(), extraDays: z.number().int().optional(), writeOff: z.boolean().optional() })), asyncHandler(async (req, res) => res.json(await extendSilage(req.body, actorOf(req)))));
