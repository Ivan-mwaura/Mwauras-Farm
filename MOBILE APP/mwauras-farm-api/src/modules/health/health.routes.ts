import { Router } from 'express';
import { asyncHandler } from '../../shared/http/asyncHandler';
import { pingDatabase } from '../../db/client';

export const healthRouter = Router();

/** Liveness + DB connectivity check. */
healthRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const dbOk = await pingDatabase();
    res.status(dbOk ? 200 : 503).json({
      ok: dbOk,
      db: dbOk ? 'up' : 'down',
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  }),
);
