# Mwaura's Farm — Backend API

REST API for the Mwaura's Farm system. **Express + TypeScript + Drizzle ORM + MySQL.**
The mobile app is the contract: this API implements `mwauras-farm/src/api/endpoints.ts`
and returns the exact shapes the app's mock server returns, so swapping the app
from mock → live is just setting `EXPO_PUBLIC_API_URL`.

## Stack & principles
- **Single source of truth** in MySQL. Server-side accounting engine (later phases).
- Money = integer **minor units**; quantity = **×1000 milli**; never floats.
- Validated env (fail-fast), JWT auth, helmet/CORS/rate-limit/compression, pino logging.
- **Modular**: each domain is its own folder (`src/modules/<name>/` with `routes`,
  `controller`, `service`, `schema`). Schema is grouped under `src/db/schema/`.

## Project layout
```
src/
 ├─ config/        validated env + constants
 ├─ db/            client (mysql2 pool + drizzle), schema/, migrations/, migrate.ts, seed.ts
 ├─ middleware/    error, validate (zod), auth (JWT), rate-limit
 ├─ modules/       auth/ · health/   (+ one folder per module as we build)
 ├─ routes/        mounts every module router
 ├─ shared/        errors, http helpers, utils (jwt/password/id), logger, types
 ├─ app.ts         configured Express app
 └─ server.ts      bootstrap + graceful shutdown
```

## Run it locally

Prereqs: Node 20+, a local MySQL (this project assumes `root` / `feliscar`).

```bash
npm install
npm run db:generate     # create migration SQL from the schema (already done for Phase 0)
npm run db:migrate      # apply migrations to the local DB (auto-creates tables)
npm run db:seed         # create the owner login
npm run dev             # start on http://localhost:4000 (hot reload)
```

> The DB `mwauras_farm` must exist. Create it once in MySQL Workbench, or:
> `CREATE DATABASE IF NOT EXISTS mwauras_farm;`

Seeded login: **mwaura@mwaurasfarm.co.ke** / **farm1234** (from `.env`).

## Testing with Postman
Import both files from `postman/`:
- `mwauras-farm.postman_collection.json`
- `mwauras-farm.postman_environment.json` → select the **"Mwaura's Farm — Local"** environment.

Run **Auth → Login** first; its test script stores `{{token}}` + `{{refreshToken}}`
into the environment, and the collection uses `{{token}}` as a bearer for every
other request. We extend this collection module by module.

## Endpoints

**Phase 0 — foundation**
| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | – | Liveness + DB ping |
| POST | `/auth/login` | – | `{ token, refreshToken, user }` |
| POST | `/auth/refresh` | – | New tokens from a refresh token |

**Phase 1 — accounting core** (all require a bearer token)
| Method | Path | Purpose |
|---|---|---|
| POST | `/documents` | **Post a document** → balanced journal in one transaction |
| GET | `/documents` | List/filter posted documents (`?type&from&to&limit`) |
| GET | `/documents/:id` | One document + lines + its journal |
| POST | `/documents/:id/void` | Reverse a posted document (reversing entry) |
| POST | `/payments` | Incoming/outgoing payment (posts its own journal) |
| GET | `/accounts` | Chart of accounts |
| GET | `/partners`, `/partners/:id`, `/:id/statement`, `/:id/aging` | Partners (read) |
| GET | `/cost-centres` | Cost centres (read) |
| GET | `/journals`, `/journals/:id` | Journal register + detail |
| GET | `/ledger/:id` | Account ledger (by id or code) + running balance |
| GET | `/subledger/:id` | Partner sub-ledger + running balance |
| GET | `/reports/trial-balance` | Trial balance (always balances) |

> The ledger, sub-ledgers and trial balance are **computed from journal lines**,
> so they reconcile by construction (control account = sum of its sub-ledgers).

**Phase 2 — master data CRUD + inventory (FIFO)** (bearer token)
| Method | Path | Purpose |
|---|---|---|
| GET/POST/PATCH/DELETE | `/accounts`, `/partners`, `/cost-centres`, `/items`, `/item-groups`, `/gl-rules`, `/stores`, `/uom-groups`, `/dimensions`, `/boms`, `/users` | Full CRUD per entity (generic factory) |
| GET | `/stock/batches`, `/stock/movements` | FIFO cost layers & movements (read) |

Inventory writes happen **through posting**: a **GRPO** creates a cost layer
(`Dr Inventory / Cr GRNI`); a **Goods Issue** consumes layers **oldest-first
(FIFO)** and posts `Dr COGS / Cr Inventory` at the resulting cost.

**GL determination is configurable** (`src/accounting/glDetermination.ts`): the
income/COGS/inventory accounts resolve from `gl_rules` → item-group defaults →
store overrides → fallback. e.g. selling a by-product item credits **4100**
(its group's income account), not the default sales account.

**Phase 3 — purchases & sales (full cycle)**
| Method | Path | Purpose |
|---|---|---|
| GET | `/reports/aging?direction=receivable\|payable` | Open-item aging by bucket |
| GET | `/partners/:id/aging` | One partner's aging (direction by kind) |
| GET | `/partners/:id/statement` | Documents + running balance |

- **PO** posts memo-only (no journal). **GRPO** (`Dr Inventory/Cr GRNI`) →
  **A/P invoice** (`Dr GRNI/Cr Payables`) clears **GRNI** for matched pairs.
- **Aging** is **open-item**: each partner's invoices are paid down oldest-first
  by their payments, and the remaining outstanding is bucketed by invoice age
  (`current / 1–30 / 31–60 / 60+`). Computed from posted documents — always
  correct, survives voids.

**Phase 4 — enterprises (poultry · dairy · crops)** (bearer token)
| Method | Path | Purpose |
|---|---|---|
| GET | `/flocks`, `/flocks/:id`, `/egg-records` | Poultry reads |
| POST | `/flock-open` | Create cost centre + flock asset + capitalise |
| CRUD | `/cows`, `/ration-templates`, `/crop-seasons` | Enterprise master data |
| GET | `/milk-records`, `/silage-batches`, `/silage-batches/:id` | Dairy reads |
| POST | `/milk-session` | Per-cow litres + production document |
| POST | `/feed-issue` | **Concentrate (FIFO) + forage (silage pool)** → `Dr Cost of milk / Cr Feed inventory + Cr Silage prepayment` |
| POST | `/silage-batches` | Record silage → capitalise prepayment (`Dr 1210 / Cr Cash`) |
| POST | `/silage-extend` | **Re-spread** remaining forward (IAS 8) or **write off** |

The **dairy costing engine** (`src/accounting/dairy.ts`): concentrate is consumed
from FIFO stock at real cost; forage is drawn from the silage **prepayment
cost-pool** at its amortised per-session rate; extending a batch re-spreads the
**remaining** balance over the new period (posted journals untouched).

**Phase 5 — assets & reports** (bearer token)
| Method | Path | Purpose |
|---|---|---|
| CRUD | `/fixed-assets` | Depreciating fixed assets |
| GET | `/assets/biological` | Biological register (computed herd + flocks + orchards) |
| POST | `/documents` `DEPRECIATION_RUN` | **Compute + post** one period's depreciation (`Dr 6030 / Cr 1510`), updating each asset |
| GET | `/dashboard` | Farm-value / month-profit / owed / cash summary |
| GET | `/reports/pnl?costCentreId=` | Profit & Loss (whole-farm or per project) |
| GET | `/reports/balance-sheet` | Balance sheet (balances by construction) |
| GET | `/reports/projects` | Per-cost-centre profitability |
| GET | `/reports/dairy-per-cow` | Per-cow yield & cost/litre |
| GET | `/reports/crop-season` | Crop-season profitability |
| GET | `/reports/stock-audit` | Booked-vs-counted stock |

All reports are **computed from journal lines** (`reports.service.ts`) — nothing
is stored twice. The **depreciation engine** (`depreciation.ts`) does straight-line
or double-declining-balance, never below salvage. Asset events post via GL rules:
`APPRECIATION_RUN` (`Dr 1300 / Cr 4200`), `ASSET_IMPAIRMENT` (`Dr 6040 / Cr 1300`),
`ASSET_DISPOSAL` (`Dr Cash / Cr asset`). The seed opens the books with a single
balanced **opening-balance journal** (`OB-0001`) so the GL reconciles to the
registers (`1500−1510` = fixed-asset book value, `1300` = biological register).

**Phase 6 — hardening** (local; cPanel deploy deferred until the frontend is wired)
| Method | Path | Purpose |
|---|---|---|
| GET | `/audit` | Immutable audit trail (owner/manager) — `?entity&entityId&limit` |
| GET | `/periods/lock` | Current period-lock date |
| POST | `/documents` `PERIOD_CLOSE` | **Locks the books** at the document's date (no journal, audited as `close`) |

- **Period lock**: a `PERIOD_CLOSE` document stores a lock date; the posting
  engine then **refuses to post or void** anything dated on or before it
  (`409` — *period is closed*). A reported, signed-off period can't be changed.
- **Security**: helmet, `x-powered-by` off, CORS credentials only when origins
  are locked (not `*`), `1mb` body cap, a **write-rate-limiter** on
  POST/PATCH/PUT/DELETE, auth brute-force limiter, generic auth errors (no hash
  leak, inactive-account block), no stack leaks in prod, process-level
  `unhandledRejection`/`uncaughtException` handlers, graceful shutdown.
- **Production env guard**: in `NODE_ENV=production` the app **fails fast at boot**
  if JWT secrets are `<24` chars, `CORS_ORIGIN` is `*`, or the seed owner password
  is still the default.

**Enterprise event docTypes** (posted through `POST /documents`, handled in
`src/accounting/docEffects.ts`)
| docType | Effect |
|---|---|
| `STOCK_TRANSFER` | FIFO-move stock `storeId → toStoreId`, preserving cost (no P&L) |
| `STOCK_AUDIT` | Reconcile on-hand to the counted qty; post variance (`Dr 6050 / Cr inventory` shrinkage, or reverse for a gain); records a `stock_count` that feeds `/reports/stock-audit` |
| `CROP_SEASON` | Create the season's cost centre + `crop_season` record |
| `MORTALITY` | Decrement `flock.aliveCount`; insert a `mortality` row |
| `PROD_RECEIPT` (poultry, with `eggs`+`flockId`) | Append an `egg_record` so the flock's egg register grows |

## Shared validation schemas
The Zod schemas are owned by the app (`mwauras-farm/src/schemas`). They're copied
here by `npm run sync:schemas` — **never edit `src/schemas/*` by hand**; change the
app, then re-sync. This keeps client and server validation identical.

## Scripts
| Script | Does |
|---|---|
| `npm run dev` | Hot-reload dev server (tsx + nodemon) |
| `npm run build` / `start` | Compile to `dist/` / run compiled |
| `npm run db:generate` | Generate a migration from schema changes |
| `npm run db:migrate` | Apply pending migrations |
| `npm run db:seed` | Seed the owner user |
| `npm run db:studio` | Drizzle Studio (browse the DB) |
| `npm run typecheck` | `tsc --noEmit` |

## Deployment (cPanel, later)
Build locally → upload `dist/` + `package.json` → NPM install in cPanel →
set production `.env` (DB on `localhost`, strong JWT secrets, `CORS_ORIGIN` =
the app origin) → `npm run db:migrate` on the server → start the Node app on
`mwaurasfarm.renvellelimited.co.ke` → point the app's `EXPO_PUBLIC_API_URL` at it.
```
