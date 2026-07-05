import { and, asc, desc, eq, gt, sql } from 'drizzle-orm';
import { stockBatches, stockMovements } from '../db/schema';
import { uuid } from '../shared/utils/id';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Tx = any;

/** Receive stock → a new FIFO cost layer + an inbound movement. */
export async function receiveStock(
  tx: Tx,
  args: { itemId: string; storeId: string; qtyMilli: number; unitCostMinor: number; number: string; docId?: string; date: Date },
): Promise<void> {
  if (args.qtyMilli <= 0) return;
  const batchId = uuid();
  await tx.insert(stockBatches).values({
    id: batchId,
    itemId: args.itemId,
    storeId: args.storeId,
    number: args.number,
    qtyMilli: args.qtyMilli,
    receivedQtyMilli: args.qtyMilli,
    unitCostMinor: args.unitCostMinor,
    receivedAt: args.date,
  });
  await tx.insert(stockMovements).values({
    id: uuid(),
    itemId: args.itemId,
    storeId: args.storeId,
    batchId,
    qtyMilli: args.qtyMilli,
    direction: 'in',
    unitCostMinor: args.unitCostMinor,
    docId: args.docId ?? null,
  });
}

/**
 * Issue stock by consuming the OLDEST batches first (FIFO). Returns the total
 * cost of the issued quantity. A shortfall (issuing more than on hand) is costed
 * at the most recent unit cost, so the books never silently lose value.
 */
export async function issueStock(
  tx: Tx,
  args: { itemId: string; storeId: string; qtyMilli: number; docId?: string },
): Promise<number> {
  let remaining = args.qtyMilli;
  if (remaining <= 0) return 0;
  let totalCost = 0;

  const layers = await tx
    .select()
    .from(stockBatches)
    .where(and(eq(stockBatches.itemId, args.itemId), eq(stockBatches.storeId, args.storeId), gt(stockBatches.qtyMilli, 0)))
    .orderBy(asc(stockBatches.receivedAt));

  let lastUnitCost = 0;
  for (const layer of layers) {
    if (remaining <= 0) break;
    lastUnitCost = layer.unitCostMinor;
    const take = Math.min(remaining, layer.qtyMilli);
    totalCost += Math.round((take / 1000) * layer.unitCostMinor);
    remaining -= take;
    await tx.update(stockBatches).set({ qtyMilli: sql`${stockBatches.qtyMilli} - ${take}` }).where(eq(stockBatches.id, layer.id));
    await tx.insert(stockMovements).values({
      id: uuid(),
      itemId: args.itemId,
      storeId: args.storeId,
      batchId: layer.id,
      qtyMilli: take,
      direction: 'out',
      unitCostMinor: layer.unitCostMinor,
      docId: args.docId ?? null,
    });
  }

  // Shortfall — cost at the latest known unit cost.
  if (remaining > 0) {
    if (lastUnitCost === 0) {
      const [latest] = await tx
        .select({ c: stockBatches.unitCostMinor })
        .from(stockBatches)
        .where(and(eq(stockBatches.itemId, args.itemId), eq(stockBatches.storeId, args.storeId)))
        .orderBy(desc(stockBatches.receivedAt))
        .limit(1);
      lastUnitCost = latest?.c ?? 0;
    }
    totalCost += Math.round((remaining / 1000) * lastUnitCost);
    await tx.insert(stockMovements).values({
      id: uuid(),
      itemId: args.itemId,
      storeId: args.storeId,
      batchId: null,
      qtyMilli: remaining,
      direction: 'out',
      unitCostMinor: lastUnitCost,
      docId: args.docId ?? null,
    });
  }

  return totalCost;
}
