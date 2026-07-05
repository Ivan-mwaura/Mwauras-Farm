import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../db/client';
import { documentLinks, documents } from '../db/schema';
import { BadRequest, NotFound } from '../shared/errors/AppError';
import { uuid } from '../shared/utils/id';
import { writeAudit } from './posting';
import type { ActorContext } from './types';

export interface Application {
  paymentId: string;
  invoiceId: string;
  amountMinor: number;
}

/**
 * Internal reconciliation — match on-account payments to open invoices. This is
 * a pure sub-ledger settlement: it writes settlement links and advances each
 * invoice's settledMinor, but posts NO journal (both sides already sit on the BP
 * control account, so matching them nets to zero without new entries).
 */
export async function reconcile(applications: Application[], actor: ActorContext) {
  return db.transaction(async (tx) => {
    // Pre-compute how much each payment has already been allocated.
    const paymentIds = [...new Set(applications.map((a) => a.paymentId))];
    const links = await tx
      .select({ targetDocId: documentLinks.targetDocId, amt: sql<string>`coalesce(sum(${documentLinks.amountMinor}), 0)` })
      .from(documentLinks)
      .where(and(eq(documentLinks.kind, 'settlement'), inArray(documentLinks.targetDocId, paymentIds)))
      .groupBy(documentLinks.targetDocId);
    const allocated = new Map<string, number>(links.map((l) => [l.targetDocId, Number(l.amt)]));

    for (const app of applications) {
      const [payment] = await tx.select().from(documents).where(eq(documents.id, app.paymentId));
      const [invoice] = await tx.select().from(documents).where(eq(documents.id, app.invoiceId));
      if (!payment || !invoice) throw NotFound('Payment or invoice not found');
      if (payment.status === 'voided' || invoice.status === 'voided') throw BadRequest('Cannot reconcile a voided document');
      if (payment.partnerId !== invoice.partnerId) throw BadRequest('Payment and invoice belong to different partners');

      const invoiceOpen = invoice.totalMinor - invoice.settledMinor;
      if (app.amountMinor > invoiceOpen) throw BadRequest(`Amount ${app.amountMinor} exceeds the invoice's open balance ${invoiceOpen}`);
      const paymentLeft = payment.totalMinor - (allocated.get(payment.id) ?? 0);
      if (app.amountMinor > paymentLeft) throw BadRequest(`Amount ${app.amountMinor} exceeds the payment's unapplied balance ${paymentLeft}`);

      await tx.insert(documentLinks).values({
        id: uuid(),
        baseDocId: invoice.id,
        baseDocType: invoice.docType,
        targetDocId: payment.id,
        targetDocType: payment.docType,
        qtyMilli: 0,
        amountMinor: app.amountMinor,
        kind: 'settlement',
      });
      allocated.set(payment.id, (allocated.get(payment.id) ?? 0) + app.amountMinor);

      const settledMinor = invoice.settledMinor + app.amountMinor;
      const closed = invoice.totalMinor > 0 && settledMinor >= invoice.totalMinor;
      await tx.update(documents).set({ settledMinor, status: closed ? 'closed' : invoice.status }).where(eq(documents.id, invoice.id));
      await writeAudit(tx, actor, 'reconcile', invoice.id, `Applied ${app.amountMinor} from ${payment.number} to ${invoice.number}`);
    }
    return { ok: true, applied: applications.length };
  });
}
