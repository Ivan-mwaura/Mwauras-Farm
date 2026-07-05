import { eq } from 'drizzle-orm';
import { db } from '../db/client';
import { systemSettings } from '../db/schema';
import { Conflict } from '../shared/errors/AppError';

/**
 * Accounting period lock. Closing a period stores a lock date; the posting engine
 * then refuses to post (or void) anything dated on or before it — so a reported,
 * signed-off period can never be silently changed. Stored as a single setting row.
 */
const LOCK_KEY = 'period_lock_date';

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function getLockDate(exec: any = db): Promise<Date | null> {
  const [row] = await exec.select().from(systemSettings).where(eq(systemSettings.id, LOCK_KEY));
  return row?.value ? new Date(row.value) : null;
}

export async function setLockDate(date: Date | null, exec: any = db): Promise<void> {
  const value = date ? date.toISOString() : null;
  await exec.insert(systemSettings).values({ id: LOCK_KEY, value }).onDuplicateKeyUpdate({ set: { value } });
}

/** Throws if `date` falls in a closed period. PERIOD_CLOSE itself is exempt. */
export async function assertPeriodOpen(date: Date, exec: any = db): Promise<void> {
  const lock = await getLockDate(exec);
  if (lock && date.getTime() <= lock.getTime()) {
    throw Conflict(`Period is closed through ${lock.toISOString().slice(0, 10)} — cannot post or void on or before that date`);
  }
}
