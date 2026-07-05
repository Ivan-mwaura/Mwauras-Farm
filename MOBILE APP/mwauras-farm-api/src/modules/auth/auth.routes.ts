import { Router } from 'express';
import { asyncHandler } from '../../shared/http/asyncHandler';
import { validate } from '../../middleware/validate.middleware';
import { authLimiter } from '../../middleware/rateLimit.middleware';
import { authController } from './auth.controller';
import { loginSchema, refreshSchema } from './auth.schema';

export const authRouter = Router();

authRouter.post('/login', authLimiter, validate(loginSchema), asyncHandler(authController.login));
authRouter.post('/refresh', authLimiter, validate(refreshSchema), asyncHandler(authController.refresh));
