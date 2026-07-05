import { eq, inArray } from 'drizzle-orm';
import { db } from '../db/client';
import { accounts, glRules, itemGroups, items, stores } from '../db/schema';
import type { DocumentInput, GlEntry } from './types';

/**
 * GL determination — turns a document into the accounts it posts to (Dr → Cr),
 * by account CODE. CONFIGURABLE: consults `gl_rules` (criteria → account), then
 * item-group defaults, then store overrides, then a safe fallback. The variable
 * sides (sales income, inventory, cost of sales) resolve per line/store/group;
 * the simpler document types use a default rule map.
 */
/** Each tender (payment method) posts to its own asset account — shown separately on the balance sheet. */
const TENDER: Record<string, string> = { cash: '1000', mpesa: '1020', bank: '1010' };
export function tenderAccount(method?: string): string {
  return TENDER[method ?? 'cash'] ?? '1000';
}

const DEFAULT_RULES: Record<string, [drCode: string, crCode: string]> = {
  AP_INVOICE: ['1190', '2000'],
  FLOCK_OPEN: ['1300', '1000'],
  VACCINATION: ['5020', '1000'],
  SERVICE_CALVING: ['6000', '1000'],
  FARM_ACTIVITY: ['5000', '1000'],
  FIXED_ASSET_CAP: ['1500', '1000'],
  BIO_CAPITALISATION: ['1300', '1000'],
  PROD_RECEIPT: ['1200', '1300'],
  PROD_ORDER: ['1200', '1300'],
  DEPRECIATION_RUN: ['6030', '1510'], // Dr Depreciation / Cr Accumulated depreciation
  APPRECIATION_RUN: ['1300', '4200'], // Dr Biological asset / Cr Gain on biological asset
  ASSET_IMPAIRMENT: ['6040', '1300'], // Dr Loss / Cr Biological asset
  ASSET_DISPOSAL: ['1000', '1500'], // Dr Cash (proceeds) / Cr Asset
};

const CONTROL_CODES = new Set(['1100', '2000']);

type Role = 'income' | 'cogs' | 'inventory' | 'wip' | 'variance' | 'grni';
interface Ctx {
  itemGroupId?: string | null;
  storeId?: string | null;
  costCentreId?: string | null;
}

async function accountCodeById(id?: string | null): Promise<string | undefined> {
  if (!id) return undefined;
  const [a] = await db.select({ code: accounts.code }).from(accounts).where(eq(accounts.id, id));
  return a?.code;
}

/** Most-specific matching gl_rule for a role (itemGroup > store > costCentre). */
async function bestGlRule(role: Role, ctx: Ctx) {
  const rules = await db.select().from(glRules).where(eq(glRules.role, role));
  let best: (typeof rules)[number] | null = null;
  let bestScore = -1;
  for (const r of rules) {
    if (r.itemGroupId && r.itemGroupId !== ctx.itemGroupId) continue;
    if (r.storeId && r.storeId !== ctx.storeId) continue;
    if (r.costCentreId && r.costCentreId !== ctx.costCentreId) continue;
    const score = (r.itemGroupId ? 4 : 0) + (r.storeId ? 2 : 0) + (r.costCentreId ? 1 : 0);
    if (score > bestScore) {
      best = r;
      bestScore = score;
    }
  }
  return best;
}

async function resolveRoleAccount(role: Role, ctx: Ctx, fallbackCode: string): Promise<string> {
  const rule = await bestGlRule(role, ctx);
  if (rule) return rule.accountCode;

  if (ctx.itemGroupId) {
    const [g] = await db.select().from(itemGroups).where(eq(itemGroups.id, ctx.itemGroupId));
    const accId = role === 'income' ? g?.incomeAccountId : role === 'cogs' ? g?.cogsAccountId : role === 'inventory' ? g?.inventoryAccountId : undefined;
    const code = await accountCodeById(accId);
    if (code) return code;
  }
  if (role === 'inventory' && ctx.storeId) {
    const [s] = await db.select().from(stores).where(eq(stores.id, ctx.storeId));
    const code = await accountCodeById(s?.inventoryAccountId);
    if (code) return code;
  }
  return fallbackCode;
}

async function itemGroupMap(itemIds: string[]): Promise<Map<string, string | null>> {
  const ids = [...new Set(itemIds.filter(Boolean))];
  if (ids.length === 0) return new Map();
  const rows = await db.select({ id: items.id, groupId: items.itemGroupId }).from(items).where(inArray(items.id, ids));
  return new Map(rows.map((r) => [r.id, r.groupId]));
}

const lineAmount = (l: { amountMinor?: number; qtyMilli?: number; unitPriceMinor?: number }) =>
  l.amountMinor ?? Math.round(((l.qtyMilli ?? 0) / 1000) * (l.unitPriceMinor ?? 0));

async function arInvoiceEntries(doc: DocumentInput, total: number): Promise<GlEntry[]> {
  const dr: GlEntry = { accountCode: '1100', drMinor: total, crMinor: 0, partnerId: doc.partnerId, costCentreId: doc.costCentreId };
  const lines = doc.lines ?? [];
  if (lines.length === 0) return [dr, { accountCode: '4000', drMinor: 0, crMinor: total, costCentreId: doc.costCentreId }];

  const groups = await itemGroupMap(lines.map((l) => l.itemId ?? ''));
  const byCode = new Map<string, number>();
  for (const l of lines) {
    const code = await resolveRoleAccount('income', { itemGroupId: l.itemId ? groups.get(l.itemId) : undefined, costCentreId: l.costCentreId }, '4000');
    byCode.set(code, (byCode.get(code) ?? 0) + lineAmount(l));
  }
  const cr: GlEntry[] = [...byCode].map(([code, amt]) => ({ accountCode: code, drMinor: 0, crMinor: amt, costCentreId: doc.costCentreId }));
  return [dr, ...cr];
}

async function grpoEntries(doc: DocumentInput, total: number): Promise<GlEntry[]> {
  const firstItem = doc.lines?.[0]?.itemId;
  const groupId = firstItem ? (await itemGroupMap([firstItem])).get(firstItem) : undefined;
  const invCode = await resolveRoleAccount('inventory', { storeId: doc.storeId, itemGroupId: groupId }, '1200');
  return [
    { accountCode: invCode, drMinor: total, crMinor: 0, costCentreId: doc.costCentreId },
    { accountCode: '1190', drMinor: 0, crMinor: total },
  ];
}

async function goodsIssueEntries(doc: DocumentInput, total: number): Promise<GlEntry[]> {
  const firstItem = doc.lines?.[0]?.itemId;
  const groupId = firstItem ? (await itemGroupMap([firstItem])).get(firstItem) : undefined;
  const cogsCode = await resolveRoleAccount('cogs', { itemGroupId: groupId, costCentreId: doc.costCentreId }, '5000');
  const invCode = await resolveRoleAccount('inventory', { storeId: doc.storeId, itemGroupId: groupId }, '1200');
  return [
    { accountCode: cogsCode, drMinor: total, crMinor: 0, costCentreId: doc.costCentreId },
    { accountCode: invCode, drMinor: 0, crMinor: total, costCentreId: doc.costCentreId },
  ];
}

function defaultEntries(doc: DocumentInput, total: number): GlEntry[] {
  const rule = DEFAULT_RULES[doc.docType];
  if (!rule) return [];
  const [drCode, crCode] = rule;
  const partnerFor = (code: string) => (CONTROL_CODES.has(code) ? doc.partnerId : undefined);
  return [
    { accountCode: drCode, drMinor: total, crMinor: 0, partnerId: partnerFor(drCode), costCentreId: doc.costCentreId },
    { accountCode: crCode, drMinor: 0, crMinor: total, partnerId: partnerFor(crCode), costCentreId: doc.costCentreId },
  ];
}

/** Async (reads master data) — call with the journal total (FIFO cost for issues). */
export async function glDetermination(doc: DocumentInput, journalTotal: number): Promise<GlEntry[]> {
  if (doc.docType === 'JOURNAL_ENTRY') {
    const jlines = (doc.lines ?? []).filter((l) => l.accountCode || l.accountId);
    // The app posts lines by accountId; resolve the code where it isn't provided.
    const needCode = [...new Set(jlines.filter((l) => !l.accountCode && l.accountId).map((l) => l.accountId!))];
    const codeById = new Map<string, string>();
    if (needCode.length > 0) {
      const rows = await db.select({ id: accounts.id, code: accounts.code }).from(accounts).where(inArray(accounts.id, needCode));
      rows.forEach((r) => codeById.set(r.id, r.code));
    }
    return jlines
      .map((l) => ({ accountCode: l.accountCode ?? codeById.get(l.accountId!) ?? l.accountId!, drMinor: l.drMinor ?? 0, crMinor: l.crMinor ?? 0, costCentreId: l.costCentreId }))
      .filter((e) => e.drMinor > 0 || e.crMinor > 0);
  }
  if (journalTotal <= 0) return [];
  switch (doc.docType) {
    case 'AR_INVOICE':
      return arInvoiceEntries(doc, journalTotal);
    case 'GRPO':
      return grpoEntries(doc, journalTotal);
    case 'GOODS_ISSUE':
      return goodsIssueEntries(doc, journalTotal);
    case 'INCOMING_PAYMENT':
      return [
        { accountCode: tenderAccount(doc.method), drMinor: journalTotal, crMinor: 0 },
        { accountCode: '1100', drMinor: 0, crMinor: journalTotal, partnerId: doc.partnerId },
      ];
    case 'OUTGOING_PAYMENT':
      return [
        { accountCode: '2000', drMinor: journalTotal, crMinor: 0, partnerId: doc.partnerId },
        { accountCode: tenderAccount(doc.method), drMinor: 0, crMinor: journalTotal },
      ];
    default:
      return defaultEntries(doc, journalTotal);
  }
}

export function partnerBalanceDelta(docType: string, total: number): number {
  switch (docType) {
    case 'AR_INVOICE':
      return total;
    case 'INCOMING_PAYMENT':
      return -total;
    case 'AP_INVOICE':
      return -total;
    case 'OUTGOING_PAYMENT':
      return total;
    default:
      return 0;
  }
}

export function prefixFor(docType: string): string {
  const map: Record<string, string> = {
    AR_INVOICE: 'INV',
    AP_INVOICE: 'BILL',
    INCOMING_PAYMENT: 'RCT',
    OUTGOING_PAYMENT: 'PAY',
    PO: 'PO',
    GRPO: 'GRN',
    GOODS_ISSUE: 'ISS',
    JOURNAL_ENTRY: 'JE',
    FLOCK_OPEN: 'FLK',
    VACCINATION: 'VAX',
    FARM_ACTIVITY: 'ACT',
  };
  return map[docType] ?? 'DOC';
}
