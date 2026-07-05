import { datetime, int, mysqlTable, varchar } from 'drizzle-orm/mysql-core';
import { money, pk, timestamps } from './_shared';

/** Depreciating fixed assets (land/houses/equipment). */
export const fixedAssets = mysqlTable('fixed_asset', {
  id: pk(),
  name: varchar('name', { length: 160 }).notNull(),
  category: varchar('category', { length: 40 }).notNull().default('equipment'),
  costMinor: money('cost_minor').notNull().default(0),
  accumulatedDepnMinor: money('accumulated_depn_minor').notNull().default(0),
  bookValueMinor: money('book_value_minor').notNull().default(0),
  acquiredAt: datetime('acquired_at'),
  usefulLifeYears: int('useful_life_years').notNull().default(5),
  method: varchar('method', { length: 20 }).notNull().default('straight-line'), // straight-line|reducing-balance
  salvageMinor: money('salvage_minor').notNull().default(0),
  status: varchar('status', { length: 12 }).notNull().default('active'), // active|disposed
  ...timestamps,
});

/**
 * Biological asset register entries that aren't fully derived from cows/flocks
 * (e.g. orchards). The herd & flock carrying values are COMPUTED at read time.
 */
export const animalAssets = mysqlTable('animal_asset', {
  id: pk(),
  name: varchar('name', { length: 120 }).notNull(),
  kind: varchar('kind', { length: 12 }).notNull(), // flock|herd|orchard
  carryingMinor: money('carrying_minor').notNull().default(0),
  ...timestamps,
});

export type FixedAsset = typeof fixedAssets.$inferSelect;
export type AnimalAsset = typeof animalAssets.$inferSelect;
