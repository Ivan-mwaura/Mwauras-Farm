import { boolean, datetime, index, int, json, mysqlTable, varchar } from 'drizzle-orm/mysql-core';
import { milli, money, pk, timestamps } from './_shared';

/* ----------------------------------------------------------------- poultry */

export const flocks = mysqlTable(
  'flock',
  {
    id: pk(),
    costCentreId: varchar('cost_centre_id', { length: 36 }).notNull(),
    storeId: varchar('store_id', { length: 36 }), // this flock's egg store (zero-value stock by count)
    name: varchar('name', { length: 120 }).notNull(),
    placedAt: datetime('placed_at').notNull(),
    chickCount: int('chick_count').notNull().default(0),
    aliveCount: int('alive_count').notNull().default(0),
    stage: varchar('stage', { length: 12 }).notNull().default('brooding'), // brooding|growing|laying|closed
    investedMinor: money('invested_minor').notNull().default(0),
    revenueMinor: money('revenue_minor').notNull().default(0),
    breakEvenWeek: int('break_even_week'),
    ...timestamps,
  },
  (t) => ({ ccIdx: index('flock_cc_idx').on(t.costCentreId) }),
);

export const eggRecords = mysqlTable(
  'egg_record',
  {
    id: pk(),
    flockId: varchar('flock_id', { length: 36 }).notNull(),
    date: datetime('date').notNull(),
    eggs: int('eggs').notNull().default(0),
    brokenEggs: int('broken_eggs').notNull().default(0),
    ...timestamps,
  },
  (t) => ({ flockIdx: index('egg_flock_idx').on(t.flockId) }),
);

export const mortalities = mysqlTable(
  'mortality',
  {
    id: pk(),
    flockId: varchar('flock_id', { length: 36 }).notNull(),
    date: datetime('date').notNull(),
    count: int('count').notNull().default(0),
    reason: varchar('reason', { length: 120 }),
    ...timestamps,
  },
  (t) => ({ flockIdx: index('mortality_flock_idx').on(t.flockId) }),
);

/* ------------------------------------------------------------------- dairy */

export const cows = mysqlTable(
  'cow',
  {
    id: pk(),
    costCentreId: varchar('cost_centre_id', { length: 36 }).notNull().default('cc-herd'),
    tag: varchar('tag', { length: 24 }).notNull(),
    name: varchar('name', { length: 80 }).notNull(),
    breed: varchar('breed', { length: 40 }),
    status: varchar('status', { length: 12 }).notNull().default('milking'), // milking|dry|pregnant|sold|heifer
    avgDailyLitresMilli: milli('avg_daily_litres_milli').notNull().default(0),
    rationId: varchar('ration_id', { length: 36 }),
    active: boolean('active').notNull().default(true),
    carryingMinor: money('carrying_minor').notNull().default(0),
    acquisitionType: varchar('acquisition_type', { length: 12 }).notNull().default('home-bred'),
    acquiredAt: datetime('acquired_at'),
    ...timestamps,
  },
  (t) => ({ statusIdx: index('cow_status_idx').on(t.status) }),
);

export const milkRecords = mysqlTable(
  'milk_record',
  {
    id: pk(),
    cowId: varchar('cow_id', { length: 36 }),
    date: datetime('date').notNull(),
    session: varchar('session', { length: 2 }).notNull(), // am|pm
    litresMilli: milli('litres_milli').notNull().default(0),
    ...timestamps,
  },
  (t) => ({ cowIdx: index('milk_cow_idx').on(t.cowId), dateIdx: index('milk_date_idx').on(t.date) }),
);

export const rationTemplates = mysqlTable('ration_template', {
  id: pk(),
  name: varchar('name', { length: 120 }).notNull(),
  category: varchar('category', { length: 16 }).notNull().default('milking'),
  lines: json('lines').$type<{ id: string; itemId: string; qtyMilli: number }[]>().notNull().default([]),
  ...timestamps,
});

/** Forage as a time-amortised deferred cost pool (re-spread on estimate change). */
export const silageBatches = mysqlTable('silage_batch', {
  id: pk(),
  name: varchar('name', { length: 160 }).notNull(),
  startDate: datetime('start_date').notNull(),
  totalCostMinor: money('total_cost_minor').notNull().default(0),
  periodDays: int('period_days').notNull().default(180),
  dailyRateMinor: money('daily_rate_minor').notNull().default(0),
  perSessionRateMinor: money('per_session_rate_minor').notNull().default(0),
  remainingCostMinor: money('remaining_cost_minor').notNull().default(0),
  endDate: datetime('end_date').notNull(),
  active: boolean('active').notNull().default(true),
  ...timestamps,
});

/* ------------------------------------------------------------------- crops */

export const cropSeasons = mysqlTable('crop_season', {
  id: pk(),
  costCentreId: varchar('cost_centre_id', { length: 36 }).notNull(),
  crop: varchar('crop', { length: 16 }).notNull(), // avocado|macadamia
  name: varchar('name', { length: 120 }).notNull(),
  year: int('year').notNull(),
  openedAt: datetime('opened_at').notNull(),
  closed: boolean('closed').notNull().default(false),
  costMinor: money('cost_minor').notNull().default(0),
  revenueMinor: money('revenue_minor').notNull().default(0),
  ...timestamps,
});

export type Flock = typeof flocks.$inferSelect;
export type Cow = typeof cows.$inferSelect;
export type SilageBatch = typeof silageBatches.$inferSelect;
export type RationTemplate = typeof rationTemplates.$inferSelect;
export type CropSeason = typeof cropSeasons.$inferSelect;
