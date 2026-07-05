import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { db } from '../../db/client';
import { businessPartners, costCentres, documents } from '../../db/schema';
import { NotFound } from '../../shared/errors/AppError';
import { agingService } from '../../accounting/aging';
import { partnerBalanceDelta } from '../../accounting/glDetermination';

/**
 * Read access to the master data the accounting core references, plus partner
 * statements & aging (open-item, computed from posted documents).
 */
export const coreService = {
  partners(kind?: string) {
    if (kind === 'customer') return db.select().from(businessPartners).where(sql`${businessPartners.kind} <> 'supplier'`);
    if (kind === 'supplier') return db.select().from(businessPartners).where(sql`${businessPartners.kind} <> 'customer'`);
    return db.select().from(businessPartners).orderBy(businessPartners.name);
  },

  async partner(id: string) {
    const [p] = await db.select().from(businessPartners).where(eq(businessPartners.id, id));
    if (!p) throw NotFound('Partner not found');
    return p;
  },

  /** Statement: every document for the partner with a running balance. */
  async partnerStatement(id: string) {
    const rows = await db.select().from(documents).where(eq(documents.partnerId, id)).orderBy(asc(documents.date));
    let running = 0;
    return rows.map((d) => {
      running += partnerBalanceDelta(d.docType, d.totalMinor);
      return { ...d, runningMinor: running };
    });
  },

  /** Aging for one partner (direction by partner kind). */
  async partnerAging(id: string) {
    const p = await coreService.partner(id);
    const direction = p.kind === 'supplier' ? 'payable' : 'receivable';
    return agingService.partnerAging(id, direction);
  },

  /**
   * Open items for a partner — invoices with an outstanding balance, for the
   * payment/reconciliation picker. Direction defaults to the partner's kind.
   */
  async openItems(id: string, direction?: 'receivable' | 'payable') {
    const p = await coreService.partner(id);
    const dir = direction ?? (p.kind === 'supplier' ? 'payable' : 'receivable');
    const invoiceType = dir === 'payable' ? 'AP_INVOICE' : 'AR_INVOICE';
    const rows = await db
      .select({ id: documents.id, number: documents.number, date: documents.date, totalMinor: documents.totalMinor, settledMinor: documents.settledMinor, status: documents.status })
      .from(documents)
      .where(and(eq(documents.partnerId, id), eq(documents.docType, invoiceType), ne(documents.status, 'voided')))
      .orderBy(asc(documents.date));
    return rows.map((r) => ({ ...r, openMinor: r.totalMinor - r.settledMinor })).filter((r) => r.openMinor > 0);
  },

  costCentres(kind?: string) {
    return db
      .select()
      .from(costCentres)
      .where(kind ? eq(costCentres.kind, kind) : undefined)
      .orderBy(costCentres.code);
  },
};
