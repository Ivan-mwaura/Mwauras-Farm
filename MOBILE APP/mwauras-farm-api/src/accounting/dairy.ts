import { eq } from 'drizzle-orm';
import { db } from '../db/client';
import { costCentres, documents, flocks, milkRecords, silageBatches, stores } from '../db/schema';
import { NotFound } from '../shared/errors/AppError';
import { uuid } from '../shared/utils/id';
import { issueStock } from './fifo';
import { buildJournal, nextNumber, writeAudit } from './posting';
import type { ActorContext, GlEntry } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
const DAY = 86_400_000;
const toDate = (v: any): Date => (v ? new Date(v) : new Date());

async function loadDoc(tx: any, id: string) {
  const [document] = await tx.select().from(documents).where(eq(documents.id, id));
  return document;
}

/**
 * Open a flock — creates the cost centre + flock biological asset and capitalises
 * the opening investment (chicks + first feed): Dr Livestock / Cr Cash.
 */
export async function openFlock(body: any, actor: ActorContext) {
  return db.transaction(async (tx) => {
    const date = toDate(body.date);
    const ccId = uuid();
    await tx.insert(costCentres).values({
      id: ccId,
      name: body.name,
      code: String(body.name).toUpperCase().replace(/\s+/g, '-').slice(0, 48),
      kind: 'poultry',
      active: true,
    });
    // Each flock gets its own egg store — eggs are kept as zero-value stock by count.
    const storeId = uuid();
    await tx.insert(stores).values({ id: storeId, name: `${body.name} eggs`, location: 'Poultry house', inventoryAccountId: 'acc-1200' });

    const flockId = uuid();
    await tx.insert(flocks).values({
      id: flockId,
      costCentreId: ccId,
      storeId,
      name: body.name,
      placedAt: date,
      chickCount: body.chickCount ?? 0,
      aliveCount: body.chickCount ?? 0,
      stage: 'brooding',
      investedMinor: body.investmentMinor ?? 0,
      revenueMinor: 0,
    });

    const invest = body.investmentMinor ?? 0;
    const docId = uuid();
    const number = await nextNumber(tx, 'FLK');
    await tx.insert(documents).values({ id: docId, docType: 'FLOCK_OPEN', number, date, costCentreId: ccId, status: 'posted', totalMinor: invest, memo: `Open ${body.name} — ${body.chickCount} chicks` });
    const entries: GlEntry[] = invest > 0 ? [
      { accountCode: '1300', drMinor: invest, crMinor: 0, costCentreId: ccId },
      { accountCode: '1000', drMinor: 0, crMinor: invest },
    ] : [];
    const journal = entries.length ? await buildJournal(tx, docId, number, `Open ${body.name}`, date, entries) : null;
    await writeAudit(tx, actor, 'post', docId, `Opened flock ${body.name} (cost centre + asset)`);
    return { document: await loadDoc(tx, docId), journal };
  });
}

/** Record a milking session — per-cow litres + a memo production document. */
export async function postMilkSession(body: any, actor: ActorContext) {
  return db.transaction(async (tx) => {
    const date = toDate(body.date);
    let totalMilli = 0;
    for (const line of body.lines ?? []) {
      if (line.litresMilli > 0) {
        totalMilli += line.litresMilli;
        await tx.insert(milkRecords).values({ id: uuid(), cowId: line.cowId ?? null, date, session: body.session, litresMilli: line.litresMilli });
      }
    }
    const docId = uuid();
    const number = await nextNumber(tx, 'MILK');
    await tx.insert(documents).values({ id: docId, docType: 'PROD_RECEIPT', number, date, costCentreId: 'cc-herd', status: 'posted', totalMinor: 0, memo: `Milk ${String(body.session).toUpperCase()} — ${(totalMilli / 1000).toFixed(1)} L` });
    await writeAudit(tx, actor, 'post', docId, `Recorded ${number}`);
    return { document: await loadDoc(tx, docId), journal: null };
  });
}

/**
 * Feed issue for production — the dairy costing centrepiece. Concentrate is
 * consumed from FIFO stock; forage is drawn from the active silage cost-pool at
 * its amortised rate. Posts: Dr Cost of milk / Cr Feed inventory + Cr Silage prepayment.
 */
export async function postFeedIssue(body: any, actor: ActorContext) {
  return db.transaction(async (tx) => {
    const date = toDate(body.date);
    const docId = uuid();
    const store = body.storeId ?? 's-feed';

    // Concentrate at FIFO cost.
    let concentrateCost = 0;
    for (const line of body.lines ?? []) {
      for (const cl of line.concentrateLines ?? []) {
        if (cl.itemId && cl.qtyMilli > 0) concentrateCost += await issueStock(tx, { itemId: cl.itemId, storeId: store, qtyMilli: cl.qtyMilli, docId });
      }
    }

    // Forage from the silage prepayment pool.
    let silage = null as any;
    if (body.silageBatchId) [silage] = await tx.select().from(silageBatches).where(eq(silageBatches.id, body.silageBatchId));
    if (!silage) [silage] = await tx.select().from(silageBatches).where(eq(silageBatches.active, true)).limit(1);
    let forageCost = body.forageCostMinor ?? 0;
    if (silage) {
      if (!forageCost) forageCost = silage.perSessionRateMinor;
      await tx.update(silageBatches).set({ remainingCostMinor: Math.max(0, silage.remainingCostMinor - forageCost) }).where(eq(silageBatches.id, silage.id));
    }

    const total = concentrateCost + forageCost;
    const number = await nextNumber(tx, 'FEED');
    await tx.insert(documents).values({ id: docId, docType: 'FEED_ISSUE', number, date, costCentreId: 'cc-herd', status: 'posted', totalMinor: total, memo: `Feed issued ${String(body.session).toUpperCase()} — concentrate + forage` });

    const entries: GlEntry[] = [
      { accountCode: '5000', drMinor: total, crMinor: 0, costCentreId: 'cc-herd' },
      { accountCode: '1200', drMinor: 0, crMinor: concentrateCost },
      { accountCode: '1210', drMinor: 0, crMinor: forageCost },
    ].filter((e) => e.drMinor > 0 || e.crMinor > 0);
    const journal = entries.length ? await buildJournal(tx, docId, number, 'Feed for production', date, entries) : null;
    await writeAudit(tx, actor, 'post', docId, `Posted ${number}`);
    return { document: await loadDoc(tx, docId), journal };
  });
}

/** Record silage — capitalise the making-cost as a prepaid (deferred) asset. */
export async function createSilageBatch(body: any, actor: ActorContext) {
  return db.transaction(async (tx) => {
    const id = body.id ?? uuid();
    const startDate = toDate(body.startDate);
    await tx.insert(silageBatches).values({
      id,
      name: body.name,
      startDate,
      totalCostMinor: body.totalCostMinor ?? 0,
      periodDays: body.periodDays ?? 180,
      dailyRateMinor: body.dailyRateMinor ?? 0,
      perSessionRateMinor: body.perSessionRateMinor ?? 0,
      remainingCostMinor: body.remainingCostMinor ?? body.totalCostMinor ?? 0,
      endDate: toDate(body.endDate),
      active: body.active ?? true,
    });

    const cost = body.totalCostMinor ?? 0;
    if (cost > 0) {
      const docId = uuid();
      const number = await nextNumber(tx, 'SIL');
      await tx.insert(documents).values({ id: docId, docType: 'SILAGE', number, date: startDate, costCentreId: 'cc-herd', status: 'posted', totalMinor: cost, memo: `Silage — ${body.name}` });
      await buildJournal(tx, docId, number, `Silage ${body.name}`, startDate, [
        { accountCode: '1210', drMinor: cost, crMinor: 0 },
        { accountCode: '1000', drMinor: 0, crMinor: cost },
      ]);
      await writeAudit(tx, actor, 'post', docId, `Recorded silage ${body.name}`);
    }
    const [row] = await tx.select().from(silageBatches).where(eq(silageBatches.id, id));
    return row;
  });
}

/**
 * Extend or write off a silage batch. Extending RE-SPREADS the remaining balance
 * forward (change in estimate, IAS 8 — posted journals are never rewritten).
 * Write-off expenses the remainder: Dr Cost of milk / Cr Silage prepayment.
 */
export async function extendSilage(body: any, actor: ActorContext) {
  return db.transaction(async (tx) => {
    const [batch] = await tx.select().from(silageBatches).where(eq(silageBatches.id, body.id));
    if (!batch) throw NotFound('Silage batch not found');

    if (body.writeOff) {
      if (batch.remainingCostMinor > 0) {
        const docId = uuid();
        const number = await nextNumber(tx, 'SILWO');
        await tx.insert(documents).values({ id: docId, docType: 'SILAGE_WRITEOFF', number, date: new Date(), costCentreId: 'cc-herd', status: 'posted', totalMinor: batch.remainingCostMinor, memo: `Write off ${batch.name}` });
        await buildJournal(tx, docId, number, 'Silage write-off', new Date(), [
          { accountCode: '5000', drMinor: batch.remainingCostMinor, crMinor: 0, costCentreId: 'cc-herd' },
          { accountCode: '1210', drMinor: 0, crMinor: batch.remainingCostMinor },
        ]);
        await writeAudit(tx, actor, 'post', docId, `Wrote off silage ${batch.name}`);
      }
      await tx.update(silageBatches).set({ remainingCostMinor: 0, active: false }).where(eq(silageBatches.id, batch.id));
    } else {
      const extraDays = body.extraDays ?? 0;
      const newEnd = new Date(new Date(batch.endDate).getTime() + extraDays * DAY);
      const remainingDays = Math.max(1, Math.ceil((newEnd.getTime() - Date.now()) / DAY));
      const dailyRate = Math.round(batch.remainingCostMinor / remainingDays);
      await tx
        .update(silageBatches)
        .set({ endDate: newEnd, periodDays: batch.periodDays + extraDays, dailyRateMinor: dailyRate, perSessionRateMinor: Math.round(dailyRate / 2) })
        .where(eq(silageBatches.id, batch.id));
    }
    const [row] = await tx.select().from(silageBatches).where(eq(silageBatches.id, body.id));
    return row;
  });
}
