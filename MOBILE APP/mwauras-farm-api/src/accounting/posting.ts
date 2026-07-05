import { and, eq, inArray, like, sql } from 'drizzle-orm';
import { db } from '../db/client';
import { accounts, auditLog, businessPartners, documentLines, documentLinks, documents, items, journalEntries, journalLines, stockBatches, stockMovements } from '../db/schema';
import { BadRequest, Conflict, NotFound } from '../shared/errors/AppError';
import { uuid } from '../shared/utils/id';
import { glDetermination, partnerBalanceDelta, prefixFor, tenderAccount } from './glDetermination';
import { issueStock, receiveStock } from './fifo';
import { runDepreciation } from './depreciation';
import { assertPeriodOpen, setLockDate } from './periods';
import { assertFlowAllowed } from './flowSettings';
import { applyMortality, applyStockAudit, applyStockTransfer, openCropSeason, recordEggCollection } from './docEffects';
import type { ActorContext, DocumentBaseLink, DocumentInput, GlEntry } from './types';

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const toDate = (v: number | string): Date => (typeof v === 'number' ? new Date(v) : new Date(v));

/** Σdr must equal Σcr — otherwise the whole post is rolled back. */
function assertBalanced(entries: GlEntry[]): void {
  const dr = entries.reduce((s, e) => s + e.drMinor, 0);
  const cr = entries.reduce((s, e) => s + e.crMinor, 0);
  if (dr !== cr) throw BadRequest(`Journal does not balance (Dr ${dr} ≠ Cr ${cr})`);
}

function computeTotal(input: DocumentInput): number {
  // For documents with priced item lines (invoices, GRPO), the LINES are the
  // source of truth — never trust a stray totalMinor of 0 from the client.
  const lineSum = (input.lines ?? [])
    .filter((l) => !l.accountCode && (l.itemId || l.description))
    .reduce((s, l) => s + (l.amountMinor ?? Math.round(((l.qtyMilli ?? 0) / 1000) * (l.unitPriceMinor ?? 0))), 0);
  if (lineSum > 0) return lineSum;
  return typeof input.totalMinor === 'number' ? input.totalMinor : 0;
}

export async function nextNumber(tx: Tx, prefix: string): Promise<string> {
  const [row] = await tx
    .select({ c: sql<number>`count(*)` })
    .from(documents)
    .where(like(documents.number, `${prefix}-%`));
  const seq = Number(row?.c ?? 0) + 1;
  return `${prefix}-${String(seq).padStart(4, '0')}`;
}

async function resolveAccounts(tx: Tx, codes: string[]) {
  if (codes.length === 0) return new Map<string, { id: string; name: string }>();
  const rows = await tx
    .select({ id: accounts.id, code: accounts.code, name: accounts.name })
    .from(accounts)
    .where(inArray(accounts.code, codes));
  return new Map(rows.map((r) => [r.code, { id: r.id, name: r.name }]));
}

export async function buildJournal(tx: Tx, docId: string, number: string, memo: string | undefined, date: Date, entries: GlEntry[]) {
  if (entries.length === 0) return null;
  assertBalanced(entries);
  const accMap = await resolveAccounts(tx, [...new Set(entries.map((e) => e.accountCode))]);

  const jeId = uuid();
  await tx.insert(journalEntries).values({ id: jeId, docId, date, memo: `${number} — ${memo ?? ''}`.trim() });

  const lineRows = entries.map((e) => {
    const acc = accMap.get(e.accountCode);
    return {
      id: uuid(),
      journalId: jeId,
      accountId: acc?.id ?? e.accountCode,
      accountCode: e.accountCode,
      accountName: acc?.name ?? e.accountCode,
      drMinor: e.drMinor,
      crMinor: e.crMinor,
      partnerId: e.partnerId ?? null,
      costCentreId: e.costCentreId ?? null,
      date,
    };
  });
  await tx.insert(journalLines).values(lineRows);
  return { id: jeId, docId, date: date.toISOString(), memo: `${number} — ${memo ?? ''}`.trim(), lines: lineRows };
}

async function bumpPartnerBalance(tx: Tx, partnerId: string | undefined, docType: string, total: number) {
  const delta = partnerBalanceDelta(docType, total);
  if (!partnerId || delta === 0) return;
  await tx
    .update(businessPartners)
    .set({ balanceMinor: sql`${businessPartners.balanceMinor} + ${delta}` })
    .where(eq(businessPartners.id, partnerId));
}

export async function writeAudit(tx: Tx, actor: ActorContext, action: string, entityId: string, summary: string) {
  await tx.insert(auditLog).values({
    id: uuid(),
    actorId: actor.sub ?? null,
    actor: actor.name ?? 'system',
    action,
    entity: 'document',
    entityId,
    summary,
  });
}

/**
 * Records document-relationship links to base documents and advances each base's
 * settlement — closing it once fully consumed (received/paid). Runs inside the
 * posting transaction so links and status move atomically with the journal.
 */
async function linkBaseDocuments(tx: Tx, targetDocId: string, targetDocType: string, links: DocumentBaseLink[], fallbackAmount: number): Promise<void> {
  for (const link of links) {
    const [base] = await tx.select().from(documents).where(eq(documents.id, link.baseDocId));
    if (!base || base.status === 'voided') continue;
    const amountMinor = link.amountMinor ?? fallbackAmount;
    await tx.insert(documentLinks).values({
      id: uuid(),
      baseDocId: base.id,
      baseDocType: base.docType,
      targetDocId,
      targetDocType,
      qtyMilli: link.qtyMilli ?? 0,
      amountMinor,
      kind: link.kind ?? 'flow',
    });
    const settledMinor = base.settledMinor + amountMinor;
    const closed = base.totalMinor > 0 && settledMinor >= base.totalMinor;
    await tx.update(documents).set({ settledMinor, status: closed ? 'closed' : base.status }).where(eq(documents.id, base.id));
  }
}

/**
 * Cash/deposit invoice auto-settlement — a cash sale/purchase posts the matching
 * payment (to the tender's account) and settles itself, so a cash sale nets
 * Dr Cash / Cr Sales; a deposit settles the paid part, the rest stays open;
 * credit posts the invoice only. Runs in the SAME transaction (atomic).
 */
async function autoSettleInvoice(
  tx: Tx,
  invoice: { id: string; number: string; docType: string; partnerId: string | null; totalMinor: number; date: Date },
  input: DocumentInput,
  actor: ActorContext,
): Promise<void> {
  if (input.term !== 'cash' && input.term !== 'deposit') return;
  const amount = input.term === 'cash' ? invoice.totalMinor : input.amountPaidMinor ?? 0;
  if (amount <= 0 || !invoice.partnerId) return;

  const isAR = invoice.docType === 'AR_INVOICE';
  const payType = isAR ? 'INCOMING_PAYMENT' : 'OUTGOING_PAYMENT';
  const tender = tenderAccount(input.method);
  const payId = uuid();
  const number = await nextNumber(tx, isAR ? 'RCT' : 'PAY');

  await tx.insert(documents).values({
    id: payId,
    docType: payType,
    number,
    date: invoice.date,
    partnerId: invoice.partnerId,
    status: 'posted',
    totalMinor: amount,
    memo: `Auto ${isAR ? 'receipt' : 'payment'} for ${invoice.number} (${input.method ?? 'cash'})`,
  });

  const entries: GlEntry[] = isAR
    ? [
        { accountCode: tender, drMinor: amount, crMinor: 0 },
        { accountCode: '1100', drMinor: 0, crMinor: amount, partnerId: invoice.partnerId },
      ]
    : [
        { accountCode: '2000', drMinor: amount, crMinor: 0, partnerId: invoice.partnerId },
        { accountCode: tender, drMinor: 0, crMinor: amount },
      ];
  await buildJournal(tx, payId, number, `Settle ${invoice.number}`, invoice.date, entries);
  await bumpPartnerBalance(tx, invoice.partnerId, payType, amount);
  await linkBaseDocuments(tx, payId, payType, [{ baseDocId: invoice.id, amountMinor: amount, kind: 'settlement' }], amount);
  await writeAudit(tx, actor, 'post', payId, `Auto ${number} settling ${invoice.number}`);
}

/**
 * THE POSTING PIPELINE. Validates, determines the GL accounts, builds a balanced
 * journal, updates the partner sub-ledger, and writes the audit entry — all
 * inside ONE transaction. Any failure rolls the whole thing back.
 */
export async function postDocument(input: DocumentInput, actor: ActorContext) {
  const date = toDate(input.date);
  const total = computeTotal(input);
  const isPeriodClose = input.docType === 'PERIOD_CLOSE';

  // Closed periods are immutable — except the PERIOD_CLOSE document itself.
  if (!isPeriodClose) await assertPeriodOpen(date);
  // Document-flow rules (must come from a PO/GRPO/order, payment discipline).
  if (input.status !== 'draft') await assertFlowAllowed(input);

  return db.transaction(async (tx) => {
    const docId = uuid();
    const number = input.number ?? (await nextNumber(tx, input.numberPrefix ?? prefixFor(input.docType)));
    const status = input.status === 'draft' ? 'draft' : 'posted';

    await tx.insert(documents).values({
      id: docId,
      docType: input.docType,
      number,
      date,
      partnerId: input.partnerId ?? null,
      costCentreId: input.costCentreId ?? null,
      storeId: input.storeId ?? null,
      status,
      totalMinor: total,
      memo: input.memo ?? null,
    });

    // Item lines (skip journal-style lines which carry accountCode instead).
    const itemLines = (input.lines ?? []).filter((l) => !l.accountCode && (l.itemId || l.description));
    if (itemLines.length > 0) {
      await tx.insert(documentLines).values(
        itemLines.map((l) => ({
          id: uuid(),
          documentId: docId,
          itemId: l.itemId ?? null,
          description: l.description ?? null,
          costCentreId: l.costCentreId ?? null,
          storeId: l.storeId ?? null,
          qtyMilli: l.qtyMilli ?? 0,
          unitPriceMinor: l.unitPriceMinor ?? 0,
          amountMinor: l.amountMinor ?? Math.round(((l.qtyMilli ?? 0) / 1000) * (l.unitPriceMinor ?? 0)),
        })),
      );
    }

    // Inventory & enterprise effects. GRPO receives cost layers; GOODS_ISSUE
    // consumes them oldest-first; several docTypes carry their own journal
    // entries (customEntries) and bypass GL determination.
    let journalTotal = total;
    let customEntries: GlEntry[] | null = null;
    let cogsEntries: GlEntry[] = [];
    if (status === 'posted') {
      if (input.docType === 'GRPO') {
        let i = 0;
        for (const l of itemLines) {
          const storeId = l.storeId ?? input.storeId;
          if (l.itemId && storeId) {
            await receiveStock(tx, { itemId: l.itemId, storeId, qtyMilli: l.qtyMilli ?? 0, unitCostMinor: l.unitPriceMinor ?? 0, number: `${number}-B${++i}`, docId, date });
          }
        }
      } else if (input.docType === 'GOODS_ISSUE') {
        let cost = 0;
        for (const l of itemLines) {
          const storeId = l.storeId ?? input.storeId;
          if (l.itemId && storeId) cost += await issueStock(tx, { itemId: l.itemId, storeId, qtyMilli: l.qtyMilli ?? 0, docId });
        }
        journalTotal = cost;
        if (cost !== total) await tx.update(documents).set({ totalMinor: cost }).where(eq(documents.id, docId));
      } else if (input.docType === 'DEPRECIATION_RUN') {
        const depn = await runDepreciation(tx, date);
        journalTotal = depn;
        if (depn !== total) await tx.update(documents).set({ totalMinor: depn }).where(eq(documents.id, docId));
      } else if (input.docType === 'STOCK_TRANSFER') {
        await applyStockTransfer(tx, input, docId, number, date);
        customEntries = []; // internal move — no journal
      } else if (input.docType === 'STOCK_AUDIT') {
        const r = await applyStockAudit(tx, input, docId, number, date);
        journalTotal = r.total;
        customEntries = r.entries;
        if (r.total !== total) await tx.update(documents).set({ totalMinor: r.total }).where(eq(documents.id, docId));
      } else if (input.docType === 'CROP_SEASON') {
        await openCropSeason(tx, input, docId, date);
        customEntries = [];
      } else if (input.docType === 'MORTALITY') {
        await applyMortality(tx, input, docId, date);
        customEntries = [];
      } else if (input.docType === 'PROD_RECEIPT' && (input.eggs != null || input.flockId)) {
        await recordEggCollection(tx, input, docId, date);
      } else if (input.docType === 'AR_INVOICE') {
        // Selling a stock-tracked item reduces its store's stock (FIFO). Cost of
        // sales posts only if the stock carries a value (eggs are 0-value → count
        // reduces, no COGS entry; produced/purchased items with cost post COGS).
        let cogs = 0;
        for (const l of itemLines) {
          const storeId = l.storeId ?? input.storeId;
          if (l.itemId && storeId) {
            const [item] = await tx.select({ tb: items.trackBatches }).from(items).where(eq(items.id, l.itemId));
            if (item?.tb) cogs += await issueStock(tx, { itemId: l.itemId, storeId, qtyMilli: l.qtyMilli ?? 0, docId });
          }
        }
        if (cogs > 0) {
          cogsEntries = [
            { accountCode: '5000', drMinor: cogs, crMinor: 0, costCentreId: input.costCentreId },
            { accountCode: '1200', drMinor: 0, crMinor: cogs },
          ];
        }
      }
    }

    const baseEntries = customEntries ?? (status === 'posted' ? await glDetermination(input, journalTotal) : []);
    const entries = [...baseEntries, ...cogsEntries];
    const journal = entries.length > 0 ? await buildJournal(tx, docId, number, input.memo, date, entries) : null;

    if (status === 'posted') await bumpPartnerBalance(tx, input.partnerId, input.docType, journalTotal);

    // Document Relationship Map — link to base documents and advance their
    // settlement (a GRPO consumes its PO, a payment settles its invoice, …).
    if (status !== 'draft' && input.baseLinks?.length) {
      await linkBaseDocuments(tx, docId, input.docType, input.baseLinks, journalTotal || total);
    }

    // Cash/deposit invoices auto-post their settling payment (atomic, same tx).
    if (status === 'posted' && (input.docType === 'AR_INVOICE' || input.docType === 'AP_INVOICE')) {
      await autoSettleInvoice(tx, { id: docId, number, docType: input.docType, partnerId: input.partnerId ?? null, totalMinor: journalTotal || total, date }, input, actor);
    }

    // Period close locks the books at this document's date (no journal).
    if (isPeriodClose) {
      await setLockDate(date, tx);
      await writeAudit(tx, actor, 'close', docId, `Closed period through ${date.toISOString().slice(0, 10)} (${number})`);
    } else {
      await writeAudit(tx, actor, 'post', docId, `Posted ${number} — ${input.memo ?? input.docType}`);
    }

    const [document] = await tx.select().from(documents).where(eq(documents.id, docId));
    return { document, journal };
  });
}

/** Reverses every stock movement a document made (removes received stock, returns issued stock). */
async function reverseStockForDoc(tx: Tx, docId: string): Promise<void> {
  const movs = await tx.select().from(stockMovements).where(eq(stockMovements.docId, docId));
  for (const m of movs) {
    if (m.direction === 'in' && m.batchId) {
      await tx.update(stockBatches).set({ qtyMilli: sql`GREATEST(0, ${stockBatches.qtyMilli} - ${m.qtyMilli})` }).where(eq(stockBatches.id, m.batchId));
      await tx.insert(stockMovements).values({ id: uuid(), itemId: m.itemId, storeId: m.storeId, batchId: m.batchId, qtyMilli: m.qtyMilli, direction: 'out', unitCostMinor: m.unitCostMinor, docId });
    } else if (m.direction === 'out') {
      if (m.batchId) {
        await tx.update(stockBatches).set({ qtyMilli: sql`${stockBatches.qtyMilli} + ${m.qtyMilli}` }).where(eq(stockBatches.id, m.batchId));
      } else {
        await tx.insert(stockBatches).values({ id: uuid(), itemId: m.itemId, storeId: m.storeId, number: `REV-${docId.slice(0, 6)}`, qtyMilli: m.qtyMilli, receivedQtyMilli: m.qtyMilli, unitCostMinor: m.unitCostMinor, receivedAt: new Date() });
      }
      await tx.insert(stockMovements).values({ id: uuid(), itemId: m.itemId, storeId: m.storeId, batchId: m.batchId, qtyMilli: m.qtyMilli, direction: 'in', unitCostMinor: m.unitCostMinor, docId });
    }
  }
}

/** Re-opens the base documents this one consumed/settled, and drops those links. */
async function reopenConsumedBases(tx: Tx, docId: string): Promise<void> {
  const asTarget = await tx.select().from(documentLinks).where(eq(documentLinks.targetDocId, docId));
  for (const l of asTarget) {
    const [base] = await tx.select().from(documents).where(eq(documents.id, l.baseDocId));
    if (base) {
      const settled = Math.max(0, base.settledMinor - l.amountMinor);
      const reopen = base.status === 'closed' && settled < base.totalMinor;
      await tx.update(documents).set({ settledMinor: settled, status: reopen ? 'posted' : base.status }).where(eq(documents.id, base.id));
    }
    await tx.delete(documentLinks).where(eq(documentLinks.id, l.id));
  }
}

/**
 * Reverses a posted document — a TRUE inverse. Blocks if a successor still exists
 * (reverse it first), then reverses the journal, partner balance, stock, and
 * re-opens whatever base documents this one had consumed. Never deletes.
 */
export async function voidDocument(id: string, actor: ActorContext) {
  return db.transaction(async (tx) => {
    const [doc] = await tx.select().from(documents).where(eq(documents.id, id));
    if (!doc) throw NotFound('Document not found');
    if (doc.status === 'voided') throw Conflict('Document is already voided');
    await assertPeriodOpen(doc.date, tx); // can't reverse into a closed period

    // Cascade guard: a document consumed by a later one can't be reversed first.
    const successors = await tx.select().from(documentLinks).where(eq(documentLinks.baseDocId, id));
    for (const l of successors) {
      const [t] = await tx.select({ number: documents.number, status: documents.status }).from(documents).where(eq(documents.id, l.targetDocId));
      if (t && t.status !== 'voided') throw Conflict(`Reverse ${t.number} first — it was created from this document.`);
    }

    const [entry] = await tx.select().from(journalEntries).where(eq(journalEntries.docId, id));
    if (entry) {
      const lines = await tx.select().from(journalLines).where(eq(journalLines.journalId, entry.id));
      const revId = uuid();
      await tx.insert(journalEntries).values({ id: revId, docId: id, date: new Date(), memo: `Reversal of ${doc.number}`, reversed: entry.id });
      await tx.insert(journalLines).values(
        lines.map((l) => ({
          id: uuid(),
          journalId: revId,
          accountId: l.accountId,
          accountCode: l.accountCode,
          accountName: l.accountName,
          drMinor: l.crMinor, // swap
          crMinor: l.drMinor,
          partnerId: l.partnerId,
          costCentreId: l.costCentreId,
          date: new Date(),
        })),
      );
    }

    // Reverse the partner balance movement.
    await bumpPartnerBalance(tx, doc.partnerId ?? undefined, doc.docType, -doc.totalMinor);
    // Reverse stock effects (remove received / return issued) and re-open bases.
    await reverseStockForDoc(tx, id);
    await reopenConsumedBases(tx, id);

    await tx.update(documents).set({ status: 'voided' }).where(eq(documents.id, id));
    await writeAudit(tx, actor, 'void', id, `Voided ${doc.number}`);

    const [updated] = await tx.select().from(documents).where(eq(documents.id, id));
    return updated;
  });
}

/**
 * Posts a payment (incoming/outgoing) as its own document + journal. Any
 * `allocations` settle specific open invoices (SAP-style open-item matching);
 * the unallocated remainder sits as an on-account credit for the partner.
 */
export async function postPayment(
  body: {
    partnerId: string;
    date: number | string;
    amountMinor: number;
    method: string;
    direction: 'incoming' | 'outgoing';
    documentId?: string;
    allocations?: { invoiceId: string; amountMinor: number }[];
  },
  actor: ActorContext,
) {
  const docType = body.direction === 'outgoing' ? 'OUTGOING_PAYMENT' : 'INCOMING_PAYMENT';
  const baseLinks: DocumentBaseLink[] = (body.allocations ?? [])
    .filter((a) => a.invoiceId && a.amountMinor > 0)
    .map((a) => ({ baseDocId: a.invoiceId, amountMinor: a.amountMinor, kind: 'settlement' as const }));
  return postDocument(
    {
      docType,
      numberPrefix: docType === 'OUTGOING_PAYMENT' ? 'PAY' : 'RCT',
      date: body.date,
      partnerId: body.partnerId,
      totalMinor: body.amountMinor,
      method: body.method,
      memo: `${body.direction === 'outgoing' ? 'Paid supplier' : 'Received payment'} (${body.method})`,
      baseLinks: baseLinks.length ? baseLinks : undefined,
    },
    actor,
  );
}

// Re-export for the documents service.
export { and, eq };
