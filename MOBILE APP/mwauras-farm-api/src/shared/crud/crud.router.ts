import { Router, type Request } from 'express';
import type { ZodObject } from 'zod';
import { asyncHandler } from '../http/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import type { CrudService } from './crud.factory';

type Prepare = (data: Record<string, unknown>, req: Request) => Record<string, unknown> | Promise<Record<string, unknown>>;

interface CrudConfig {
  service: CrudService;
  createSchema: ZodObject<any>;
  updateSchema?: ZodObject<any>;
  prepareCreate?: Prepare;
  prepareUpdate?: Prepare;
  /** Custom list (e.g. filter by ?kind=). Defaults to service.list(). */
  list?: (req: Request) => Promise<unknown>;
}

/** Builds a standard REST router (GET list/:id, POST, PATCH, DELETE) for an entity. */
export function crudRouter(cfg: CrudConfig): Router {
  const r = Router();

  r.get('/', asyncHandler(async (req, res) => res.json(cfg.list ? await cfg.list(req) : await cfg.service.list())));

  r.get('/:id', asyncHandler(async (req, res) => res.json(await cfg.service.getById(req.params.id!))));

  r.post(
    '/',
    validate(cfg.createSchema),
    asyncHandler(async (req, res) => {
      const data = cfg.prepareCreate ? await cfg.prepareCreate(req.body, req) : req.body;
      res.status(201).json(await cfg.service.create(data));
    }),
  );

  r.patch(
    '/:id',
    validate(cfg.updateSchema ?? (cfg.createSchema.partial() as ZodObject<any>)),
    asyncHandler(async (req, res) => {
      const data = cfg.prepareUpdate ? await cfg.prepareUpdate(req.body, req) : req.body;
      res.json(await cfg.service.update(req.params.id!, data));
    }),
  );

  r.delete('/:id', asyncHandler(async (req, res) => res.json(await cfg.service.remove(req.params.id!))));

  return r;
}
