"""Generate the cPanel deployment runbook as a Word document.
Run: python generate-deployment-guide.py  (needs: pip install python-docx)
Regenerate any time DEPLOYMENT.md changes."""
from docx import Document
from docx.shared import Pt, RGBColor, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH

GREEN = RGBColor(0x2E, 0x7D, 0x32)
GREY = RGBColor(0x55, 0x55, 0x55)
CODEBG = RGBColor(0xF2, 0xF2, 0xF2)

doc = Document()
style = doc.styles['Normal']
style.font.name = 'Calibri'
style.font.size = Pt(11)


def h1(t):
    p = doc.add_heading(t, level=1)
    for r in p.runs:
        r.font.color.rgb = GREEN
    return p


def h2(t):
    return doc.add_heading(t, level=2)


def para(t='', bold=False, italic=False, color=None, size=None):
    p = doc.add_paragraph()
    r = p.add_run(t)
    r.bold = bold
    r.italic = italic
    if color:
        r.font.color.rgb = color
    if size:
        r.font.size = Pt(size)
    return p


def bullet(t, level=0):
    p = doc.add_paragraph(style='List Bullet')
    p.paragraph_format.left_indent = Inches(0.25 + 0.25 * level)
    p.add_run(t)
    return p


def num(t):
    p = doc.add_paragraph(style='List Number')
    p.add_run(t)
    return p


def code(lines):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Inches(0.3)
    r = p.add_run(lines)
    r.font.name = 'Consolas'
    r.font.size = Pt(9.5)
    r.font.color.rgb = RGBColor(0x1A, 0x1A, 0x1A)
    return p


def note(t):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Inches(0.2)
    r = p.add_run('▸ ' + t)
    r.italic = True
    r.font.color.rgb = GREY
    r.font.size = Pt(10)
    return p


# ── Title ──────────────────────────────────────────────────────────────────
t = doc.add_heading("Mwaura's Farm — Backend Deployment Guide", 0)
for r in t.runs:
    r.font.color.rgb = GREEN
para('cPanel shared hosting (Node.js / Passenger) · MVP', italic=True, color=GREY)
para("Follow this top to bottom. You do the cPanel clicks — nothing here needs a "
     "developer. At the end you open your /health URL and see the API respond.")
para()

para('What you already have', bold=True)
bullet('cPanel access · Node.js supported (use the newest version) · MySQL.')
bullet('Subdomain mwaurasfarm.renvellelimited.co.ke is live (it pings).')
bullet('The deploy file: mwauras-farm-api-deploy.zip (in the MOBILE APP folder). '
       'Built app, no node_modules, no secrets.')

# ── Step 1 ─────────────────────────────────────────────────────────────────
h1('Step 1 — Create the MySQL database')
para('cPanel → Databases → "MySQL® Databases".', italic=True, color=GREY)
num('Create New Database → name it mwauras_farm → Create. It becomes e.g. '
    'renvelle_mwauras_farm. Write it down.')
num('MySQL Users → Add New User → username mwauras → Password Generator → copy & '
    'save the password. Becomes e.g. renvelle_mwauras. Create User.')
num('Add User To Database → pick the user + database → tick ALL PRIVILEGES → Make Changes.')
note('If the generated password has symbols (@ : / #), regenerate until it is '
     'letters+digits only — symbols break the connection string.')
para('Keep these three:', bold=True)
bullet('DB name: renvelle_mwauras_farm')
bullet('DB user: renvelle_mwauras')
bullet('DB password: ••••••••')

# ── Step 2 ─────────────────────────────────────────────────────────────────
h1('Step 2 — Upload the code')
para('cPanel → Files → "File Manager".', italic=True, color=GREY)
num('Go to your home folder (the one containing public_html).')
num('+ Folder → create mwauras-farm-api. Open it.')
num('Upload → choose mwauras-farm-api-deploy.zip → wait for 100%.')
num('Select the zip → Extract → into the same folder. You should see package.json, '
    'dist, src, etc. Delete the zip afterwards (optional).')
note('Keep the app at HOME level, NOT inside public_html. It is served through '
     'Passenger, so your code and secrets stay private.')

# ── Step 3 ─────────────────────────────────────────────────────────────────
h1('Step 3 — Create the .env file (secrets & DB connection)')
para('In File Manager, inside mwauras-farm-api:', italic=True, color=GREY)
num('+ File → name it exactly .env → Create.')
num('Select .env → Edit → paste the block below, fill in your DB details from Step 1, '
    'then Save Changes.')
code(
    "NODE_ENV=production\n"
    "DATABASE_URL=mysql://renvelle_mwauras:YOUR_DB_PASSWORD@localhost:3306/renvelle_mwauras_farm\n"
    "JWT_ACCESS_SECRET=e09562ed177048fb6d9c9b71ce8d1721c398fdc78f16da152aecdf3a2e53c25c\n"
    "JWT_REFRESH_SECRET=4cf3bd5a7d2c9488cc5fb523af2bffce4ab51f53e9d74d584139ff7067ac32fa\n"
    "JWT_ACCESS_TTL=15m\n"
    "JWT_REFRESH_TTL=7d\n"
    "CORS_ORIGIN=https://mwaurasfarm.renvellelimited.co.ke\n"
    "SEED_OWNER_EMAIL=mwaura@mwaurasfarm.co.ke\n"
    "SEED_OWNER_PASSWORD=pNshTMnXVcX57\n"
    "SEED_OWNER_NAME=Mzee Mwaura"
)
bullet('Replace renvelle_mwauras, YOUR_DB_PASSWORD, renvelle_mwauras_farm with your '
       'Step-1 values.')
bullet('The JWT secrets and owner password above are freshly generated. The app refuses '
       'to start if JWT secrets are short, CORS is "*", or the owner password is farm1234 '
       '— a safety feature.')
para('This is your app login: mwaura@mwaurasfarm.co.ke / pNshTMnXVcX57 '
     '(change it later inside the app).', bold=True)

# ── Step 4 ─────────────────────────────────────────────────────────────────
h1('Step 4 — Create the Node.js application')
para('cPanel → Software → "Setup Node.js App" → Create Application.', italic=True, color=GREY)
bullet('Node.js version: newest offered (e.g. 20.x+).')
bullet('Application mode: Production.')
bullet('Application root: mwauras-farm-api')
bullet('Application URL: mwaurasfarm.renvellelimited.co.ke (from the dropdown).')
bullet('Application startup file: dist/server.js')
para('Click Create. cPanel builds a private Node environment for the app.')

# ── Step 5 ─────────────────────────────────────────────────────────────────
h1('Step 5 — Install, migrate & seed')
para('5a. Install dependencies', bold=True)
para('On the Node.js App page click "Run NPM Install". Wait until it finishes.')
para('5b. Open a terminal in the app environment', bold=True)
para('The app page shows a command like the one below — copy YOURS. Then cPanel → '
     'Advanced → Terminal, paste it, press Enter.')
code("source /home/renvelle/nodevenv/mwauras-farm-api/20/bin/activate && cd /home/renvelle/mwauras-farm-api")
para('5c. Create the tables, then load the starting data', bold=True)
para('Run these one at a time:')
code("node dist/db/migrate.js      →  expect  ✅ Migrations complete")
code("node dist/db/seed.js         →  expect  Seed complete 🌱")
note('If migrate says "DATABASE_URL is required", the .env is not being read — make '
     'sure it is in mwauras-farm-api and you cd\'d into that folder (the 5b command does).')

# ── Step 6 ─────────────────────────────────────────────────────────────────
h1('Step 6 — Start it & turn on HTTPS')
num('Setup Node.js App page → Restart (or Stop then Start).')
num('cPanel → Security → SSL/TLS Status → tick the subdomain → Run AutoSSL. '
    'Wait a minute for the padlock.')

# ── Step 7 ─────────────────────────────────────────────────────────────────
h1('Step 7 — Confirm it is live ✅')
num('Browser → https://mwaurasfarm.renvellelimited.co.ke/health')
code('{"ok":true,"db":"up","uptime":…,"timestamp":"…"}')
num('Test login (Postman): POST https://mwaurasfarm.renvellelimited.co.ke/auth/login')
code('{ "email": "mwaura@mwaurasfarm.co.ke", "password": "pNshTMnXVcX57" }')
para('You get back token, refreshToken and user. If both work, the backend is live. 🎉',
     bold=True, color=GREEN)

# ── Troubleshooting ────────────────────────────────────────────────────────
h1('Troubleshooting')
tbl = doc.add_table(rows=1, cols=2)
tbl.style = 'Light Grid Accent 1'
tbl.rows[0].cells[0].paragraphs[0].add_run('Symptom').bold = True
tbl.rows[0].cells[1].paragraphs[0].add_run('Fix').bold = True
rows = [
    ('cPanel / "Index of" page instead of JSON',
     'Application URL not pointing at the app, or wrong startup file. Re-check Step 4 '
     '(URL = subdomain, startup = dist/server.js), then Restart.'),
    ('503 / "We\'re sorry…" Passenger error',
     'App crashed on boot. Check stderr.log in the app folder, or run node dist/server.js '
     'in the terminal to see the error.'),
    ('"Invalid environment variables" in the log',
     'A production guard tripped: JWT secret too short, CORS_ORIGIN is "*", or owner '
     'password is farm1234. Fix .env, Restart.'),
    ('Access denied / DB connection error',
     'DATABASE_URL wrong — check the prefixed DB name & user, the password, and that the '
     'user has ALL PRIVILEGES on the DB (Step 1.3).'),
    ('/health says "db":"down"',
     'Same as above — app runs but cannot reach MySQL.'),
    ('Works on http but not https',
     'AutoSSL not finished — re-run it (Step 6.2), wait a few minutes.'),
]
for a, b in rows:
    c = tbl.add_row().cells
    c[0].paragraphs[0].add_run(a)
    c[1].paragraphs[0].add_run(b)

# ── Updating later ─────────────────────────────────────────────────────────
h1('Updating the backend later (new build)')
num('On your PC: npm run build in mwauras-farm-api, then re-make the deploy zip.')
num('Upload + extract into mwauras-farm-api (overwrite).')
num('Terminal (Step 5b): node dist/db/migrate.js — applies any new migrations. '
    'Do NOT re-run the seed on a live DB (first install only).')
num('Setup Node.js App → Restart.')

out = 'Mwauras-Farm-Backend-Deployment-Guide.docx'
doc.save(out)
print('Saved', out)
