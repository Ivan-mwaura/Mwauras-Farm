import type { RequestHandler } from 'express';
import { Forbidden, Unauthorized } from '../shared/errors/AppError';
import { verifyAccessToken } from '../shared/utils/jwt';
import type { Role } from '../config/constants';

/** Requires a valid Bearer access token; attaches `req.user`. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    throw Unauthorized('Missing bearer token');
  }
  try {
    req.user = verifyAccessToken(header.slice(7));
    next();
  } catch {
    throw Unauthorized('Invalid or expired token');
  }
};

/** Restricts a route to specific roles (use after requireAuth). */
export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw Forbidden('You do not have access to this resource');
    }
    next();
  };
