import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import pinoHttp from 'pino-http';
import { corsOrigins } from './config/env';
import { logger } from './shared/logger';
import { apiLimiter, writeLimiter } from './middleware/rateLimit.middleware';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import { apiRouter } from './routes';

/** Builds the configured Express app (no listening — see server.ts). */
export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind cPanel/Passenger proxy

  app.use(helmet());
  // `credentials: true` is incompatible with a wildcard origin — only enable it
  // once CORS_ORIGIN is locked to specific origins (production).
  app.use(cors({ origin: corsOrigins, credentials: corsOrigins !== '*' }));
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/health' } }));
  app.use(apiLimiter);
  // Extra throttle on state-changing requests.
  app.use((req, res, next) => (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS' ? next() : writeLimiter(req, res, next)));

  app.use('/', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
