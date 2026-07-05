import type { Request, Response } from 'express';
import { authService } from './auth.service';

export const authController = {
  async login(req: Request, res: Response): Promise<void> {
    const result = await authService.login(req.body);
    res.status(200).json(result);
  },

  async refresh(req: Request, res: Response): Promise<void> {
    const result = await authService.refresh(req.body);
    res.status(200).json(result);
  },
};
