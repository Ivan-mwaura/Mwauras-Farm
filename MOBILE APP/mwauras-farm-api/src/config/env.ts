import 'dotenv/config';
import { z } from 'zod';

/**
 * Validated, typed environment. The app fails fast on boot if anything required
 * is missing or malformed — no surprises at runtime.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000).catch(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_ACCESS_SECRET: z.string().min(8, 'JWT_ACCESS_SECRET is too short'),
  JWT_REFRESH_SECRET: z.string().min(8, 'JWT_REFRESH_SECRET is too short'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('7d'),
  CORS_ORIGIN: z.string().default('*'),
  SEED_OWNER_EMAIL: z.string().email().default('mwaura@mwaurasfarm.co.ke'),
  SEED_OWNER_PASSWORD: z.string().default('farm1234'),
  SEED_OWNER_NAME: z.string().default('Mzee Mwaura'),
}).superRefine((val, ctx) => {
  // Production refuses weak/dev defaults — fail fast at boot rather than ship them.
  if (val.NODE_ENV !== 'production') return;
  for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const) {
    if (val[key].length < 24) ctx.addIssue({ code: 'custom', path: [key], message: `${key} must be ≥24 chars in production` });
  }
  if (val.CORS_ORIGIN === '*') ctx.addIssue({ code: 'custom', path: ['CORS_ORIGIN'], message: 'CORS_ORIGIN must be locked to specific origins in production' });
  if (val.SEED_OWNER_PASSWORD === 'farm1234') ctx.addIssue({ code: 'custom', path: ['SEED_OWNER_PASSWORD'], message: 'Change SEED_OWNER_PASSWORD from the default in production' });
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error('❌ Invalid environment variables:\n', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export const isProd = env.NODE_ENV === 'production';
export const isDev = env.NODE_ENV === 'development';

/** Comma-separated CORS origins → array (or '*' passthrough). */
export const corsOrigins = env.CORS_ORIGIN === '*' ? '*' : env.CORS_ORIGIN.split(',').map((o) => o.trim());
