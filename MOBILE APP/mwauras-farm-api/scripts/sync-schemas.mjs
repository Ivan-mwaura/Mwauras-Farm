/**
 * Copies the app's Zod schemas (the single source of truth) into the backend.
 * The backend copies are GENERATED — never hand-edit them. When a validation
 * rule changes in the app, run:  npm run sync:schemas
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SRC = join(here, '..', '..', 'mwauras-farm', 'src', 'schemas');
const DEST = join(here, '..', 'src', 'schemas');

const BANNER =
  '/**\n' +
  ' * ⚠️  AUTO-COPIED from the app (mwauras-farm/src/schemas) — DO NOT EDIT HERE.\n' +
  ' * Change the rule in the app, then run:  npm run sync:schemas\n' +
  ' */\n\n';

if (!existsSync(SRC)) {
  console.error(`❌ App schemas not found at ${SRC}`);
  process.exit(1);
}
if (!existsSync(DEST)) mkdirSync(DEST, { recursive: true });

const files = readdirSync(SRC).filter((f) => f.endsWith('.ts'));
for (const f of files) {
  const content = readFileSync(join(SRC, f), 'utf8');
  writeFileSync(join(DEST, f), BANNER + content);
  console.log(`  synced ${f}`);
}
console.log(`✅ Synced ${files.length} schema file(s) from the app.`);
