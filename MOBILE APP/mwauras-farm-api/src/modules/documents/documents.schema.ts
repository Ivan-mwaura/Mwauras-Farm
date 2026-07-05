import { z } from 'zod';

/** A line as the app posts it (item line OR journal-style account line). */
const lineSchema = z
  .object({
    itemId: z.string().optional(),
    description: z.string().optional(),
    costCentreId: z.string().optional(),
    storeId: z.string().optional(),
    qtyMilli: z.number().optional(),
    unitPriceMinor: z.number().optional(),
    amountMinor: z.number().optional(),
    accountId: z.string().optional(),
    accountCode: z.string().optional(),
    drMinor: z.number().optional(),
    crMinor: z.number().optional(),
  })
  .passthrough();

/** Generic posting envelope — matches `usePostDocument` in the app. */
export const documentInputSchema = z
  .object({
    docType: z.string().min(1, 'docType is required'),
    numberPrefix: z.string().optional(),
    number: z.string().optional(),
    date: z.union([z.number(), z.string()]),
    partnerId: z.string().optional(),
    costCentreId: z.string().optional(),
    storeId: z.string().optional(),
    totalMinor: z.number().int().optional(),
    memo: z.string().optional(),
    status: z.string().optional(),
    method: z.enum(['cash', 'mpesa', 'bank']).optional(),
    term: z.enum(['cash', 'deposit', 'credit']).optional(),
    amountPaidMinor: z.number().int().optional(),
    lines: z.array(lineSchema).optional(),
    baseLinks: z
      .array(z.object({ baseDocId: z.string().min(1), amountMinor: z.number().int().optional(), qtyMilli: z.number().int().optional(), kind: z.enum(['flow', 'settlement']).optional() }))
      .optional(),
  })
  .passthrough();
export type DocumentInputBody = z.infer<typeof documentInputSchema>;

export const paymentInputSchema = z.object({
  partnerId: z.string().min(1, 'partnerId is required'),
  date: z.union([z.number(), z.string()]),
  amountMinor: z.number().int().positive('amountMinor must be positive'),
  method: z.enum(['cash', 'mpesa', 'bank']),
  direction: z.enum(['incoming', 'outgoing']).default('incoming'),
  documentId: z.string().optional(),
  // Open-item settlement: which invoices this payment applies to (rest = on account).
  allocations: z.array(z.object({ invoiceId: z.string().min(1), amountMinor: z.number().int().positive() })).optional(),
});
export type PaymentInputBody = z.infer<typeof paymentInputSchema>;

export const reconcileSchema = z.object({
  applications: z.array(z.object({ paymentId: z.string().min(1), invoiceId: z.string().min(1), amountMinor: z.number().int().positive() })).min(1),
});
export type ReconcileBody = z.infer<typeof reconcileSchema>;

export const documentFilterSchema = z.object({
  type: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  limit: z.coerce.number().int().positive().max(500).optional(),
});
