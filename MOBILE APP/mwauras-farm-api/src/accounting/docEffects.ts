import { and, desc, eq, sql } from 'drizzle-orm';
import { costCentres, cropSeasons, documents, eggRecords, flocks, mortalities, stockBatches, stockCounts } from '../db/schema';
import { BadRequest } from '../shared/errors/AppError';
import { uuid } from '../shared/utils/id';
import { issueStock, receiveStock } from './fifo';
import type { DocumentInput, GlEntry } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Tx = any;

const code = (s: string) => String(s).toUpperCase().replace(/\s+/g, '-').slice(0, 48);

/** STOCK_TRANSFER — move stock between stores, preserving FIFO cost (internal, no P&L). */
export async function applyStockTransfer(tx: Tx, input: DocumentInput, docId: string, number: string, date: Date): Promise<void> {
  const from = input.storeId;
  const to = input.toStoreId;
  if (!from || !to) throw BadRequest('Stock transfer needs storeId (from) and toStoreId (to)');
  if (from === to) throw BadRequest('Source and destination stores must differ');
  let i = 0;
  for (const l of input.lines ?? []) {
    if (!l.itemId || !l.qtyMilli) continue;
    const cost = await issueStock(tx, { itemId: l.itemId, storeId: from, qtyMilli: l.qtyMilli, docId });
    const unitCost = l.qtyMilli > 0 ? Math.round(cost / (l.qtyMilli / 1000)) : 0;
    await receiveStock(tx, { itemId: l.itemId, storeId: to, qtyMilli: l.qtyMilli, unitCostMinor: unitCost, number: `${number}-T${++i}`, docId, date });
  }
}

/**
 * STOCK_AUDIT — reconcile on-hand to the physical count. Records the booked/counted
 * variance, adjusts stock to match reality, and posts the difference to stock
 * variance (shrinkage: Dr 6050 / Cr inventory; gain: Dr inventory / Cr 6050).
 */
export async function applyStockAudit(tx: Tx, input: DocumentInput, docId: string, number: string, date: Date): Promise<{ total: number; entries: GlEntry[] }> {
  const entries: GlEntry[] = [];
  let total = 0;

  for (const l of input.lines ?? []) {
    const store = l.storeId ?? input.storeId;
    if (!l.itemId || !store) continue;
    const counted = l.qtyMilli ?? 0;

    const [row] = await tx
      .select({ b: sql<string>`coalesce(sum(${stockBatches.qtyMilli}), 0)` })
      .from(stockBatches)
      .where(and(eq(stockBatches.itemId, l.itemId), eq(stockBatches.storeId, store)));
    const booked = Number(row?.b ?? 0);
    const variance = counted - booked;

    await tx.insert(stockCounts).values({ id: uuid(), itemId: l.itemId, storeId: store, bookedMilli: booked, countedMilli: counted, varianceMilli: variance, date, docId });

    if (variance < 0) {
      const cost = await issueStock(tx, { itemId: l.itemId, storeId: store, qtyMilli: -variance, docId });
      if (cost > 0) {
        total += cost;
        entries.push({ accountCode: '6050', drMinor: cost, crMinor: 0 }, { accountCode: '1200', drMinor: 0, crMinor: cost });
      }
    } else if (variance > 0) {
      const [latest] = await tx
        .select({ c: stockBatches.unitCostMinor })
        .from(stockBatches)
        .where(and(eq(stockBatches.itemId, l.itemId), eq(stockBatches.storeId, store)))
        .orderBy(desc(stockBatches.receivedAt))
        .limit(1);
      const unitCost = latest?.c ?? 0;
      await receiveStock(tx, { itemId: l.itemId, storeId: store, qtyMilli: variance, unitCostMinor: unitCost, number: `${number}-A`, docId, date });
      const gain = Math.round((variance / 1000) * unitCost);
      if (gain > 0) {
        total += gain;
        entries.push({ accountCode: '1200', drMinor: gain, crMinor: 0 }, { accountCode: '6050', drMinor: 0, crMinor: gain });
      }
    }
  }
  return { total, entries };
}

/** CROP_SEASON — open a season: create its cost centre + crop_season record. */
export async function openCropSeason(tx: Tx, input: DocumentInput, docId: string, date: Date): Promise<void> {
  const crop = input.crop ?? 'avocado';
  const year = input.year ?? date.getFullYear();
  const name = input.name ?? `${crop} ${year}`;
  const ccId = uuid();
  await tx.insert(costCentres).values({ id: ccId, name, code: code(name), kind: 'crops', active: true });
  await tx.insert(cropSeasons).values({ id: uuid(), costCentreId: ccId, crop, name, year, openedAt: date, closed: false, costMinor: 0, revenueMinor: 0 });
  await tx.update(documents).set({ costCentreId: ccId }).where(eq(documents.id, docId));
}

/** MORTALITY — reduce the flock's live count and record the loss. */
export async function applyMortality(tx: Tx, input: DocumentInput, docId: string, date: Date): Promise<void> {
  const flockId = input.flockId ?? input.costCentreId;
  const count = input.count ?? 0;
  if (!flockId) return;
  const [flock] = await tx.select().from(flocks).where(eq(flocks.id, flockId));
  if (!flock) return;
  await tx.update(flocks).set({ aliveCount: Math.max(0, flock.aliveCount - count) }).where(eq(flocks.id, flock.id));
  await tx.insert(mortalities).values({ id: uuid(), flockId: flock.id, date, count, reason: input.reason ?? null });
  await tx.update(documents).set({ costCentreId: flock.costCentreId }).where(eq(documents.id, docId));
}

/**
 * Egg collection (poultry PROD_RECEIPT) — append to the flock's egg register AND
 * add the eggs to the flock's store as ZERO-VALUE stock (tracked by count; the
 * cost of production sits in the flock cost centre via feed issues, not here).
 */
export async function recordEggCollection(tx: Tx, input: DocumentInput, docId: string, date: Date): Promise<void> {
  const flockId = input.flockId ?? input.costCentreId;
  if (!flockId) return;
  const [flock] = await tx.select().from(flocks).where(eq(flocks.id, flockId));
  const eggs = input.eggs ?? 0;
  await tx.insert(eggRecords).values({ id: uuid(), flockId: flock?.id ?? flockId, date, eggs, brokenEggs: input.brokenEggs ?? 0 });
  if (flock) {
    await tx.update(documents).set({ costCentreId: flock.costCentreId }).where(eq(documents.id, docId));
    const netEggs = eggs - (input.brokenEggs ?? 0); // only good eggs enter saleable stock
    if (flock.storeId && netEggs > 0) {
      await receiveStock(tx, { itemId: 'i-eggs', storeId: flock.storeId, qtyMilli: netEggs * 1000, unitCostMinor: 0, number: `EGG-${flock.id.slice(0, 6)}-${Date.now()}`, docId, date });
    }
  }
}
