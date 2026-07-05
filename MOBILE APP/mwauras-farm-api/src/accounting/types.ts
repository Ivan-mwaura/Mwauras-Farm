/** A line on a document as the API receives it (the app's posted envelope). */
export interface DocumentLineInput {
  itemId?: string;
  description?: string;
  costCentreId?: string;
  storeId?: string;
  qtyMilli?: number;
  unitPriceMinor?: number;
  amountMinor?: number;
  // Journal-style line (manual journal): account + dr/cr instead of item/qty.
  accountId?: string;
  accountCode?: string;
  drMinor?: number;
  crMinor?: number;
}

/** The body POST /documents accepts (matches the app's `usePostDocument`). */
export interface DocumentInput {
  docType: string;
  numberPrefix?: string;
  number?: string;
  date: number | string;
  partnerId?: string;
  costCentreId?: string;
  storeId?: string;
  totalMinor?: number;
  memo?: string;
  status?: string;
  lines?: DocumentLineInput[];
  // Payment tender + invoice settlement terms
  method?: string; // cash|mpesa|bank — tender account for payments/auto-settlement
  term?: string; // cash|deposit|credit — how an invoice is settled on posting
  amountPaidMinor?: number; // deposit amount paid at invoice time
  // Enterprise-event fields (STOCK_TRANSFER / STOCK_AUDIT / CROP_SEASON / MORTALITY / egg PROD_RECEIPT)
  toStoreId?: string; // STOCK_TRANSFER destination
  crop?: string; // CROP_SEASON
  year?: number; // CROP_SEASON
  name?: string; // CROP_SEASON name
  flockId?: string; // MORTALITY / egg collection
  count?: number; // MORTALITY birds
  reason?: string; // MORTALITY reason
  eggs?: number; // egg collection
  brokenEggs?: number; // egg collection
  // Document Relationship Map — base documents this one is created from / settles.
  baseLinks?: DocumentBaseLink[];
}

/** A link to a base document (copy-from / settlement). */
export interface DocumentBaseLink {
  baseDocId: string;
  amountMinor?: number;
  qtyMilli?: number;
  kind?: 'flow' | 'settlement';
}

/** One side of a journal, resolved by GL determination. */
export interface GlEntry {
  accountCode: string;
  drMinor: number;
  crMinor: number;
  partnerId?: string;
  costCentreId?: string;
}

export interface ActorContext {
  sub?: string;
  name?: string;
}
