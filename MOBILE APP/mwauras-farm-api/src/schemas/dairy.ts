/**
 * ⚠️  AUTO-COPIED from the app (mwauras-farm/src/schemas) — DO NOT EDIT HERE.
 * Change the rule in the app, then run:  npm run sync:schemas
 */

import { z } from 'zod';
import { zDate, zMilli, zMinor } from './common';

export const silageBatchSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  startDate: zDate,
  totalCostMinor: zMinor.positive('Enter the total cost'),
  /** Estimated run-time in days. */
  periodDays: z.number().int().positive('Enter the estimated run-time'),
});
export type SilageBatchInput = z.infer<typeof silageBatchSchema>;

export const rationTemplateSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  category: z.enum(['milking', 'fresh', 'medication', 'heifer', 'dry']),
  lines: z
    .array(z.object({ itemId: z.string().min(1, 'Feed item is required'), qtyMilli: zMilli }))
    .min(1, 'Add at least one feed line'),
});
export type RationTemplateInput = z.infer<typeof rationTemplateSchema>;

export const cowEditSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  tag: z.string().min(1, 'Tag is required'),
  breed: z.string().optional(),
  status: z.enum(['milking', 'dry', 'pregnant', 'sold', 'heifer']),
  rationId: z.string().optional(),
  active: z.boolean(),
});
export type CowEditInput = z.infer<typeof cowEditSchema>;
