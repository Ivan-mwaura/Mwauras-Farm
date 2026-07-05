import { datetime, index, mysqlTable, varchar } from 'drizzle-orm/mysql-core';
import { milli, money, pk, timestamps } from './_shared';

/** Document header — every business event (the 25 doc types) is a document. */
export const documents = mysqlTable(
  'document',
  {
    id: pk(),
    docType: varchar('doc_type', { length: 28 }).notNull(),
    number: varchar('number', { length: 32 }).notNull(),
    date: datetime('date').notNull(),
    partnerId: varchar('partner_id', { length: 36 }),
    costCentreId: varchar('cost_centre_id', { length: 36 }),
    storeId: varchar('store_id', { length: 36 }),
    status: varchar('status', { length: 12 }).notNull().default('posted'), // draft|posted|open|closed|voided
    totalMinor: money('total_minor').notNull().default(0),
    // How much of this document has been consumed/settled by successor documents
    // (GRPO received against a PO, payment applied to an invoice, …).
    settledMinor: money('settled_minor').notNull().default(0),
    memo: varchar('memo', { length: 255 }),
    ...timestamps,
  },
  (t) => ({
    typeDateIdx: index('doc_type_date_idx').on(t.docType, t.date),
    partnerIdx: index('doc_partner_idx').on(t.partnerId),
    numberIdx: index('doc_number_idx').on(t.number),
  }),
);

/** Document lines — one cost centre per line (the design's hard rule). */
export const documentLines = mysqlTable(
  'document_line',
  {
    id: pk(),
    documentId: varchar('document_id', { length: 36 }).notNull(),
    itemId: varchar('item_id', { length: 36 }),
    description: varchar('description', { length: 255 }),
    costCentreId: varchar('cost_centre_id', { length: 36 }),
    storeId: varchar('store_id', { length: 36 }),
    qtyMilli: milli('qty_milli').notNull().default(0),
    unitPriceMinor: money('unit_price_minor').notNull().default(0),
    amountMinor: money('amount_minor').notNull().default(0),
    ...timestamps,
  },
  (t) => ({ docIdx: index('line_doc_idx').on(t.documentId) }),
);

/** Payments (incoming/outgoing) against an invoice or a partner. */
export const payments = mysqlTable(
  'payment',
  {
    id: pk(),
    documentId: varchar('document_id', { length: 36 }),
    partnerId: varchar('partner_id', { length: 36 }).notNull(),
    date: datetime('date').notNull(),
    amountMinor: money('amount_minor').notNull(),
    method: varchar('method', { length: 12 }).notNull(), // cash|mpesa|bank
    direction: varchar('direction', { length: 12 }).notNull(), // incoming|outgoing
    ...timestamps,
  },
  (t) => ({ partnerIdx: index('payment_partner_idx').on(t.partnerId) }),
);

/**
 * Document Relationship Map — the SAP-style flow backbone. A link records that a
 * target document was created from (or settles) a base document: PO→GRPO→A/P,
 * invoice↔payment, etc. `kind` distinguishes logistics flow from financial
 * settlement; `amountMinor`/`qtyMilli` carry the portion consumed.
 */
export const documentLinks = mysqlTable(
  'document_link',
  {
    id: pk(),
    baseDocId: varchar('base_doc_id', { length: 36 }).notNull(),
    baseDocType: varchar('base_doc_type', { length: 28 }).notNull(),
    targetDocId: varchar('target_doc_id', { length: 36 }).notNull(),
    targetDocType: varchar('target_doc_type', { length: 28 }).notNull(),
    qtyMilli: milli('qty_milli').notNull().default(0),
    amountMinor: money('amount_minor').notNull().default(0),
    kind: varchar('kind', { length: 12 }).notNull().default('flow'), // flow|settlement
    ...timestamps,
  },
  (t) => ({ baseIdx: index('link_base_idx').on(t.baseDocId), targetIdx: index('link_target_idx').on(t.targetDocId) }),
);

export type Document = typeof documents.$inferSelect;
export type DocumentLine = typeof documentLines.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type DocumentLink = typeof documentLinks.$inferSelect;
