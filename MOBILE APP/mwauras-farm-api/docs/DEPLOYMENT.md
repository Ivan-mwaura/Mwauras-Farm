# Mwaura's Farm API — cPanel Deployment Runbook (MVP)

Deploy the backend to shared cPanel hosting (CloudLinux "Setup Node.js App" /
Passenger). Follow top to bottom. **You do the cPanel clicks; nothing here needs a
developer.** At the end you'll open `https://mwaurasfarm.renvellelimited.co.ke/health`
and see the API respond.

**What you already have**
- cPanel access · Node.js supported (use the newest version offered) · MySQL.
- Subdomain **mwaurasfarm.renvellelimited.co.ke** is live (it pings).
- The deploy file: **`mwauras-farm-api-deploy.zip`** (in the `MOBILE APP` folder). It
  contains the built app — no `node_modules`, no secrets.

---

## STEP 1 — Create the MySQL database (Databases → "MySQL® Databases")

1. **Create New Database** → name it `mwauras_farm` → **Create Database**.
   cPanel prefixes it, so the real name becomes e.g. `renvelle_mwauras_farm`. **Write it down.**
2. Scroll to **MySQL Users → Add New User** → username `mwauras` → click
   **Password Generator**, generate one, **tick "I have copied…", copy it and save it.**
   Real username becomes e.g. `renvelle_mwauras`. **Create User.**
   *(Tip: if the generated password has symbols like `@ : / #`, generate again until it's
   letters+digits only — symbols break the connection string.)*
3. **Add User To Database** → pick the user + the database → **Add** →
   on the privileges page tick **ALL PRIVILEGES** → **Make Changes**.

You now have three things — keep them:
- DB name: `renvelle_mwauras_farm`
- DB user: `renvelle_mwauras`
- DB password: `••••••••`

---

## STEP 2 — Upload the code (Files → "File Manager")

1. Go to your home folder (the one that contains `public_html`).
2. **+ Folder** → create `mwauras-farm-api`. Open it.
3. **Upload** → choose `mwauras-farm-api-deploy.zip` → wait for 100%.
4. Back in File Manager, select the zip → **Extract** → into the same
   `mwauras-farm-api` folder. You should now see `package.json`, `dist`, `src`, etc.
5. Delete the `.zip` afterwards (optional, keeps things tidy).

> Keep the app in `mwauras-farm-api` at the **home level — NOT inside `public_html`**.
> The app is served through Passenger, not as web files, so your code and secrets stay private.

---

## STEP 3 — Create the `.env` file (secrets & DB connection)

In **File Manager**, inside `mwauras-farm-api`:

1. **+ File** → name it exactly `.env` → **Create**.
2. Select `.env` → **Edit** → paste the block below, **filling in your DB details from Step 1**,
   then **Save Changes**.

```
NODE_ENV=production
DATABASE_URL=mysql://renvelle_mwauras:YOUR_DB_PASSWORD@localhost:3306/renvelle_mwauras_farm
JWT_ACCESS_SECRET=e09562ed177048fb6d9c9b71ce8d1721c398fdc78f16da152aecdf3a2e53c25c
JWT_REFRESH_SECRET=4cf3bd5a7d2c9488cc5fb523af2bffce4ab51f53e9d74d584139ff7067ac32fa
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL=7d
CORS_ORIGIN=https://mwaurasfarm.renvellelimited.co.ke
SEED_OWNER_EMAIL=mwaura@mwaurasfarm.co.ke
SEED_OWNER_PASSWORD=pNshTMnXVcX57
SEED_OWNER_NAME=Mzee Mwaura
```

- Replace `renvelle_mwauras`, `YOUR_DB_PASSWORD`, `renvelle_mwauras_farm` with **your**
  Step-1 values.
- The two JWT secrets and the owner password above are freshly generated for you — you can
  keep them or replace with your own (JWT secrets must be long; the owner password must NOT
  be `farm1234`, or the app refuses to start — that's a safety feature).
- **This is your login:** email `mwaura@mwaurasfarm.co.ke`, password `pNshTMnXVcX57`
  (change it later inside the app).

---

## STEP 4 — Create the Node.js application (Software → "Setup Node.js App")

1. **Create Application.**
2. **Node.js version:** pick the **newest** in the list (e.g. 20.x or higher).
3. **Application mode:** **Production**.
4. **Application root:** `mwauras-farm-api` (the folder from Step 2).
5. **Application URL:** choose **mwaurasfarm.renvellelimited.co.ke** from the dropdown.
6. **Application startup file:** `dist/server.js`
7. Click **Create**. cPanel builds a private Node environment for the app.

---

## STEP 5 — Install, migrate & seed

**5a. Install dependencies**
On the Node.js App page (Software → Setup Node.js App → your app), click
**"Run NPM Install"**. Wait until it finishes (a minute or two).

**5b. Open a terminal in the app's environment**
On the same page, near the top, cPanel shows a command like:
```
source /home/renvelle/nodevenv/mwauras-farm-api/20/bin/activate && cd /home/renvelle/mwauras-farm-api
```
Copy **your** exact command. Then open **cPanel → Advanced → Terminal**, paste it, press Enter.
(You are now "inside" the app with the right Node version and its `.env`.)

**5c. Create the tables, then load the starting data**
Run these two, one at a time:
```
node dist/db/migrate.js
```
→ expect `✅ Migrations complete`.
```
node dist/db/seed.js
```
→ expect `Seed complete 🌱`.

> If `migrate` says `DATABASE_URL is required`, your `.env` isn't being read — make sure the
> `.env` file is in `mwauras-farm-api` and you `cd`'d into that folder (the command in 5b does).

---

## STEP 6 — Start it & turn on HTTPS

1. Back on the **Setup Node.js App** page → click **Restart** (or Stop then Start).
2. Turn on SSL: **cPanel → Security → SSL/TLS Status** → tick the subdomain →
   **Run AutoSSL**. Wait a minute for the padlock (Let's Encrypt).

---

## STEP 7 — Confirm it's live ✅

1. In a browser open:
   **https://mwaurasfarm.renvellelimited.co.ke/health**
   You should see: `{"ok":true,"db":"up","uptime":…,"timestamp":"…"}`
2. Test login (Postman, or set the Postman environment `baseUrl` to the URL above):
   `POST https://mwaurasfarm.renvellelimited.co.ke/auth/login`
   body `{ "email": "mwaura@mwaurasfarm.co.ke", "password": "pNshTMnXVcX57" }`
   → you get back a `token`, `refreshToken`, and `user`.

If both work, **the backend is live.** 🎉

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| Browser shows a cPanel/"Index of" page, not JSON | Application URL isn't pointing at the app, or startup file wrong. Re-check Step 4 (URL = subdomain, startup = `dist/server.js`), then Restart. |
| 503 / "We're sorry…" Passenger error | App crashed on boot. In the app folder look at `stderr.log` (File Manager) or run `node dist/server.js` in the terminal to see the error. |
| `Invalid environment variables` in the log | A production guard tripped: JWT secret too short, `CORS_ORIGIN` is `*`, or owner password is `farm1234`. Fix `.env`, Restart. |
| `Access denied` / DB connection error | `DATABASE_URL` wrong — check the DB name, user (both are prefixed), password, and that the user was **added to the database with ALL PRIVILEGES** (Step 1.3). |
| `/health` says `"db":"down"` | Same as above — the app runs but can't reach MySQL. |
| Health works over http but not https | AutoSSL not finished — re-run it (Step 6.2), wait a few minutes. |

## Updating the backend later (new build)

1. On your PC: `npm run build` in `mwauras-farm-api`, then re-make the deploy zip.
2. Upload + extract into `mwauras-farm-api` (overwrite).
3. Terminal (Step 5b): `node dist/db/migrate.js` (applies any new migrations).
   **Do NOT re-run the seed** on a live DB — it's for first install only.
4. Setup Node.js App → **Restart**.
