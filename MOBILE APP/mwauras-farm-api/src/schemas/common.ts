/**
 * ⚠️  AUTO-COPIED from the app (mwauras-farm/src/schemas) — DO NOT EDIT HERE.
 * Change the rule in the app, then run:  npm run sync:schemas
 */

import { z } from 'zod';

/** Money in integer minor units. */
export const zMinor = z.number().int();
/** Quantity scaled x1000 (milli). */
export const zMilli = z.number().int().positive();
/** Epoch ms timestamp (smart-default to now in forms). */
export const zDate = z.number().int();
export const zId = z.string().min(1);

export const paymentTermSchema = z.enum(['cash', 'deposit', 'credit']);
export type PaymentTerm = z.infer<typeof paymentTermSchema>;

export const paymentMethodSchema = z.enum(['cash', 'mpesa', 'bank']);
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

/**
 * Every transactional line carries a cost centre — the design's hard rule
 * ("a cost centre is required on every line"). Reused across documents and
 * validated identically on client and server.
 */
export const documentLineSchema = z.object({
  itemId: zId,
  description: z.string().optional(),
  costCentreId: z.string().min(1, 'Cost centre is required'),
  storeId: z.string().optional(),
  qtyMilli: zMilli,
  unitPriceMinor: zMinor.nonnegative(),
});
export type DocumentLineInput = z.infer<typeof documentLineSchema>;
