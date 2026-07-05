import { eq, sql } from 'drizzle-orm';
import { db, pool } from './client';
import {
  accounts,
  animalAssets,
  boms,
  businessPartners,
  costCentres,
  cows,
  cropSeasons,
  dimensions,
  fixedAssets,
  flocks,
  glRules,
  itemGroups,
  items,
  rationTemplates,
  silageBatches,
  stockBatches,
  stockMovements,
  stores,
  uomGroups,
  users,
} from './schema';
import { documents } from './schema';
import { postDocument } from '../accounting/posting';
import { env } from '../config/env';
import { uuid } from '../shared/utils/id';
import { hashPassword } from '../shared/utils/password';
import { logger } from '../shared/logger';

/** Standard chart of accounts (codes drive GL determination). */
const CHART: Array<[string, string, string, boolean]> = [
  ['1000', 'Cash', 'asset', false],
  ['1010', 'Bank', 'asset', false],
  ['1020', 'M-Pesa', 'asset', false],
  ['1100', 'Accounts Receivable', 'asset', true],
  ['1190', 'Goods Received Not Invoiced', 'liability', false],
  ['1200', 'Feeds in store (inventory)', 'asset', false],
  ['1210', 'Silage prepayment (forage)', 'asset', false],
  ['1300', 'Livestock & birds', 'asset', false],
  ['1500', 'Land, houses & equipment', 'asset', false],
  ['1510', 'Accumulated depreciation', 'asset', false],
  ['2000', 'Accounts Payable', 'liability', true],
  ['2100', 'Feed-company credit', 'liability', false],
  ['2500', 'Loans', 'liability', false],
  ['3000', "Owner's capital", 'equity', false],
  ['3100', 'Retained earnings', 'equity', false],
  ['4000', 'Egg sales', 'income', false],
  ['4010', 'Milk sales', 'income', false],
  ['4020', 'Avocado sales', 'income', false],
  ['4030', 'Macadamia sales', 'income', false],
  ['4100', 'By-product (manure) sales', 'income', false],
  ['4200', 'Gain on biological asset', 'income', false],
  ['5000', 'Cost of sales — feed', 'expense', false],
  ['5010', 'Chicks', 'expense', false],
  ['5020', 'Medicine & vaccination', 'expense', false],
  ['6000', 'Labour', 'expense', false],
  ['6010', 'Transport & fuel', 'expense', false],
  ['6020', 'Electricity & water', 'expense', false],
  ['6030', 'Depreciation', 'expense', false],
  ['6040', 'Loss on impairment / disposal', 'expense', false],
  ['6050', 'Stock variance / shrinkage', 'expense', false],
];

const PARTNERS = [
  { id: 'p-neg', name: 'Nakuru Egg Traders Ltd', kind: 'customer', phone: '+254712000111' },
  { id: 'p-mama', name: 'Mama Njeri Grocers', kind: 'customer', phone: '+254722333444' },
  { id: 'p-feed', name: 'Unga Feeds Ltd', kind: 'supplier', phone: '+254711222333' },
];

const COST_CENTRES = [
  { id: 'cc-layers-a', name: 'Layers-2026-A', code: 'LAYERS-2026-A', kind: 'poultry' },
  { id: 'cc-herd', name: 'Dairy herd', code: 'HERD', kind: 'dairy' },
  { id: 'cc-youngstock', name: 'Young stock (heifers)', code: 'YOUNG-STOCK', kind: 'dairy' },
  { id: 'cc-avocado', name: 'Avocado 2026', code: 'AVO-2026', kind: 'crops' },
  { id: 'cc-macadamia', name: 'Macadamia 2026', code: 'MAC-2026', kind: 'crops' },
];

const ITEM_GROUPS = [
  { id: 'ig-products', name: 'Products', incomeAccountId: 'acc-4000', cogsAccountId: 'acc-5000', inventoryAccountId: 'acc-1200' },
  { id: 'ig-byproducts', name: 'By-products', incomeAccountId: 'acc-4100', cogsAccountId: 'acc-5000', inventoryAccountId: 'acc-1200' },
  { id: 'ig-feed', name: 'Feed', cogsAccountId: 'acc-5000', inventoryAccountId: 'acc-1200' },
  { id: 'ig-inputs', name: 'Inputs', cogsAccountId: 'acc-5010', inventoryAccountId: 'acc-1200' },
];

const ITEMS = [
  { id: 'i-eggs', sku: 'EGG', name: 'Eggs', kind: 'product', itemGroupId: 'ig-products', uomGroupId: 'u-egg', baseUom: 'egg', priceMinor: 1200, trackBatches: true },
  { id: 'i-milk', sku: 'MILK-L', name: 'Milk (litre)', kind: 'product', itemGroupId: 'ig-products', uomGroupId: 'u-milk', baseUom: 'L', priceMinor: 5500, trackBatches: false },
  { id: 'i-manure', sku: 'MANURE', name: 'Poultry manure', kind: 'byproduct', itemGroupId: 'ig-byproducts', uomGroupId: 'u-manure', baseUom: 'bag', priceMinor: 50000, trackBatches: false },
  { id: 'i-layermash', sku: 'FEED-LAYER', name: 'Layer mash', kind: 'feed', itemGroupId: 'ig-feed', uomGroupId: 'u-feed', baseUom: 'kg', priceMinor: 7000, trackBatches: true },
  { id: 'i-dairymeal', sku: 'FEED-DAIRY', name: 'Dairy meal', kind: 'feed', itemGroupId: 'ig-feed', uomGroupId: 'u-feed', baseUom: 'kg', priceMinor: 6000, trackBatches: true },
  { id: 'i-chicks', sku: 'CHICK', name: 'Day-old chicks', kind: 'input', itemGroupId: 'ig-inputs', uomGroupId: 'u-each', baseUom: 'each', priceMinor: 10000, trackBatches: true },
];

const STORES = [
  { id: 's-main', name: 'Main store', location: 'Homestead', inventoryAccountId: 'acc-1200' },
  { id: 's-feed', name: 'Feed store', location: 'Poultry house', inventoryAccountId: 'acc-1200' },
  { id: 's-cold', name: 'Cold room', location: 'Dairy parlour', inventoryAccountId: 'acc-1200' },
  { id: 's-eggs-a', name: 'Layers-2026-A eggs', location: 'Poultry house', inventoryAccountId: 'acc-1200' },
];

const UOM_GROUPS = [
  { id: 'u-egg', name: 'Eggs', baseUom: 'egg', units: [{ uom: 'egg', perBase: 1 }, { uom: 'tray', perBase: 30 }] },
  { id: 'u-feed', name: 'Feed', baseUom: 'kg', units: [{ uom: 'kg', perBase: 1 }, { uom: 'bag', perBase: 50 }] },
  { id: 'u-manure', name: 'Manure', baseUom: 'bag', units: [{ uom: 'bag', perBase: 1 }] },
  { id: 'u-milk', name: 'Milk', baseUom: 'L', units: [{ uom: 'L', perBase: 1 }] },
  { id: 'u-each', name: 'Each', baseUom: 'each', units: [{ uom: 'each', perBase: 1 }] },
];

const DIMENSIONS = [
  { id: 'd-poultry', name: 'Poultry', kind: 'poultry' },
  { id: 'd-dairy', name: 'Dairy', kind: 'dairy' },
  { id: 'd-crops', name: 'Crops', kind: 'crops' },
  { id: 'd-general', name: 'General', kind: 'general' },
];

const GL_RULES = [
  { id: 'gl-1', name: 'Feed inventory → Feeds in store', role: 'inventory', itemGroupId: 'ig-feed', accountId: 'acc-1200', accountCode: '1200', accountName: 'Feeds in store (inventory)' },
  { id: 'gl-2', name: 'Manure sales → By-product sales', role: 'income', itemGroupId: 'ig-byproducts', accountId: 'acc-4100', accountCode: '4100', accountName: 'By-product (manure) sales' },
  { id: 'gl-3', name: 'Feed cost of sales', role: 'cogs', itemGroupId: 'ig-feed', accountId: 'acc-5000', accountCode: '5000', accountName: 'Cost of sales — feed' },
];

// FIFO layers (layer mash + dairy meal) so issuing shows oldest-first costing.
const BATCHES = [
  { id: 'sb-1', itemId: 'i-layermash', storeId: 's-feed', number: 'B-LM-01', qtyMilli: 300000, receivedQtyMilli: 300000, unitCostMinor: 6800, receivedAt: new Date('2026-06-10T08:00:00Z') },
  { id: 'sb-2', itemId: 'i-layermash', storeId: 's-feed', number: 'B-LM-02', qtyMilli: 180000, receivedQtyMilli: 180000, unitCostMinor: 7000, receivedAt: new Date('2026-06-22T08:00:00Z') },
  { id: 'sb-3', itemId: 'i-dairymeal', storeId: 's-feed', number: 'B-DM-01', qtyMilli: 500000, receivedQtyMilli: 500000, unitCostMinor: 5800, receivedAt: new Date('2026-06-12T08:00:00Z') },
];

const RATIONS = [
  { id: 'ration-milking', name: 'Mature milking ration', category: 'milking', lines: [{ id: 'rl-1', itemId: 'i-dairymeal', qtyMilli: 6000 }] },
  { id: 'ration-fresh', name: 'Fresh calver ration', category: 'fresh', lines: [{ id: 'rl-2', itemId: 'i-dairymeal', qtyMilli: 8000 }] },
  { id: 'ration-heifer', name: 'Heifer / growing ration', category: 'heifer', lines: [{ id: 'rl-3', itemId: 'i-dairymeal', qtyMilli: 2000 }] },
];

const COWS = [
  { id: 'cow-1', costCentreId: 'cc-herd', tag: 'KE-100', name: 'Daisy', breed: 'Friesian', status: 'milking', avgDailyLitresMilli: 12000, rationId: 'ration-milking', active: true, carryingMinor: 85000000, acquisitionType: 'bought', acquiredAt: new Date('2024-02-01T06:00:00Z') },
  { id: 'cow-2', costCentreId: 'cc-herd', tag: 'KE-101', name: 'Nyangwe', breed: 'Ayrshire', status: 'milking', avgDailyLitresMilli: 9500, rationId: 'ration-milking', active: true, carryingMinor: 72000000, acquisitionType: 'home-bred' },
  { id: 'cow-3', costCentreId: 'cc-herd', tag: 'KE-102', name: 'Mukami', breed: 'Jersey', status: 'milking', avgDailyLitresMilli: 8000, rationId: 'ration-fresh', active: true, carryingMinor: 60000000, acquisitionType: 'home-bred' },
  { id: 'cow-h1', costCentreId: 'cc-youngstock', tag: 'KE-200', name: 'Subira (heifer)', breed: 'Friesian', status: 'heifer', avgDailyLitresMilli: 0, rationId: 'ration-heifer', active: true, carryingMinor: 38000000, acquisitionType: 'home-bred' },
];

const SILAGE = [
  { id: 'sil-1', name: 'Maize silage — Jan 2026', startDate: new Date('2026-01-20T06:00:00Z'), totalCostMinor: 18000000, periodDays: 180, dailyRateMinor: 100000, perSessionRateMinor: 50000, remainingCostMinor: 12000000, endDate: new Date('2026-07-19T06:00:00Z'), active: true },
];

const FLOCKS = [
  { id: 'fl-a', costCentreId: 'cc-layers-a', storeId: 's-eggs-a', name: 'Layers-2026-A', placedAt: new Date('2026-01-12T06:00:00Z'), chickCount: 1200, aliveCount: 1142, stage: 'laying', investedMinor: 128400000, revenueMinor: 140200000, breakEvenWeek: 31 },
];

const CROP_SEASONS = [
  { id: 'cs-avo', costCentreId: 'cc-avocado', crop: 'avocado', name: 'Avocado 2026', year: 2026, openedAt: new Date('2026-01-05T06:00:00Z'), closed: false, costMinor: 23600000, revenueMinor: 41000000 },
  { id: 'cs-mac', costCentreId: 'cc-macadamia', crop: 'macadamia', name: 'Macadamia 2026', year: 2026, openedAt: new Date('2026-01-05T06:00:00Z'), closed: false, costMinor: 19800000, revenueMinor: 32000000 },
];

const FIXED_ASSETS = [
  { id: 'fa-land', name: 'Farm land (5 acres)', category: 'land', costMinor: 250000000, accumulatedDepnMinor: 0, bookValueMinor: 250000000, acquiredAt: new Date('2020-01-01T06:00:00Z'), usefulLifeYears: 50, method: 'straight-line', salvageMinor: 250000000, status: 'active' },
  { id: 'fa-house', name: 'Poultry houses', category: 'building', costMinor: 80000000, accumulatedDepnMinor: 12000000, bookValueMinor: 68000000, acquiredAt: new Date('2022-06-01T06:00:00Z'), usefulLifeYears: 20, method: 'straight-line', salvageMinor: 8000000, status: 'active' },
  { id: 'fa-equip', name: 'Milking & farm equipment', category: 'equipment', costMinor: 40000000, accumulatedDepnMinor: 8000000, bookValueMinor: 32000000, acquiredAt: new Date('2023-03-01T06:00:00Z'), usefulLifeYears: 8, method: 'reducing-balance', salvageMinor: 4000000, status: 'active' },
];

const ANIMAL_ASSETS = [
  { id: 'aa-avocado', name: 'Avocado orchard (250 trees)', kind: 'orchard', carryingMinor: 180000000 },
  { id: 'aa-macadamia', name: 'Macadamia orchard (180 trees)', kind: 'orchard', carryingMinor: 140000000 },
];

async function isEmpty(table: any): Promise<boolean> {
  const [row] = await db.select({ c: sql<number>`count(*)` }).from(table);
  return Number(row?.c ?? 0) === 0;
}

(async () => {
  try {
    // Owner
    const existing = await db.select().from(users).where(eq(users.email, env.SEED_OWNER_EMAIL)).limit(1);
    if (existing.length === 0) {
      await db.insert(users).values({
        id: uuid(),
        name: env.SEED_OWNER_NAME,
        email: env.SEED_OWNER_EMAIL,
        passwordHash: await hashPassword(env.SEED_OWNER_PASSWORD),
        role: 'owner',
        active: true,
      });
      logger.info(`✅ Seeded owner ${env.SEED_OWNER_EMAIL}`);
    }

    // Chart of accounts (insert only missing codes — idempotent across releases)
    const existingCodes = new Set((await db.select({ code: accounts.code }).from(accounts)).map((r) => r.code));
    const missingAccounts = CHART.filter(([code]) => !existingCodes.has(code as string));
    if (missingAccounts.length > 0) {
      await db.insert(accounts).values(
        missingAccounts.map(([code, name, type, isControl]) => ({ id: `acc-${code}`, code, name, type, isControl })),
      );
      logger.info(`✅ Seeded ${missingAccounts.length} accounts`);
    }
    // Tender split: rename the legacy "Cash & M-Pesa" to "Cash" (M-Pesa is now 1020).
    await db.update(accounts).set({ name: 'Cash' }).where(eq(accounts.code, '1000'));

    // Partners
    if (await isEmpty(businessPartners)) {
      await db.insert(businessPartners).values(PARTNERS.map((p) => ({ ...p, balanceMinor: 0 })));
      logger.info(`✅ Seeded ${PARTNERS.length} partners`);
    }

    // Cost centres
    if (await isEmpty(costCentres)) {
      await db.insert(costCentres).values(COST_CENTRES.map((c) => ({ ...c, active: true })));
      logger.info(`✅ Seeded ${COST_CENTRES.length} cost centres`);
    }

    // Phase 2 master data
    if (await isEmpty(itemGroups)) {
      await db.insert(itemGroups).values(ITEM_GROUPS);
      logger.info(`✅ Seeded ${ITEM_GROUPS.length} item groups`);
    }
    if (await isEmpty(uomGroups)) {
      await db.insert(uomGroups).values(UOM_GROUPS);
      logger.info(`✅ Seeded ${UOM_GROUPS.length} UoM groups`);
    }
    if (await isEmpty(items)) {
      await db.insert(items).values(ITEMS);
      logger.info(`✅ Seeded ${ITEMS.length} items`);
    }
    if (await isEmpty(stores)) {
      await db.insert(stores).values(STORES);
      logger.info(`✅ Seeded ${STORES.length} stores`);
    }
    if (await isEmpty(dimensions)) {
      await db.insert(dimensions).values(DIMENSIONS);
      logger.info(`✅ Seeded ${DIMENSIONS.length} dimensions`);
    }
    if (await isEmpty(glRules)) {
      await db.insert(glRules).values(GL_RULES);
      logger.info(`✅ Seeded ${GL_RULES.length} GL rules`);
    }
    const existingBatchIds = new Set((await db.select({ id: stockBatches.id }).from(stockBatches)).map((r) => r.id));
    const missingBatches = BATCHES.filter((b) => !existingBatchIds.has(b.id));
    if (missingBatches.length > 0) {
      await db.insert(stockBatches).values(missingBatches);
      // Opening-stock receipt movements so the movement ledger reconciles to on-hand.
      await db.insert(stockMovements).values(
        missingBatches.map((b) => ({ id: uuid(), itemId: b.itemId, storeId: b.storeId, batchId: b.id, qtyMilli: b.qtyMilli, direction: 'in', unitCostMinor: b.unitCostMinor })),
      );
      logger.info(`✅ Seeded ${missingBatches.length} stock batches`);
    }

    // Phase 4 enterprises
    if (await isEmpty(rationTemplates)) {
      await db.insert(rationTemplates).values(RATIONS);
      logger.info(`✅ Seeded ${RATIONS.length} ration templates`);
    }
    if (await isEmpty(cows)) {
      await db.insert(cows).values(COWS);
      logger.info(`✅ Seeded ${COWS.length} cows`);
    }
    if (await isEmpty(silageBatches)) {
      await db.insert(silageBatches).values(SILAGE);
      logger.info(`✅ Seeded ${SILAGE.length} silage batch`);
    }
    if (await isEmpty(flocks)) {
      await db.insert(flocks).values(FLOCKS);
      logger.info(`✅ Seeded ${FLOCKS.length} flock`);
    }
    if (await isEmpty(cropSeasons)) {
      await db.insert(cropSeasons).values(CROP_SEASONS);
      logger.info(`✅ Seeded ${CROP_SEASONS.length} crop seasons`);
    }

    // Phase 5 assets
    if (await isEmpty(fixedAssets)) {
      await db.insert(fixedAssets).values(FIXED_ASSETS);
      logger.info(`✅ Seeded ${FIXED_ASSETS.length} fixed assets`);
    }
    if (await isEmpty(animalAssets)) {
      await db.insert(animalAssets).values(ANIMAL_ASSETS);
      logger.info(`✅ Seeded ${ANIMAL_ASSETS.length} animal assets`);
    }

    // Opening balances — a single balanced journal that opens the books and
    // reconciles the GL to the registers: 1500−1510 = fixed-asset book value
    // (370M−20M), 1300 = biological register (herd 255M + flock 128.4M + orchards
    // 320M), 1200 = the seeded stock layers (6.2M). Owner's capital is the plug.
    const [ob] = await db.select().from(documents).where(eq(documents.number, 'OB-0001'));
    if (!ob) {
      await postDocument(
        {
          docType: 'JOURNAL_ENTRY',
          number: 'OB-0001',
          date: new Date('2026-01-01T06:00:00Z').toISOString(),
          memo: 'Opening balances',
          lines: [
            { accountCode: '1000', drMinor: 28_600_000, crMinor: 0 },
            { accountCode: '1010', drMinor: 54_000_000, crMinor: 0 },
            { accountCode: '1200', drMinor: 6_200_000, crMinor: 0 },
            { accountCode: '1300', drMinor: 703_400_000, crMinor: 0 },
            { accountCode: '1500', drMinor: 370_000_000, crMinor: 0 },
            { accountCode: '1510', drMinor: 0, crMinor: 20_000_000 },
            { accountCode: '2500', drMinor: 0, crMinor: 11_000_000 },
            { accountCode: '3000', drMinor: 0, crMinor: 1_131_200_000 },
          ],
        },
        { name: 'system' },
      );
      logger.info('✅ Seeded opening balances (OB-0001)');
    }
    void boms; // boms seeded on demand via the app

    logger.info('Seed complete 🌱');
  } catch (err) {
    logger.error({ err }, 'Seed failed');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
