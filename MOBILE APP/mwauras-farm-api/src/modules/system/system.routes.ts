import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/client';
import { auditLog } from '../../db/schema';
import { requireAuth, requireRole } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { asyncHandler } from '../../shared/http/asyncHandler';
import { getLockDate } from '../../accounting/periods';
import { getFlowSettings, setFlowSettings } from '../../accounting/flowSettings';

const flowSettingsSchema = z.object({
  grpoRequiresPo: z.boolean().optional(),
  apRequiresGrpo: z.boolean().optional(),
  prodReceiptRequiresOrder: z.boolean().optional(),
  allowPaymentOnAccount: z.boolean().optional(),
});

export const systemRouter = Router();
systemRouter.use(requireAuth);

/** Immutable audit trail (owner/manager). Shaped to the app's AuditEntry. */
systemRouter.get(
  '/audit',
  requireRole('owner', 'manager'),
  asyncHandler(async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 200, 500);
    const filters = [];
    if (req.query.entity) filters.push(eq(auditLog.entity, req.query.entity as string));
    if (req.query.entityId) filters.push(eq(auditLog.entityId, req.query.entityId as string));

    const rows = await db
      .select()
      .from(auditLog)
      .where(filters.length ? and(...filters) : undefined)
      .orderBy(desc(auditLog.createdAt))
      .limit(limit);

    res.json(rows.map((r) => ({ id: r.id, actor: r.actor, action: r.action, docId: r.entityId, summary: r.summary, createdAt: r.createdAt, updatedAt: r.updatedAt })));
  }),
);

/** Current period-lock date (read-only; closing happens via a PERIOD_CLOSE document). */
systemRouter.get(
  '/periods/lock',
  asyncHandler(async (_req, res) => {
    const lock = await getLockDate();
    res.json({ lockDate: lock ? lock.toISOString() : null });
  }),
);

/** Document-flow settings — per-module predecessor rules. */
systemRouter.get('/settings/flow', asyncHandler(async (_req, res) => res.json(await getFlowSettings())));
systemRouter.patch(
  '/settings/flow',
  requireRole('owner', 'manager'),
  validate(flowSettingsSchema),
  asyncHandler(async (req, res) => res.json(await setFlowSettings(req.body))),
);
