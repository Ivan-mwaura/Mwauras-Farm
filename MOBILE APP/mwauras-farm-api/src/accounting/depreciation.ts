import { eq } from 'drizzle-orm';
import { fixedAssets } from '../db/schema';
import type { Tx } from './posting';

/**
 * Compute and book one PERIOD (monthly) of depreciation for every active fixed
 * asset, updating its accumulated depreciation + book value. Returns the total
 * to post (Dr Depreciation / Cr Accumulated depreciation). Never depreciates an
 * asset below its salvage value.
 */
export async function runDepreciation(tx: Tx, _date: Date): Promise<number> {
  const assets = await tx.select().from(fixedAssets).where(eq(fixedAssets.status, 'active'));
  let total = 0;

  for (const a of assets) {
    const life = Math.max(1, a.usefulLifeYears);
    const floor = a.bookValueMinor - a.salvageMinor; // can't depreciate past salvage
    if (floor <= 0) continue;

    const monthly =
      a.method === 'reducing-balance'
        ? Math.round((a.bookValueMinor * (2 / life)) / 12) // double-declining balance
        : Math.round((a.costMinor - a.salvageMinor) / life / 12); // straight-line

    const charge = Math.min(Math.max(0, monthly), floor);
    if (charge <= 0) continue;

    total += charge;
    await tx
      .update(fixedAssets)
      .set({ accumulatedDepnMinor: a.accumulatedDepnMinor + charge, bookValueMinor: a.bookValueMinor - charge })
      .where(eq(fixedAssets.id, a.id));
  }
  return total;
}
