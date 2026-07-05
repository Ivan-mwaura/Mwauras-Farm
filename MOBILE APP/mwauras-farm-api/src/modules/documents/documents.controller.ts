import type { Request, Response } from 'express';
import { documentsService } from './documents.service';
import { reconcile } from '../../accounting/reconcile';
import type { ActorContext } from '../../accounting/types';

const actorOf = (req: Request): ActorContext => ({ sub: req.user?.sub, name: req.user?.name });

export const documentsController = {
  async list(req: Request, res: Response): Promise<void> {
    res.json(await documentsService.list(req.query));
  },

  async getOne(req: Request, res: Response): Promise<void> {
    res.json(await documentsService.getById(req.params.id!));
  },

  async flow(req: Request, res: Response): Promise<void> {
    res.json(await documentsService.flow(req.params.id!));
  },

  async create(req: Request, res: Response): Promise<void> {
    const { document, journal } = await documentsService.create(req.body, actorOf(req));
    res.status(201).json({ ...document, journal });
  },

  async void(req: Request, res: Response): Promise<void> {
    res.json(await documentsService.void(req.params.id!, actorOf(req)));
  },

  async createPayment(req: Request, res: Response): Promise<void> {
    const { document } = await documentsService.createPayment(req.body, actorOf(req));
    res.status(201).json(document);
  },

  async reconcile(req: Request, res: Response): Promise<void> {
    res.json(await reconcile(req.body.applications, actorOf(req)));
  },
};
