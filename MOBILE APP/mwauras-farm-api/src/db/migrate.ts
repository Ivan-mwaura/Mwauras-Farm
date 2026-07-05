import { migrate } from 'drizzle-orm/mysql2/migrator';
import { db, pool } from './client';
import { logger } from '../shared/logger';

/** Applies pending migrations in order (idempotent). Run on every deploy. */
(async () => {
  try {
    logger.info('Running migrations…');
    await migrate(db, { migrationsFolder: 'src/db/migrations' });
    logger.info('✅ Migrations complete');
  } catch (err) {
    logger.error({ err }, 'Migration failed');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
