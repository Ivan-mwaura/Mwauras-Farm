import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/client';
import { animalAssets, cows, fixedAssets, flocks } from '../../db/schema';
import { requireAuth } from '../../middleware/auth.middleware';
import { asyncHandler } from '../../shared/http/asyncHandler';
import { crudService } from '../../shared/crud/crud.factory';
import { crudRouter } from '../../shared/crud/crud.router';

const fixedAssetSchema = z.object({
  name: z.string().min(1),
  category: z.string().optional(),
  costMinor: z.number().int(),
  accumulatedDepnMinor: z.number().int().optional(),
  bookValueMinor: z.number().int().optional(),
  acquiredAt: z.union([z.number(), z.string()]).optional(),
  usefulLifeYears: z.number().int().optional(),
  method: z.enum(['straight-line', 'reducing-balance']).optional(),
  salvageMinor: z.number().int().optional(),
  status: z.enum(['active', 'disposed']).optional(),
});

const prepareFixedAsset = (data: Record<string, unknown>) => {
  const cost = (data.costMinor as number) ?? 0;
  const acc = (data.accumulatedDepnMinor as number) ?? 0;
  return {
    ...data,
    accumulatedDepnMinor: acc,
    bookValueMinor: (data.bookValueMinor as number) ?? cost - acc,
    acquiredAt: data.acquiredAt ? new Date(data.acquiredAt as never) : undefined,
  };
};

export const assetsRouter = Router();
assetsRouter.use(requireAuth);

// Fixed assets — full CRUD (capitalisation journal is posted via FIXED_ASSET_CAP document)
assetsRouter.use('/fixed-assets', crudRouter({ service: crudService(fixedAssets), createSchema: fixedAssetSchema, prepareCreate: prepareFixedAsset, prepareUpdate: prepareFixedAsset }));

/**
 * Biological register — herd value is COMPUTED from each cow's carrying value
 * (per-cow valuation); each open flock carries its own invested value
 * (per-flock); orchards & manual entries come from the animal_asset table.
 */
assetsRouter.get(
  '/assets/biological',
  asyncHandler(async (_req, res) => {
    const [cowRows, flockRows, seeded] = await Promise.all([
      db.select().from(cows).where(eq(cows.active, true)),
      db.select().from(flocks),
      db.select().from(animalAssets),
    ]);
    const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : typeof d === 'string' ? d : new Date().toISOString());
    const now = new Date().toISOString();
    const out: { id: string; name: string; kind: string; carryingMinor: number; createdAt: string; updatedAt: string }[] = [];
    const herd = cowRows.reduce((s, c) => s + c.carryingMinor, 0);
    if (herd > 0) out.push({ id: 'herd', name: 'Dairy herd (per-cow)', kind: 'herd', carryingMinor: herd, createdAt: now, updatedAt: now });
    for (const f of flockRows.filter((f) => f.stage !== 'closed')) out.push({ id: f.id, name: f.name, kind: 'flock', carryingMinor: f.investedMinor, createdAt: iso(f.createdAt), updatedAt: iso(f.updatedAt) });
    for (const a of seeded) out.push({ id: a.id, name: a.name, kind: a.kind, carryingMinor: a.carryingMinor, createdAt: iso(a.createdAt), updatedAt: iso(a.updatedAt) });
    res.json(out);
  }),
);
