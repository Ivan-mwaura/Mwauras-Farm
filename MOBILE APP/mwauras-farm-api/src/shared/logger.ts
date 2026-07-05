import pino from 'pino';
import { isDev } from '../config/env';

/** Structured, fast logger (pino). Pretty in dev, JSON in production. */
export const logger = pino(
  isDev
    ? {
        level: 'debug',
        transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } },
      }
    : { level: 'info' },
);
