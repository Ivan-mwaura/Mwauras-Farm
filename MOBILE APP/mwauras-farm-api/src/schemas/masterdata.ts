/**
 * ⚠️  AUTO-COPIED from the app (mwauras-farm/src/schemas) — DO NOT EDIT HERE.
 * Change the rule in the app, then run:  npm run sync:schemas
 */

import { z } from 'zod';
import { zMinor } from './common';

export const partnerSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  kind: z.enum(['customer', 'supplier', 'both']),
  phone: z.string().optional(),
  email: z.string().optional(),
});
export type PartnerInput = z.infer<typeof partnerSchema>;

export const storeSchema = z.object({
  name: z.string().min(1, 'Store name is required'),
  location: z.string().optional(),
  /** GL determination: inventory account this store posts to. */
  inventoryAccountId: z.string().optional(),
});
export type StoreInput = z.infer<typeof storeSchema>;

export const itemGroupSchema = z.object({
  name: z.string().min(1, 'Group name is required'),
  incomeAccountId: z.string().optional(),
  cogsAccountId: z.string().optional(),
  inventoryAccountId: z.string().optional(),
});
export type ItemGroupInput = z.infer<typeof itemGroupSchema>;

export const itemSchema = z.object({
  sku: z.string().min(1, 'SKU is required'),
  name: z.string().min(1, 'Name is required'),
  kind: z.enum(['product', 'byproduct', 'input', 'feed', 'service']),
  itemGroupId: z.string().optional(),
  uomGroupId: z.string().min(1, 'Unit group is required'),
  /** Derived from the UoM group on submit. */
  baseUom: z.string().optional(),
  priceMinor: zMinor.nonnegative().optional(),
  trackBatches: z.boolean(),
});
export type ItemInput = z.infer<typeof itemSchema>;

export const accountSchema = z.object({
  code: z.string().min(1, 'Code is required'),
  name: z.string().min(1, 'Name is required'),
  type: z.enum(['asset', 'liability', 'equity', 'income', 'expense']),
  isControl: z.boolean(),
});
export type AccountInput = z.infer<typeof accountSchema>;

export const uomGroupSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  baseUom: z.string().min(1, 'Base unit is required'),
  units: z
    .array(
      z.object({
        uom: z.string().min(1, 'Unit name is required'),
        perBase: z.number().positive('Must be greater than 0'),
      }),
    )
    .min(1, 'Add at least one unit'),
});
export type UomGroupInput = z.infer<typeof uomGroupSchema>;

export const bomSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  outputItemId: z.string().min(1, 'Output product is required'),
  outputQtyMilli: z.number().int().positive('Enter the output quantity'),
  lines: z
    .array(
      z.object({
        itemId: z.string().min(1, 'Input item is required'),
        qtyMilli: z.number().int().positive('Enter a quantity'),
      }),
    )
    .min(1, 'Add at least one input'),
});
export type BomInput = z.infer<typeof bomSchema>;

export const costCentreSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  code: z.string().min(1, 'Code is required'),
  kind: z.enum(['poultry', 'dairy', 'crops', 'general']),
  active: z.boolean(),
});
export type CostCentreInput = z.infer<typeof costCentreSchema>;

export const glRuleSchema = z.object({
  name: z.string().min(1, 'Rule name is required'),
  role: z.enum(['inventory', 'cogs', 'income', 'wip', 'variance', 'grni']),
  itemGroupId: z.string().optional(),
  storeId: z.string().optional(),
  costCentreId: z.string().optional(),
  accountId: z.string().min(1, 'Account is required'),
});
export type GlRuleInput = z.infer<typeof glRuleSchema>;

export const fixedAssetSchema = z.object({
  name: z.string().min(1, 'Asset name is required'),
  category: z.string().min(1, 'Category is required'),
  acquiredAt: z.number().int(),
  costMinor: zMinor.positive('Enter the acquisition cost'),
  usefulLifeYears: z.number().int().positive('Enter the useful life'),
  method: z.enum(['straight-line', 'reducing-balance']),
  salvageMinor: zMinor.nonnegative(),
  paymentMethod: z.enum(['cash', 'mpesa', 'bank']),
});
export type FixedAssetInput = z.infer<typeof fixedAssetSchema>;

export const registerAnimalSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  tag: z.string().min(1, 'Tag is required'),
  breed: z.string().optional(),
  status: z.enum(['milking', 'dry', 'pregnant', 'heifer']),
  acquisitionType: z.enum(['bought', 'home-bred']),
  acquiredAt: z.number().int(),
  rationId: z.string().optional(),
  /** Capitalised value (purchase price for bought, rearing cost for home-bred). */
  carryingMinor: zMinor.nonnegative(),
  paymentMethod: z.enum(['cash', 'mpesa', 'bank']),
});
export type RegisterAnimalInput = z.infer<typeof registerAnimalSchema>;

export const userSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().min(1, 'Email is required').email('Enter a valid email'),
  role: z.enum(['owner', 'manager', 'clerk']),
});
export type UserInput = z.infer<typeof userSchema>;
