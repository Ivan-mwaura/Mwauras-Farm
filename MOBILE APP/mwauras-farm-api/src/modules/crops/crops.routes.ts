import { Router } from 'express';
import { z } from 'zod';
import { cropSeasons } from '../../db/schema';
import { requireAuth } from '../../middleware/auth.middleware';
import { crudService } from '../../shared/crud/crud.factory';
import { crudRouter } from '../../shared/crud/crud.router';

const cropSeasonSchema = z.object({
  costCentreId: z.string().min(1),
  crop: z.enum(['avocado', 'macadamia']),
  name: z.string().min(1),
  year: z.number().int(),
  openedAt: z.union([z.number(), z.string()]).optional(),
  closed: z.boolean().optional(),
  costMinor: z.number().int().optional(),
  revenueMinor: z.number().int().optional(),
});

const prepareSeason = (data: Record<string, unknown>) => ({
  ...data,
  openedAt: data.openedAt ? new Date(data.openedAt as never) : new Date(),
});

export const cropsRouter = Router();
cropsRouter.use(requireAuth);
cropsRouter.use(
  '/crop-seasons',
  crudRouter({ service: crudService(cropSeasons), createSchema: cropSeasonSchema, prepareCreate: prepareSeason, prepareUpdate: prepareSeason }),
);
