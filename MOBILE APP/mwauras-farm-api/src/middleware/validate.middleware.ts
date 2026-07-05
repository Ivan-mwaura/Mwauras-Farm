import type { RequestHandler } from 'express';
import type { ZodSchema } from 'zod';

type Source = 'body' | 'query' | 'params';

/**
 * Validates and replaces a request segment with the parsed (typed) value.
 * Throws ZodError → handled by the error middleware as a 422.
 */
export const validate =
  (schema: ZodSchema, source: Source = 'body'): RequestHandler =>
  (req, _res, next) => {
    const parsed = schema.parse(req[source]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (req as any)[source] = parsed;
    next();
  };
