import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

/**
 * Drizzle Kit config — the schema in code is the single source of truth.
 * `npm run db:generate` diffs the schema and writes versioned SQL migrations;
 * `npm run db:migrate` applies pending ones (idempotent, ordered).
 */
export default defineConfig({
  schema: './src/db/schema/index.ts',
  out: './src/db/migrations',
  dialect: 'mysql',
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  verbose: true,
  strict: true,
});
