/**
 * ⚠️  AUTO-COPIED from the app (mwauras-farm/src/schemas) — DO NOT EDIT HERE.
 * Change the rule in the app, then run:  npm run sync:schemas
 */

import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().min(1, 'Enter your email').email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
});
export type LoginInput = z.infer<typeof loginSchema>;
