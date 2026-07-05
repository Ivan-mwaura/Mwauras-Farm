import { boolean, index, mysqlTable, varchar } from 'drizzle-orm/mysql-core';
import { money, pk, timestamps } from './_shared';

/** Chart of accounts — the five families (asset/liability/equity/income/expense). */
export const accounts = mysqlTable(
  'account',
  {
    id: pk(),
    code: varchar('code', { length: 16 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    type: varchar('type', { length: 16 }).notNull(), // asset|liability|equity|income|expense
    isControl: boolean('is_control').notNull().default(false),
    ...timestamps,
  },
  (t) => ({ codeIdx: index('account_code_idx').on(t.code) }),
);

/** Customers & suppliers. balanceMinor is the running A/R (+) or A/P (-) total. */
export const businessPartners = mysqlTable(
  'business_partner',
  {
    id: pk(),
    name: varchar('name', { length: 160 }).notNull(),
    kind: varchar('kind', { length: 12 }).notNull().default('customer'), // customer|supplier|both
    phone: varchar('phone', { length: 40 }),
    email: varchar('email', { length: 160 }),
    balanceMinor: money('balance_minor').notNull().default(0),
    ...timestamps,
  },
  (t) => ({ kindIdx: index('partner_kind_idx').on(t.kind) }),
);

/** Cost centres / projects — each batch, the herd, each crop season. */
export const costCentres = mysqlTable(
  'cost_centre',
  {
    id: pk(),
    name: varchar('name', { length: 120 }).notNull(),
    code: varchar('code', { length: 48 }).notNull(),
    kind: varchar('kind', { length: 16 }).notNull().default('general'), // poultry|dairy|crops|general
    active: boolean('active').notNull().default(true),
    ...timestamps,
  },
  (t) => ({ kindIdx: index('cc_kind_idx').on(t.kind) }),
);

export type Account = typeof accounts.$inferSelect;
export type BusinessPartner = typeof businessPartners.$inferSelect;
export type CostCentre = typeof costCentres.$inferSelect;
