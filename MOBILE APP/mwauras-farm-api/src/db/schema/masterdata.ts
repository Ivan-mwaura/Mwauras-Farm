import { boolean, index, json, mysqlTable, varchar } from 'drizzle-orm/mysql-core';
import { milli, money, pk, timestamps } from './_shared';

/** Item groups — drive GL determination (default income/cogs/inventory accounts). */
export const itemGroups = mysqlTable('item_group', {
  id: pk(),
  name: varchar('name', { length: 120 }).notNull(),
  incomeAccountId: varchar('income_account_id', { length: 36 }),
  cogsAccountId: varchar('cogs_account_id', { length: 36 }),
  inventoryAccountId: varchar('inventory_account_id', { length: 36 }),
  ...timestamps,
});

/** Products, by-products, feed, inputs, services. */
export const items = mysqlTable(
  'item',
  {
    id: pk(),
    sku: varchar('sku', { length: 48 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    kind: varchar('kind', { length: 16 }).notNull().default('product'),
    itemGroupId: varchar('item_group_id', { length: 36 }),
    uomGroupId: varchar('uom_group_id', { length: 36 }),
    baseUom: varchar('base_uom', { length: 24 }).notNull().default('each'),
    priceMinor: money('price_minor'),
    trackBatches: boolean('track_batches').notNull().default(false),
    ...timestamps,
  },
  (t) => ({ skuIdx: index('item_sku_idx').on(t.sku), groupIdx: index('item_group_idx').on(t.itemGroupId) }),
);

/** Configurable GL determination rules (criteria → account). */
export const glRules = mysqlTable(
  'gl_rule',
  {
    id: pk(),
    name: varchar('name', { length: 160 }).notNull(),
    role: varchar('role', { length: 16 }).notNull(), // inventory|cogs|income|wip|variance|grni
    itemGroupId: varchar('item_group_id', { length: 36 }),
    storeId: varchar('store_id', { length: 36 }),
    costCentreId: varchar('cost_centre_id', { length: 36 }),
    accountId: varchar('account_id', { length: 36 }).notNull(),
    accountCode: varchar('account_code', { length: 16 }).notNull(),
    accountName: varchar('account_name', { length: 120 }).notNull(),
    ...timestamps,
  },
  (t) => ({ roleIdx: index('glrule_role_idx').on(t.role) }),
);

/** Stores / warehouses, with a GL determination override for inventory. */
export const stores = mysqlTable('store', {
  id: pk(),
  name: varchar('name', { length: 120 }).notNull(),
  location: varchar('location', { length: 160 }),
  inventoryAccountId: varchar('inventory_account_id', { length: 36 }),
  ...timestamps,
});

/** Units of measure — base unit + embedded conversions. */
export const uomGroups = mysqlTable('uom_group', {
  id: pk(),
  name: varchar('name', { length: 120 }).notNull(),
  baseUom: varchar('base_uom', { length: 24 }).notNull(),
  units: json('units').$type<{ uom: string; perBase: number }[]>().notNull().default([]),
  ...timestamps,
});

/** Enterprise dimensions (poultry/dairy/crops/general). */
export const dimensions = mysqlTable('dimension', {
  id: pk(),
  name: varchar('name', { length: 80 }).notNull(),
  kind: varchar('kind', { length: 16 }).notNull().default('general'),
  ...timestamps,
});

/** Bills of materials — output + embedded input lines. */
export const boms = mysqlTable('bom', {
  id: pk(),
  name: varchar('name', { length: 160 }).notNull(),
  outputItemId: varchar('output_item_id', { length: 36 }).notNull(),
  outputQtyMilli: milli('output_qty_milli').notNull().default(0),
  lines: json('lines').$type<{ id: string; itemId: string; qtyMilli: number }[]>().notNull().default([]),
  ...timestamps,
});

export type Item = typeof items.$inferSelect;
export type ItemGroup = typeof itemGroups.$inferSelect;
export type GlRule = typeof glRules.$inferSelect;
export type Store = typeof stores.$inferSelect;
export type UomGroup = typeof uomGroups.$inferSelect;
export type Dimension = typeof dimensions.$inferSelect;
export type Bom = typeof boms.$inferSelect;
