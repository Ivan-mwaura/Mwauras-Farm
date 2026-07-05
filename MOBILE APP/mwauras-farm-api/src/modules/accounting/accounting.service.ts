import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from '../../db/client';
import { accounts, businessPartners, journalEntries, journalLines } from '../../db/schema';
import { NotFound } from '../../shared/errors/AppError';

const CONTROL_CODES = ['1100', '2000'];

interface RunningRow {
  id: string;
  date: Date;
  drMinor: number;
  crMinor: number;
  partnerId: string | null;
  jeMemo: string;
}

function withRunningBalance(rows: RunningRow[]) {
  let balance = 0;
  return rows.map((r) => {
    balance += r.drMinor - r.crMinor;
    const [docNumber] = r.jeMemo.split(' — ');
    return {
      id: r.id,
      date: r.date,
      docNumber: docNumber ?? r.jeMemo,
      memo: r.jeMemo,
      drMinor: r.drMinor,
      crMinor: r.crMinor,
      balanceMinor: balance,
      partnerId: r.partnerId ?? undefined,
    };
  });
}

export const accountingService = {
  /** Journals newest-first, each with its balanced lines. */
  async journals() {
    const entries = await db.select().from(journalEntries).orderBy(desc(journalEntries.date)).limit(300);
    if (entries.length === 0) return [];
    const lines = await db
      .select()
      .from(journalLines)
      .where(
        inArray(
          journalLines.journalId,
          entries.map((e) => e.id),
        ),
      );
    const byJournal = new Map<string, typeof lines>();
    for (const l of lines) {
      const arr = byJournal.get(l.journalId) ?? [];
      arr.push(l);
      byJournal.set(l.journalId, arr);
    }
    return entries.map((e) => ({ ...e, lines: byJournal.get(e.id) ?? [] }));
  },

  async journal(id: string) {
    const [entry] = await db.select().from(journalEntries).where(eq(journalEntries.id, id));
    if (!entry) throw NotFound('Journal not found');
    const lines = await db.select().from(journalLines).where(eq(journalLines.journalId, id));
    return { ...entry, lines };
  },

  /** Account ledger (by account id or code) with a running balance. */
  async ledger(idOrCode: string) {
    const [account] = await db
      .select()
      .from(accounts)
      .where(or(eq(accounts.id, idOrCode), eq(accounts.code, idOrCode)))
      .limit(1);
    if (!account) throw NotFound('Account not found');

    const rows = await db
      .select({
        id: journalLines.id,
        date: journalLines.date,
        drMinor: journalLines.drMinor,
        crMinor: journalLines.crMinor,
        partnerId: journalLines.partnerId,
        jeMemo: journalEntries.memo,
      })
      .from(journalLines)
      .innerJoin(journalEntries, eq(journalLines.journalId, journalEntries.id))
      .where(eq(journalLines.accountCode, account.code))
      .orderBy(asc(journalLines.date));

    const entries = withRunningBalance(rows);
    return {
      accountId: account.id,
      accountCode: account.code,
      accountName: account.name,
      type: account.type,
      openingMinor: 0,
      closingMinor: entries.at(-1)?.balanceMinor ?? 0,
      entries,
    };
  },

  /** Partner sub-ledger (control-account postings) with running balance. */
  async subledger(partnerId: string) {
    const [partner] = await db.select().from(businessPartners).where(eq(businessPartners.id, partnerId)).limit(1);
    if (!partner) throw NotFound('Partner not found');

    const rows = await db
      .select({
        id: journalLines.id,
        date: journalLines.date,
        drMinor: journalLines.drMinor,
        crMinor: journalLines.crMinor,
        partnerId: journalLines.partnerId,
        jeMemo: journalEntries.memo,
      })
      .from(journalLines)
      .innerJoin(journalEntries, eq(journalLines.journalId, journalEntries.id))
      .where(and(eq(journalLines.partnerId, partnerId), inArray(journalLines.accountCode, CONTROL_CODES)))
      .orderBy(asc(journalLines.date));

    return {
      partnerId: partner.id,
      partnerName: partner.name,
      balanceMinor: partner.balanceMinor,
      entries: withRunningBalance(rows),
    };
  },

  /** Trial balance — net each account, present on its natural side. */
  async trialBalance() {
    // Group by CODE only (not the denormalised line name, which drifts on rename)
    // and resolve the current name from the chart.
    const [grouped, chart] = await Promise.all([
      db
        .select({
          accountCode: journalLines.accountCode,
          dr: sql<number>`sum(${journalLines.drMinor})`,
          cr: sql<number>`sum(${journalLines.crMinor})`,
        })
        .from(journalLines)
        .groupBy(journalLines.accountCode)
        .orderBy(asc(journalLines.accountCode)),
      db.select({ code: accounts.code, name: accounts.name }).from(accounts),
    ]);
    const nameByCode = new Map(chart.map((a) => [a.code, a.name]));

    const rows = grouped.map((g) => {
      const net = Number(g.dr) - Number(g.cr);
      return { accountCode: g.accountCode, accountName: nameByCode.get(g.accountCode) ?? g.accountCode, drMinor: net > 0 ? net : 0, crMinor: net < 0 ? -net : 0 };
    });
    const totalDrMinor = rows.reduce((s, r) => s + r.drMinor, 0);
    const totalCrMinor = rows.reduce((s, r) => s + r.crMinor, 0);
    return { rows, totalDrMinor, totalCrMinor, balanced: totalDrMinor === totalCrMinor };
  },
};
