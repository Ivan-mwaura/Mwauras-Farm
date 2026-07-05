import { and, desc, eq, gte, inArray, lte, or } from 'drizzle-orm';
import { db } from '../../db/client';
import { documentLines, documentLinks, documents, journalEntries, journalLines } from '../../db/schema';
import { NotFound } from '../../shared/errors/AppError';
import { postDocument, postPayment, voidDocument } from '../../accounting/posting';
import type { ActorContext, DocumentInput } from '../../accounting/types';
import type { PaymentInputBody } from './documents.schema';

interface ListFilter {
  type?: string;
  from?: string;
  to?: string;
  limit?: number;
}

export const documentsService = {
  create: (input: DocumentInput, actor: ActorContext) => postDocument(input, actor),

  void: (id: string, actor: ActorContext) => voidDocument(id, actor),

  createPayment: (body: PaymentInputBody, actor: ActorContext) =>
    postPayment({ ...body, direction: body.direction ?? 'incoming' }, actor),

  async list(filter: ListFilter) {
    const where = [];
    if (filter.type) where.push(eq(documents.docType, filter.type));
    if (filter.from) where.push(gte(documents.date, new Date(filter.from)));
    if (filter.to) where.push(lte(documents.date, new Date(filter.to)));
    return db
      .select()
      .from(documents)
      .where(where.length ? and(...where) : undefined)
      .orderBy(desc(documents.date))
      .limit(filter.limit ?? 200);
  },

  /** Full document: header + lines + its balanced journal (with lines). */
  async getById(id: string) {
    const [document] = await db.select().from(documents).where(eq(documents.id, id));
    if (!document) throw NotFound('Document not found');

    const lines = await db.select().from(documentLines).where(eq(documentLines.documentId, id));
    const entries = await db.select().from(journalEntries).where(eq(journalEntries.docId, id));
    const withLines = await Promise.all(
      entries.map(async (e) => ({
        ...e,
        lines: await db.select().from(journalLines).where(eq(journalLines.journalId, e.id)),
      })),
    );
    // FarmDocument.journal is a single JournalEntry — return the original posting
    // (a voided doc also has a reversal entry; its full detail lives under /journals).
    const journal = withLines.find((e) => !e.reversed) ?? withLines[0] ?? null;

    return { ...document, lines, journal };
  },

  /** Document Relationship Map — the connected graph of linked documents (both directions). */
  async flow(id: string) {
    const seen = new Set<string>([id]);
    const queue: string[] = [id];
    const linkMap = new Map<string, typeof documentLinks.$inferSelect>();
    while (queue.length) {
      const cur = queue.shift()!;
      const links = await db.select().from(documentLinks).where(or(eq(documentLinks.baseDocId, cur), eq(documentLinks.targetDocId, cur)));
      for (const l of links) {
        linkMap.set(l.id, l);
        for (const nid of [l.baseDocId, l.targetDocId]) if (!seen.has(nid)) { seen.add(nid); queue.push(nid); }
      }
    }
    const ids = [...seen];
    const nodes = await db
      .select({ id: documents.id, docType: documents.docType, number: documents.number, date: documents.date, status: documents.status, totalMinor: documents.totalMinor, settledMinor: documents.settledMinor, partnerId: documents.partnerId })
      .from(documents)
      .where(inArray(documents.id, ids));
    const links = [...linkMap.values()].map((l) => ({ baseDocId: l.baseDocId, baseDocType: l.baseDocType, targetDocId: l.targetDocId, targetDocType: l.targetDocType, kind: l.kind, amountMinor: l.amountMinor }));
    return { rootId: id, nodes, links };
  },
};
