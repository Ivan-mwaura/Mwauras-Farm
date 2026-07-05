import { datetime, index, mysqlTable, varchar } from 'drizzle-orm/mysql-core';
import { money, pk, timestamps } from './_shared';

/** A balanced journal entry produced by posting a document (Σdr === Σcr). */
export const journalEntries = mysqlTable(
  'journal_entry',
  {
    id: pk(),
    docId: varchar('doc_id', { length: 36 }).notNull(),
    date: datetime('date').notNull(),
    memo: varchar('memo', { length: 255 }).notNull(),
    reversed: varchar('reversed', { length: 36 }), // id of the entry this reverses
    ...timestamps,
  },
  (t) => ({ docIdx: index('je_doc_idx').on(t.docId) }),
);

/**
 * Journal lines — the ledger is computed by aggregating these (so the trial
 * balance, account ledgers and partner sub-ledgers always reconcile by
 * construction: control account balance = sum of its partner sub-ledgers).
 */
export const journalLines = mysqlTable(
  'journal_line',
  {
    id: pk(),
    journalId: varchar('journal_id', { length: 36 }).notNull(),
    accountId: varchar('account_id', { length: 36 }).notNull(),
    accountCode: varchar('account_code', { length: 16 }).notNull(),
    accountName: varchar('account_name', { length: 120 }).notNull(),
    drMinor: money('dr_minor').notNull().default(0),
    crMinor: money('cr_minor').notNull().default(0),
    partnerId: varchar('partner_id', { length: 36 }),
    costCentreId: varchar('cost_centre_id', { length: 36 }),
    date: datetime('date').notNull(),
    ...timestamps,
  },
  (t) => ({
    journalIdx: index('jl_journal_idx').on(t.journalId),
    accountIdx: index('jl_account_idx').on(t.accountCode),
    partnerIdx: index('jl_partner_idx').on(t.partnerId),
  }),
);

export type JournalEntry = typeof journalEntries.$inferSelect;
export type JournalLine = typeof journalLines.$inferSelect;
