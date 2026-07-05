import { datetime, index, mysqlTable, varchar } from 'drizzle-orm/mysql-core';
import { milli, money, pk, timestamps } from './_shared';

/** A FIFO cost layer — stock received at a point in time at a unit cost. */
export const stockBatches = mysqlTable(
  'stock_batch',
  {
    id: pk(),
    itemId: varchar('item_id', { length: 36 }).notNull(),
    storeId: varchar('store_id', { length: 36 }).notNull(),
    number: varchar('number', { length: 32 }).notNull(),
    qtyMilli: milli('qty_milli').notNull().default(0), // remaining on hand
    receivedQtyMilli: milli('received_qty_milli').notNull().default(0),
    unitCostMinor: money('unit_cost_minor').notNull().default(0),
    receivedAt: datetime('received_at').notNull(),
    ...timestamps,
  },
  (t) => ({ itemStoreIdx: index('batch_item_store_idx').on(t.itemId, t.storeId) }),
);

/** Every stock in/out, linked to its source document. */
export const stockMovements = mysqlTable(
  'stock_movement',
  {
    id: pk(),
    itemId: varchar('item_id', { length: 36 }).notNull(),
    storeId: varchar('store_id', { length: 36 }).notNull(),
    batchId: varchar('batch_id', { length: 36 }),
    qtyMilli: milli('qty_milli').notNull(),
    direction: varchar('direction', { length: 4 }).notNull(), // in|out
    unitCostMinor: money('unit_cost_minor').notNull().default(0),
    docId: varchar('doc_id', { length: 36 }),
    ...timestamps,
  },
  (t) => ({ itemIdx: index('mv_item_idx').on(t.itemId), docIdx: index('mv_doc_idx').on(t.docId) }),
);

/** A physical stock count — booked-vs-counted at a point in time (drives the audit report). */
export const stockCounts = mysqlTable(
  'stock_count',
  {
    id: pk(),
    itemId: varchar('item_id', { length: 36 }).notNull(),
    storeId: varchar('store_id', { length: 36 }).notNull(),
    bookedMilli: milli('booked_milli').notNull().default(0),
    countedMilli: milli('counted_milli').notNull().default(0),
    varianceMilli: milli('variance_milli').notNull().default(0),
    date: datetime('date').notNull(),
    docId: varchar('doc_id', { length: 36 }),
    ...timestamps,
  },
  (t) => ({ itemStoreIdx: index('count_item_store_idx').on(t.itemId, t.storeId) }),
);

export type StockBatch = typeof stockBatches.$inferSelect;
export type StockMovement = typeof stockMovements.$inferSelect;
export type StockCount = typeof stockCounts.$inferSelect;
