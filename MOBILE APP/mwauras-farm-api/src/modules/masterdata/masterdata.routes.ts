import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/client';
import {
  accounts,
  boms,
  businessPartners,
  costCentres,
  dimensions,
  glRules,
  itemGroups,
  items,
  stores,
  uomGroups,
  users,
} from '../../db/schema';
import { requireAuth } from '../../middleware/auth.middleware';
import { crudService } from '../../shared/crud/crud.factory';
import { crudRouter } from '../../shared/crud/crud.router';
import { uuid } from '../../shared/utils/id';
import { hashPassword } from '../../shared/utils/password';
import { coreService } from '../core/core.service';
// Shared (app-owned) validation schemas — kept in sync via `npm run sync:schemas`.
import {
  accountSchema,
  bomSchema,
  costCentreSchema,
  glRuleSchema,
  itemGroupSchema,
  itemSchema,
  partnerSchema,
  storeSchema,
  uomGroupSchema,
  userSchema,
} from '../../schemas/masterdata';

const dimensionSchema = z.object({
  name: z.string().min(1),
  kind: z.enum(['poultry', 'dairy', 'crops', 'general']),
});

/** GL rule: resolve the denormalised account code/name from accountId (server-trusted). */
async function resolveGlRule(data: Record<string, unknown>) {
  const accountId = data.accountId as string | undefined;
  if (!accountId) return data;
  const [acc] = await db.select().from(accounts).where(eq(accounts.id, accountId));
  return acc ? { ...data, accountCode: acc.code, accountName: acc.name } : data;
}

/** BOM: ensure every embedded line has a stable id. */
function prepareBom(data: Record<string, unknown>) {
  const lines = ((data.lines as any[]) ?? []).map((l) => ({ id: l.id ?? uuid(), itemId: l.itemId, qtyMilli: l.qtyMilli }));
  return { ...data, lines };
}

/** New users get a default password until they set their own. */
async function prepareUser(data: Record<string, unknown>) {
  return { ...data, passwordHash: await hashPassword('farm1234'), active: true };
}

export const masterDataRouter = Router();
masterDataRouter.use(requireAuth);

const mount = (path: string, cfg: Parameters<typeof crudRouter>[0]) => masterDataRouter.use(path, crudRouter(cfg));

mount('/accounts', { service: crudService(accounts), createSchema: accountSchema });
mount('/partners', { service: crudService(businessPartners), createSchema: partnerSchema, list: (req) => coreService.partners(req.query.kind as string | undefined) });
mount('/cost-centres', { service: crudService(costCentres), createSchema: costCentreSchema, list: (req) => coreService.costCentres(req.query.kind as string | undefined) });
mount('/items', { service: crudService(items), createSchema: itemSchema });
mount('/item-groups', { service: crudService(itemGroups), createSchema: itemGroupSchema });
mount('/gl-rules', { service: crudService(glRules), createSchema: glRuleSchema, prepareCreate: resolveGlRule, prepareUpdate: resolveGlRule });
mount('/stores', { service: crudService(stores), createSchema: storeSchema });
mount('/uom-groups', { service: crudService(uomGroups), createSchema: uomGroupSchema });
mount('/dimensions', { service: crudService(dimensions), createSchema: dimensionSchema });
mount('/boms', { service: crudService(boms), createSchema: bomSchema, prepareCreate: prepareBom, prepareUpdate: prepareBom });
mount('/users', { service: crudService(users, { omit: ['passwordHash'] }), createSchema: userSchema, prepareCreate: prepareUser });
