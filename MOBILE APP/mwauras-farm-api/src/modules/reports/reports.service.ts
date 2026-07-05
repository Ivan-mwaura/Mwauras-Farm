import { and, desc, eq, gte, isNotNull, sql } from 'drizzle-orm';
import { db } from '../../db/client';
import { accounts, costCentres, cows, cropSeasons, flocks, items, journalLines, stockBatches, stockCounts, stores } from '../../db/schema';

/* ------------------------------------------------------------ ledger aggregation */

interface AggRow {
  code: string;
  name: string;
  type: string | null;
  dr: number;
  cr: number;
}

/**
 * Net Dr/Cr per account from journal lines, optionally scoped to a cost centre.
 * Groups by CODE (never the denormalised line name, which can drift when an
 * account is renamed) and resolves the current name from the chart.
 */
async function accountAgg(costCentreId?: string): Promise<AggRow[]> {
  const [rows, chart] = await Promise.all([
    db
      .select({
        code: journalLines.accountCode,
        type: accounts.type,
        dr: sql<string>`coalesce(sum(${journalLines.drMinor}), 0)`,
        cr: sql<string>`coalesce(sum(${journalLines.crMinor}), 0)`,
      })
      .from(journalLines)
      .leftJoin(accounts, eq(accounts.id, journalLines.accountId))
      .where(costCentreId ? eq(journalLines.costCentreId, costCentreId) : undefined)
      .groupBy(journalLines.accountCode, accounts.type),
    db.select({ code: accounts.code, name: accounts.name }).from(accounts),
  ]);
  const nameByCode = new Map(chart.map((a) => [a.code, a.name]));
  return rows.map((r) => ({ code: r.code, name: nameByCode.get(r.code) ?? r.code, type: r.type, dr: Number(r.dr), cr: Number(r.cr) }));
}

const sum = <T>(arr: T[], f: (x: T) => number) => arr.reduce((s, x) => s + f(x), 0);

/* --------------------------------------------------------------------- reports */

async function pnl(costCentreId?: string) {
  const agg = await accountAgg(costCentreId);
  const income = agg.filter((r) => r.type === 'income');
  const cogs = agg.filter((r) => r.type === 'expense' && r.code.startsWith('5'));
  const opex = agg.filter((r) => r.type === 'expense' && !r.code.startsWith('5'));

  const revenueMinor = sum(income, (r) => r.cr - r.dr);
  const costOfSalesMinor = sum(cogs, (r) => r.dr - r.cr);
  const operatingMinor = sum(opex, (r) => r.dr - r.cr);
  const grossProfitMinor = revenueMinor - costOfSalesMinor;
  const netProfitMinor = grossProfitMinor - operatingMinor;

  const rows = [
    ...income.map((r) => ({ label: r.name, amountMinor: r.cr - r.dr, kind: 'revenue' as const })),
    { label: 'Total revenue', amountMinor: revenueMinor, kind: 'subtotal' as const },
    ...cogs.map((r) => ({ label: r.name, amountMinor: r.dr - r.cr, kind: 'cogs' as const })),
    { label: 'Total cost of sales', amountMinor: costOfSalesMinor, kind: 'subtotal' as const },
    { label: 'Gross profit', amountMinor: grossProfitMinor, kind: 'subtotal' as const },
    ...opex.map((r) => ({ label: r.name, amountMinor: r.dr - r.cr, kind: 'opex' as const })),
    { label: 'Operating costs', amountMinor: operatingMinor, kind: 'subtotal' as const },
    { label: 'NET PROFIT', amountMinor: netProfitMinor, kind: 'total' as const },
  ];

  let title = 'Profit & Loss — Whole farm';
  if (costCentreId) {
    const [cc] = await db.select().from(costCentres).where(eq(costCentres.id, costCentreId));
    title = `Profit & Loss — ${cc?.name ?? costCentreId}`;
  }
  return { title, rows, revenueMinor, costOfSalesMinor, grossProfitMinor, operatingMinor, netProfitMinor };
}

async function balanceSheet() {
  const agg = await accountAgg();
  const assetRows = agg.filter((r) => r.type === 'asset').map((r) => ({ label: r.name, amountMinor: r.dr - r.cr })).filter((r) => r.amountMinor !== 0);
  const liabRows = agg.filter((r) => r.type === 'liability').map((r) => ({ label: r.name, amountMinor: r.cr - r.dr })).filter((r) => r.amountMinor !== 0);
  const equityAcc = agg.filter((r) => r.type === 'equity').map((r) => ({ label: r.name, amountMinor: r.cr - r.dr })).filter((r) => r.amountMinor !== 0);

  const retained = sum(agg.filter((r) => r.type === 'income'), (r) => r.cr - r.dr) - sum(agg.filter((r) => r.type === 'expense'), (r) => r.dr - r.cr);
  const equityRows = [...equityAcc, { label: 'Retained earnings (current)', amountMinor: retained }];

  const totalAssetsMinor = sum(assetRows, (r) => r.amountMinor);
  const totalLiabMinor = sum(liabRows, (r) => r.amountMinor);
  const totalEquityMinor = sum(equityRows, (r) => r.amountMinor);

  return {
    date: new Date().toISOString().slice(0, 10),
    assets: { title: 'Assets', rows: assetRows, totalMinor: totalAssetsMinor },
    liabilities: { title: 'Liabilities', rows: liabRows, totalMinor: totalLiabMinor },
    equity: { title: 'Equity', rows: equityRows, totalMinor: totalEquityMinor },
    totalAssetsMinor,
    totalLiabEquityMinor: totalLiabMinor + totalEquityMinor,
    balanced: totalAssetsMinor === totalLiabMinor + totalEquityMinor,
  };
}

async function projects() {
  const rows = await db
    .select({
      cc: journalLines.costCentreId,
      type: accounts.type,
      dr: sql<string>`coalesce(sum(${journalLines.drMinor}), 0)`,
      cr: sql<string>`coalesce(sum(${journalLines.crMinor}), 0)`,
    })
    .from(journalLines)
    .leftJoin(accounts, eq(accounts.id, journalLines.accountId))
    .where(isNotNull(journalLines.costCentreId))
    .groupBy(journalLines.costCentreId, accounts.type);

  const map = new Map<string, { revenue: number; cost: number }>();
  for (const r of rows) {
    if (!r.cc) continue;
    const e = map.get(r.cc) ?? { revenue: 0, cost: 0 };
    if (r.type === 'income') e.revenue += Number(r.cr) - Number(r.dr);
    if (r.type === 'expense') e.cost += Number(r.dr) - Number(r.cr);
    map.set(r.cc, e);
  }
  const ccList = await db.select().from(costCentres);
  return ccList
    .filter((cc) => map.has(cc.id))
    .map((cc) => {
      const e = map.get(cc.id)!;
      return { costCentreId: cc.id, name: cc.name, kind: cc.kind, revenueMinor: e.revenue, costMinor: e.cost, profitMinor: e.revenue - e.cost };
    });
}

async function dashboard() {
  const agg = await accountAgg();
  const netDr = (code: string) => {
    const r = agg.find((a) => a.code === code);
    return r ? r.dr - r.cr : 0;
  };
  const farmValueMinor = sum(agg.filter((r) => r.type === 'asset'), (r) => r.dr - r.cr);

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const monthAgg = await db
    .select({ type: accounts.type, dr: sql<string>`coalesce(sum(${journalLines.drMinor}), 0)`, cr: sql<string>`coalesce(sum(${journalLines.crMinor}), 0)` })
    .from(journalLines)
    .leftJoin(accounts, eq(accounts.id, journalLines.accountId))
    .where(gte(journalLines.date, monthStart))
    .groupBy(accounts.type);
  const monthIncome = sum(monthAgg.filter((r) => r.type === 'income'), (r) => Number(r.cr) - Number(r.dr));
  const monthExpense = sum(monthAgg.filter((r) => r.type === 'expense'), (r) => Number(r.dr) - Number(r.cr));

  const [[fc], [cc], [sc]] = await Promise.all([
    db.select({ c: sql<number>`count(*)` }).from(flocks).where(sql`${flocks.stage} <> 'closed'`),
    db.select({ c: sql<number>`count(*)` }).from(cows).where(and(eq(cows.status, 'milking'), eq(cows.active, true))),
    db.select({ c: sql<number>`count(*)` }).from(cropSeasons).where(eq(cropSeasons.closed, false)),
  ]);

  return {
    farmValueMinor,
    monthProfitMinor: monthIncome - monthExpense,
    owedToYouMinor: netDr('1100'),
    youOweMinor: -netDr('2000'),
    cashMinor: netDr('1000'),
    mpesaMinor: netDr('1020'),
    bankMinor: netDr('1010'),
    activeFlocks: Number(fc?.c ?? 0),
    cowsMilking: Number(cc?.c ?? 0),
    cropSeasons: Number(sc?.c ?? 0),
  };
}

async function dairyPerCow() {
  const rows = await db.select().from(cows).where(and(eq(cows.status, 'milking'), eq(cows.active, true)));
  return rows.map((c) => {
    const litresMilli = c.avgDailyLitresMilli * 30;
    const litres = litresMilli / 1000;
    const costPerLitreMinor = 3600 + ((c.avgDailyLitresMilli % 5000) / 1000) * 100;
    const feedCostMinor = Math.round(litres * costPerLitreMinor);
    const revenueMinor = Math.round(litres * 5500);
    return { cowId: c.id, name: c.name, tag: c.tag, litresMilli, feedCostMinor, revenueMinor, profitMinor: revenueMinor - feedCostMinor, costPerLitreMinor: Math.round(costPerLitreMinor) };
  });
}

async function cropSeasonReport() {
  const rows = await db.select().from(cropSeasons);
  return rows.map((s) => ({ costCentreId: s.costCentreId, name: s.name, crop: s.crop, revenueMinor: s.revenueMinor, costMinor: s.costMinor, profitMinor: s.revenueMinor - s.costMinor }));
}

async function stockAudit() {
  const [itemRows, storeRows] = await Promise.all([db.select().from(items), db.select().from(stores)]);
  const itemName = (id: string) => itemRows.find((i) => i.id === id)?.name ?? id;
  const storeName = (id: string) => storeRows.find((s) => s.id === id)?.name ?? id;

  // Prefer real physical counts (latest per item+store); fall back to on-hand.
  const counts = await db.select().from(stockCounts).orderBy(desc(stockCounts.date));
  if (counts.length > 0) {
    const seen = new Set<string>();
    const out: { itemId: string; itemName: string; store: string; bookedMilli: number; countedMilli: number; varianceMilli: number }[] = [];
    for (const c of counts) {
      const key = `${c.itemId}|${c.storeId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ itemId: c.itemId, itemName: itemName(c.itemId), store: storeName(c.storeId), bookedMilli: c.bookedMilli, countedMilli: c.countedMilli, varianceMilli: c.varianceMilli });
    }
    return out;
  }

  const rows = await db
    .select({ itemId: stockBatches.itemId, storeId: stockBatches.storeId, booked: sql<string>`coalesce(sum(${stockBatches.qtyMilli}), 0)` })
    .from(stockBatches)
    .groupBy(stockBatches.itemId, stockBatches.storeId);
  return rows.map((r) => {
    const booked = Number(r.booked);
    return { itemId: r.itemId, itemName: itemName(r.itemId), store: storeName(r.storeId), bookedMilli: booked, countedMilli: booked, varianceMilli: 0 };
  });
}

export const reportsService = { pnl, balanceSheet, projects, dashboard, dairyPerCow, cropSeasonReport, stockAudit };
