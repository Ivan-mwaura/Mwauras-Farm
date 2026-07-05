import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import { db } from '../db/client';
import { businessPartners, documentLinks, documents } from '../db/schema';

export type AgingDirection = 'receivable' | 'payable';
export type AgingBucket = 'current' | '1-30' | '31-60' | '60+';

export interface AgingRow {
  partnerId: string;
  partnerName: string;
  buckets: Record<AgingBucket, number>;
  totalMinor: number;
}

const DAY = 86_400_000;

const TYPES: Record<AgingDirection, { invoice: string; payment: string }> = {
  receivable: { invoice: 'AR_INVOICE', payment: 'INCOMING_PAYMENT' },
  payable: { invoice: 'AP_INVOICE', payment: 'OUTGOING_PAYMENT' },
};

function bucketFor(dateMs: number): AgingBucket {
  const ageDays = Math.floor((Date.now() - dateMs) / DAY);
  if (ageDays <= 30) return 'current';
  if (ageDays <= 60) return '1-30';
  if (ageDays <= 90) return '31-60';
  return '60+';
}

const emptyBuckets = (): Record<AgingBucket, number> => ({ current: 0, '1-30': 0, '31-60': 0, '60+': 0 });

interface InvRow {
  id: string;
  partnerId: string | null;
  date: Date;
  totalMinor: number;
  settledMinor: number;
}

/** Open invoices (open = total − settled) of the given type, oldest first. */
async function loadInvoices(dir: AgingDirection, partnerId?: string): Promise<InvRow[]> {
  const where = [eq(documents.docType, TYPES[dir].invoice), ne(documents.status, 'voided')];
  if (partnerId) where.push(eq(documents.partnerId, partnerId));
  return db
    .select({ id: documents.id, partnerId: documents.partnerId, date: documents.date, totalMinor: documents.totalMinor, settledMinor: documents.settledMinor })
    .from(documents)
    .where(and(...where))
    .orderBy(asc(documents.date));
}

/**
 * Unapplied (on-account) payment credit per partner: each payment's amount minus
 * what it has allocated to invoices (settlement links). These floating credits
 * are applied against the oldest open invoices when aging.
 */
async function unappliedByPartner(dir: AgingDirection, partnerId?: string): Promise<Map<string, number>> {
  const where = [eq(documents.docType, TYPES[dir].payment), ne(documents.status, 'voided')];
  if (partnerId) where.push(eq(documents.partnerId, partnerId));
  const pays = await db.select({ id: documents.id, partnerId: documents.partnerId, totalMinor: documents.totalMinor }).from(documents).where(and(...where));
  if (pays.length === 0) return new Map();

  const links = await db
    .select({ targetDocId: documentLinks.targetDocId, amountMinor: documentLinks.amountMinor })
    .from(documentLinks)
    .where(and(eq(documentLinks.kind, 'settlement'), inArray(documentLinks.targetDocId, pays.map((p) => p.id))));
  const allocated = new Map<string, number>();
  for (const l of links) allocated.set(l.targetDocId, (allocated.get(l.targetDocId) ?? 0) + l.amountMinor);

  const out = new Map<string, number>();
  for (const p of pays) {
    if (!p.partnerId) continue;
    const unapplied = p.totalMinor - (allocated.get(p.id) ?? 0);
    if (unapplied > 0) out.set(p.partnerId, (out.get(p.partnerId) ?? 0) + unapplied);
  }
  return out;
}

function ageRows(invoices: InvRow[], unapplied: Map<string, number>, names: Map<string, string>): AgingRow[] {
  const byPartner = new Map<string, InvRow[]>();
  for (const inv of invoices) {
    if (!inv.partnerId) continue;
    const arr = byPartner.get(inv.partnerId) ?? [];
    arr.push(inv);
    byPartner.set(inv.partnerId, arr);
  }

  const out: AgingRow[] = [];
  for (const [partnerId, invs] of byPartner) {
    let credit = unapplied.get(partnerId) ?? 0; // on-account credits reduce oldest first
    const buckets = emptyBuckets();
    let total = 0;
    for (const inv of invs) {
      let open = inv.totalMinor - inv.settledMinor;
      if (open <= 0) continue;
      const applied = Math.min(credit, open);
      credit -= applied;
      open -= applied;
      if (open > 0) {
        buckets[bucketFor(+inv.date)] += open;
        total += open;
      }
    }
    if (total > 0) out.push({ partnerId, partnerName: names.get(partnerId) ?? partnerId, buckets, totalMinor: total });
  }
  return out.sort((a, b) => b.totalMinor - a.totalMinor);
}

async function partnerNames(): Promise<Map<string, string>> {
  const rows = await db.select({ id: businessPartners.id, name: businessPartners.name }).from(businessPartners);
  return new Map(rows.map((r) => [r.id, r.name]));
}

export const agingService = {
  async aging(direction: AgingDirection): Promise<AgingRow[]> {
    const [invoices, unapplied, names] = await Promise.all([loadInvoices(direction), unappliedByPartner(direction), partnerNames()]);
    return ageRows(invoices, unapplied, names);
  },

  async partnerAging(partnerId: string, direction: AgingDirection): Promise<AgingRow[]> {
    const [invoices, unapplied, names] = await Promise.all([loadInvoices(direction, partnerId), unappliedByPartner(direction, partnerId), partnerNames()]);
    return ageRows(invoices, unapplied, names);
  },
};
