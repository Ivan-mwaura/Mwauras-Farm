import { sql } from 'drizzle-orm';
import { bigint, datetime, varchar } from 'drizzle-orm/mysql-core';

/**
 * Shared column builders so every table is consistent:
 *  - UUID primary key (varchar 36)
 *  - created_at / updated_at timestamps
 *  - money as bigint MINOR units; quantity as bigint MILLI units (never floats)
 */
export const pk = () => varchar('id', { length: 36 }).primaryKey();

export const timestamps = {
  createdAt: datetime('created_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: datetime('updated_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => new Date()),
};

/** Money in integer minor units (e.g. cents). */
export const money = (name: string) => bigint(name, { mode: 'number' });

/** Quantity scaled ×1000 (milli) for lossless UoM conversions. */
export const milli = (name: string) => bigint(name, { mode: 'number' });
