/**
 * ⚠️  AUTO-COPIED from the app (mwauras-farm/src/schemas) — DO NOT EDIT HERE.
 * Change the rule in the app, then run:  npm run sync:schemas
 */

import { z } from 'zod';
import { documentLineSchema, paymentMethodSchema, paymentTermSchema, zDate, zId, zMilli, zMinor } from './common';

/* ----------------------------------------------------- Sales & Purchases */

export const arInvoiceSchema = z.object({
  partnerId: z.string().min(1, 'Customer is required'),
  date: zDate,
  term: paymentTermSchema,
  amountPaidMinor: zMinor.nonnegative(),
  method: paymentMethodSchema,
  lines: z.array(documentLineSchema).min(1, 'Add at least one line'),
});
export type ARInvoiceInput = z.infer<typeof arInvoiceSchema>;

export const apInvoiceSchema = z.object({
  partnerId: z.string().min(1, 'Supplier is required'),
  date: zDate,
  term: paymentTermSchema,
  amountPaidMinor: zMinor.nonnegative(),
  method: paymentMethodSchema,
  lines: z.array(documentLineSchema).min(1, 'Add at least one line'),
});
export type APInvoiceInput = z.infer<typeof apInvoiceSchema>;

export const paymentSchema = z.object({
  partnerId: z.string().min(1, 'Partner is required'),
  date: zDate,
  amountMinor: zMinor.positive('Enter an amount'),
  method: paymentMethodSchema,
  invoiceId: z.string().optional(),
});
export type PaymentInput = z.infer<typeof paymentSchema>;

export const purchaseOrderSchema = z.object({
  partnerId: z.string().min(1, 'Supplier is required'),
  date: zDate,
  lines: z.array(documentLineSchema).min(1, 'Add at least one line'),
});
export type PurchaseOrderInput = z.infer<typeof purchaseOrderSchema>;

export const grpoSchema = z.object({
  partnerId: z.string().min(1, 'Supplier is required'),
  storeId: z.string().min(1, 'Store is required'),
  date: zDate,
  lines: z.array(documentLineSchema).min(1, 'Add at least one line'),
});
export type GRPOInput = z.infer<typeof grpoSchema>;

/* --------------------------------------------------------------- Inventory */

export const goodsIssueSchema = z.object({
  storeId: z.string().min(1, 'Store is required'),
  costCentreId: z.string().min(1, 'Cost centre is required'),
  date: zDate,
  lines: z
    .array(z.object({ itemId: zId, qtyMilli: zMilli, costCentreId: z.string().min(1) }))
    .min(1, 'Add at least one line'),
});
export type GoodsIssueInput = z.infer<typeof goodsIssueSchema>;

export const stockTransferSchema = z.object({
  fromStoreId: z.string().min(1, 'From store is required'),
  toStoreId: z.string().min(1, 'To store is required'),
  date: zDate,
  lines: z.array(z.object({ itemId: zId, qtyMilli: zMilli })).min(1),
});
export type StockTransferInput = z.infer<typeof stockTransferSchema>;

export const stockAuditSchema = z.object({
  storeId: z.string().min(1, 'Store is required'),
  date: zDate,
  lines: z.array(z.object({ itemId: zId, countedMilli: z.number().int().nonnegative() })).min(1),
});
export type StockAuditInput = z.infer<typeof stockAuditSchema>;

/* -------------------------------------------------------------- Production */

export const productionOrderSchema = z.object({
  bomId: z.string().min(1, 'Recipe is required'),
  costCentreId: z.string().min(1, 'Cost centre is required'),
  date: zDate,
  outputQtyMilli: zMilli,
});
export type ProductionOrderInput = z.infer<typeof productionOrderSchema>;

export const productionReceiptSchema = z.object({
  costCentreId: z.string().min(1, 'Flock is required'),
  storeId: z.string().min(1, 'Store is required'),
  date: zDate,
  itemId: zId,
  qtyMilli: zMilli,
});
export type ProductionReceiptInput = z.infer<typeof productionReceiptSchema>;

/* --------------------------------------------------------------- Poultry */

export const eggCollectionSchema = z.object({
  flockId: z.string().min(1, 'Flock is required'),
  date: zDate,
  eggs: z.number().int().nonnegative('Enter eggs collected'),
  brokenEggs: z.number().int().nonnegative(),
});
export type EggCollectionInput = z.infer<typeof eggCollectionSchema>;

export const mortalitySchema = z.object({
  flockId: z.string().min(1, 'Flock is required'),
  date: zDate,
  count: z.number().int().positive('Enter how many were lost'),
  reason: z.string().optional(),
});
export type MortalityInput = z.infer<typeof mortalitySchema>;

export const flockOpenSchema = z.object({
  name: z.string().min(1, 'Batch name is required'),
  date: zDate,
  chickCount: z.number().int().positive('Enter number of chicks'),
  investmentMinor: zMinor.nonnegative(),
});
export type FlockOpenInput = z.infer<typeof flockOpenSchema>;

/* ----------------------------------------------------------------- Dairy */

export const dailyMilkSchema = z.object({
  cowId: z.string().optional(),
  date: zDate,
  session: z.enum(['am', 'pm']),
  litresMilli: zMilli,
});
export type DailyMilkInput = z.infer<typeof dailyMilkSchema>;

export const serviceCalvingSchema = z.object({
  cowId: z.string().min(1, 'Cow is required'),
  date: zDate,
  kind: z.enum(['service', 'calving', 'pregnancy-check']),
  costMinor: zMinor.nonnegative(),
  method: paymentMethodSchema,
  notes: z.string().optional(),
});
export type ServiceCalvingInput = z.infer<typeof serviceCalvingSchema>;

export const vaccinationSchema = z.object({
  costCentreId: z.string().min(1, 'Cost centre is required'),
  animalRef: z.string().optional(),
  date: zDate,
  product: z.string().min(1, 'Product is required'),
  costMinor: zMinor.nonnegative(),
  method: paymentMethodSchema,
});
export type VaccinationInput = z.infer<typeof vaccinationSchema>;

/* ----------------------------------------------------------------- Crops */

export const farmActivitySchema = z.object({
  costCentreId: z.string().min(1, 'Crop season is required'),
  date: zDate,
  activity: z.string().min(1, 'Activity is required'),
  costMinor: zMinor.nonnegative(),
  method: paymentMethodSchema,
  notes: z.string().optional(),
});
export type FarmActivityInput = z.infer<typeof farmActivitySchema>;

export const cropSeasonSchema = z.object({
  crop: z.enum(['avocado', 'macadamia']),
  year: z.number().int(),
  date: zDate,
});
export type CropSeasonInput = z.infer<typeof cropSeasonSchema>;

/* ---------------------------------------------------------------- Assets */

export const bioCapitalisationSchema = z.object({
  assetId: z.string().min(1, 'Asset is required'),
  date: zDate,
  amountMinor: zMinor.positive(),
  source: z.enum(['gain', 'cash']),
});
export type BioCapitalisationInput = z.infer<typeof bioCapitalisationSchema>;

export const fixedAssetCapSchema = z.object({
  name: z.string().min(1, 'Asset name is required'),
  category: z.string().min(1),
  date: zDate,
  costMinor: zMinor.positive(),
  method: paymentMethodSchema,
});
export type FixedAssetCapInput = z.infer<typeof fixedAssetCapSchema>;

export const assetDisposalSchema = z.object({
  assetId: z.string().min(1, 'Asset is required'),
  date: zDate,
  proceedsMinor: zMinor.nonnegative(),
});
export type AssetDisposalInput = z.infer<typeof assetDisposalSchema>;

export const depreciationRunSchema = z.object({ date: zDate });
export type DepreciationRunInput = z.infer<typeof depreciationRunSchema>;

/* -------------------------------------------------------------- Accounting */

export const journalEntrySchema = z
  .object({
    date: zDate,
    memo: z.string().min(1, 'A memo is required'),
    lines: z
      .array(
        z.object({
          accountId: zId,
          drMinor: zMinor.nonnegative(),
          crMinor: zMinor.nonnegative(),
          costCentreId: z.string().optional(),
        }),
      )
      .min(2, 'A journal needs at least two lines'),
  })
  .refine(
    (v) => v.lines.reduce((s, l) => s + l.drMinor, 0) === v.lines.reduce((s, l) => s + l.crMinor, 0),
    { message: 'Debits must equal credits', path: ['lines'] },
  );
export type JournalEntryInput = z.infer<typeof journalEntrySchema>;

export const periodCloseSchema = z.object({ date: zDate, note: z.string().optional() });
export type PeriodCloseInput = z.infer<typeof periodCloseSchema>;
