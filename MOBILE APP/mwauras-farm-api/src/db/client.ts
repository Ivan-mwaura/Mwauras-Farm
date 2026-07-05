import mysql from 'mysql2/promise';
import { drizzle } from 'drizzle-orm/mysql2';
import { env } from '../config/env';
import { DB_POOL_SIZE } from '../config/constants';
import { logger } from '../shared/logger';
import * as schema from './schema';

/**
 * Single MySQL connection pool for the whole process (Passenger runs one Node
 * process). Pool size is bounded to respect shared-host connection limits.
 */
export const pool = mysql.createPool({
  uri: env.DATABASE_URL,
  connectionLimit: DB_POOL_SIZE,
  waitForConnections: true,
  queueLimit: 0,
  enableKeepAlive: true,
  // Money & quantities are bigint minor/milli units — keep them as JS numbers.
  supportBigNumbers: true,
  bigNumberStrings: false,
});

export const db = drizzle(pool, { schema, mode: 'default' });

export async function pingDatabase(): Promise<boolean> {
  try {
    const conn = await pool.getConnection();
    await conn.ping();
    conn.release();
    return true;
  } catch (err) {
    logger.error({ err }, 'Database ping failed');
    return false;
  }
}

export async function closePool(): Promise<void> {
  await pool.end();
}
