# Shop Ledger

Fast billing / POS web app for a busy shop. ~90% of products cost **Rs. 80** or **Rs. 120**; the rest use "Other Price". Money is stored as **integer rupees** only.

**Phase 1:** project setup + Prisma schema + seed. **Phase 2:** authentication (JWT cookie session) + role-based route protection + app layout (sidebar/top bar). **Phase 3:** New Bill screen (tap-to-add Rs. 80/Rs. 120 buttons, optional Other Price rows, received/return math, save via transaction, auto form reset, auto-print toggle + Last Bill Print). **Phase 4:** Sales History (filters, search, pagination), Bill Details (receipt preview + thermal print). Reports come in later phases.

## Tech stack

Next.js (App Router) · TypeScript · Tailwind CSS · Prisma · PostgreSQL · bcryptjs · jose (JWT) · Zod

## Security headers

`next.config.mjs` sends baseline security headers on every route:

- `X-Frame-Options: DENY` — the app cannot be embedded in a frame (clickjacking).
- `X-Content-Type-Options: nosniff` — browsers must not MIME-sniff responses.
- `Referrer-Policy: strict-origin-when-cross-origin` — full URL only same-origin; origin only cross-origin; nothing on downgrade to HTTP.
- `Permissions-Policy: camera=(), microphone=(), geolocation=()` — sensors disabled.
- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` — HTTPS enforced for 2 years (browsers ignore this on plain HTTP, so local dev still works; only production behind TLS is affected).
- `Content-Security-Policy-Report-Only` — **report-only, not enforced.** Next.js emits inline scripts for hydration; a strict `script-src` would need a per-request nonce wired through middleware. The report-only policy (`default-src 'self'`) surfaces what would break via browser-console violations without breaking the app. Do not promote it to enforced mode until a nonce-based `script-src` replaces `'unsafe-inline'`/`'unsafe-eval'`.

## Database migrations

The repo ships the migration SQL in `prisma/migrations/`. Apply it with:

- **Local (development):**
  ```bash
  npx prisma migrate dev
  ```
  This applies pending migrations to your dev database and regenerates the client.
- **Production / CI (deploy):**
  ```bash
  npx prisma migrate deploy
  ```
  This applies pending migrations without prompting. Run it as part of the deploy
  step (e.g. Vercel build: `prisma migrate deploy && next build`, or manually
  before starting the app).

Both use `DIRECT_URL` from `.env`, **not** the runtime `DATABASE_URL` — migrations
must not go through PgBouncer/Neon pooler. See the "Pooled vs direct connection"
note in *Run it → Create your `.env` file*. Never edit an already-applied
migration; add a new one instead (`npx prisma migrate dev --name <change>`).

`prisma generate` and all migrate commands now expect **both** variables to be
present, so update your existing `.env` with `DIRECT_URL` before the next build
(set it to the same value as `DATABASE_URL` on a long-lived server). The app at
runtime uses only `DATABASE_URL`; `DIRECT_URL` is used exclusively by
`prisma migrate` / `prisma generate`.

## Prerequisites

- Node.js 20.9+ (Node 22 recommended) and npm
- A PostgreSQL database (Neon or Supabase free tier works fine)

## Run it

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Create your `.env` file**

   ```bash
   cp .env.example .env
   ```

   Then open `.env` and set:

   ```
   DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/shop_ledger?sslmode=require"
   DIRECT_URL="postgresql://USER:PASSWORD@HOST:5432/shop_ledger?sslmode=require"
   AUTH_SECRET="a-long-random-string"
   ```

   **Pooled vs direct connection (important for Neon + Vercel):**

   - `DATABASE_URL` — used by the app at runtime. On Neon **use the pooled
     endpoint**: the host must contain `-pooler` (e.g.
     `ep-xxxx-pooler.ap-southeast-1.aws.neon.tech`). From serverless
     (Vercel), append `?pgbouncer=true&connection_limit=1` so each function
     instance does not exhaust the connection limit.
   - `DIRECT_URL` — used by Prisma **migrations**
     (`npx prisma migrate dev` locally, `npx prisma migrate deploy` in
     production/CI). It must be the **direct, non-pooled** endpoint (host
     WITHOUT `-pooler`); migrations cannot run through PgBouncer/Neon
     pooler. On a long-lived server (offline/VPS) you can set `DIRECT_URL`
     to the same value as `DATABASE_URL`.

   Generate `AUTH_SECRET` with:

   ```bash
   openssl rand -hex 32
   ```

   `AUTH_SECRET` signs the login session JWT (httpOnly cookie, 12h expiry).
   `.env` is git-ignored — never commit it.

3. **Create the database tables**

   ```bash
   npx prisma migrate dev --name init
   ```

4. **Seed the database** (1 Owner, 1 Cashier, default Settings)

   ```bash
   npx prisma db seed
   ```

   This creates:

   | User     | Username  | Password    | Role    |
   |----------|-----------|-------------|---------|
   | Owner    | `owner`   | `owner123`  | OWNER   |
   | Cashier  | `cashier` | `cashier123`| CASHIER |

   Default Settings: `shopName = "Shop Ledger"`, `priceLow = 80`, `priceHigh = 120`.

   Development-only credentials. Override with `SEED_OWNER_PASSWORD` /
   `SEED_CASHIER_PASSWORD` (and `SEED_OWNER_USERNAME` / `SEED_CASHIER_USERNAME`)
   before seeding, and change them before any real deployment.

5. **Start the dev server**

   ```bash
   npm run dev
   ```

   Open http://localhost:3000 — you will be redirected to `/login`.

## Phase 2 — Sign in & route protection

Sign in at `/login` (credentials from the seed):

| Role    | Username  | Password     | Lands on    | Can see                                      |
|---------|-----------|--------------|-------------|----------------------------------------------|
| Owner   | `owner`   | `owner123`   | `/dashboard`| Dashboard, New Bill, Sales History, Reports, Daily Closing, Settings |
| Cashier | `cashier` | `cashier123` | `/new-bill` | New Bill, Sales History only                 |

> Default passwords are for local development only. In production the seed
> refuses to run without `SEED_OWNER_PASSWORD` / `SEED_CASHIER_PASSWORD` —
> see "Phase 7 — Settings" below. Everyone should change their password after
> first sign in (`/account/password`).

- Passwords are checked with bcrypt against the `User` table.
- Session = JWT (HS256, signed with `AUTH_SECRET`) in an `httpOnly` + `sameSite=lax`
  cookie (`secure` in production), expiring after **12 hours**.
- Protection is enforced twice: `proxy.ts` (Next.js 16 proxy, previously
  "middleware") redirects unauthenticated users to `/login` and sends cashiers
  away from owner-only routes (`/dashboard`, `/reports`, `/daily-closing`,
  `/settings`) to `/new-bill`; protected pages also check the session/role
  server-side.
- Sidebar shows only screens the role may access; exactly one menu item is
  highlighted at a time; menu collapses into a drawer below `lg` breakpoints.
- Logout is in the sidebar (bottom) and clears the session cookie.
- Remaining placeholder pages ("Coming in Phase X") exist for `/dashboard`,
  `/sales-history`, `/reports`, `/daily-closing`, `/settings`.

## Phase 3 — New Bill

`/new-bill` (both roles) is the cashier home:

- Two big buttons (**min 96px tall**): tap adds 1 item of the fixed price; the
  button shows running `qty` and `price x qty = subtotal`. Small **−** button
  removes one (never below 0). Prices come from the `Setting` table
  (`priceLow` / `priceHigh`) — never hardcoded.
- **Other Price** (optional): add rows with price + quantity (positive
  integers only), subtotal computed automatically, delete per row.
- **Bill Summary**: subtotal per category + big Grand Total.
- **Received Amount** defaults to the Grand Total and follows it until the
  cashier edits it (quick buttons: Exact, 500, 1000, 5000).
  - Received > total → large **Return: Rs. X** (change is *not* stored in the bill).
  - Received < total → **Remaining: Rs. X** and Customer Name (required) + Phone
    (optional) fields appear.
- **Save Bill** recomputes everything server-side (prices from Settings,
  totals via `src/lib/billing.ts`), writes Bill + BillItems in one Prisma
  transaction, and stores `received = min(tendered, total)` — so Daily Closing
  cash math stays correct. Voided bills aside, nothing is ever deleted here.
- After saving: the form resets for the next customer, a small "Bill #N saved"
  toast appears, and a **Last Bill** strip shows no./total/received/return.
  No redirect, no popups. **Enter** saves; the button is disabled while saving.
- Printing is Phase 4 (not implemented here).

## Phase 4 — Sales History, Bill Details, Print Receipt

### `/sales-history` (both roles)

- 4 summary cards (Total Sale / Total Received / Remaining / Total Bills) for the
  **current filter**; they count **ACTIVE bills only** (voided bills are listed
  with a red **Voided** badge but excluded from the numbers).
- Search by **bill number** (digits only). Date filter: **Today** (default),
  **Yesterday**, **This Week** (Monday start, Asia/Karachi), **This Month**,
  **Custom Date** (from/to, inclusive). All day boundaries are Asia/Karachi
  (UTC+5), never UTC.
- Server-side pagination, 20 per page, newest first. Filters + search + page
  number live in the **URL query string** (refresh keeps them).
- **CASHIER** is locked to Today — filter pills aside from Today are disabled
  and the server forces `range=today` regardless of URL. **OWNER** sees everything.
- Remaining is red when > 0, green when 0.

### `/sales-history/[billNo]` (both roles)

- Receipt preview (shop name/address/phone + receipt footer from `Setting`),
  items table (Item / Qty / Amount), Grand Total, Received, Remaining.
- Right-hand **Bill Information** panel (number, date & time, totals, created by,
  customer name/phone when present, Status badge).
- **CASHIER** may open only today's bills (anything older redirects to
  `/sales-history`, enforced server-side). Missing bill numbers get a clean
  **"Bill not found"** panel.
- **Print Receipt** button uses `window.print()`; thermal print CSS
  (`@page`, `print:` variants) hides the sidebar/top bar/panels so only the
  `<Receipt />` (`src/components/receipt/receipt.tsx`) is printed at
  `Setting.paperWidthMm` width (58/80mm).

### Printing from the New Bill screen

- **Auto print** toggle on the New Bill screen prints the receipt automatically
  after saving (form still resets instantly). The preference is remembered in
  the browser (`localStorage`, key `shop-ledger:auto-print`, default **off**).
- The **Last Bill** strip has a **Print** button for the most recent bill.

### Tests

Date-range helper (`src/lib/date-range.ts`) and sales summary
(`src/lib/sales.ts`) are covered by vitest — see `npm test` (27 tests).
All money is integer rupees; all dates are Asia/Karachi.

`src/lib/billing.ts` is a pure, integer-only module shared by client and
server (totals, tendered/received/remaining/change). Run its unit tests:

```bash
npm test
```

## Phase 5 — Pending Payments (udhaar), Void Bill, Daily Closing

### `/pending-payments` (OWNER + CASHIER)

- Lists **ACTIVE** bills with `remaining > 0`, **oldest first**, with Bill #, date,
  customer name/phone, total, **paid so far** and **remaining**. Search by customer
  name / phone (partial, case-insensitive) or bill number (digits). A **Total
  Pending** card on top sums the remaining of the (filtered) list.
- **Receive Payment** (also available on the Bill Details page): enter an amount
  (full or partial, ≤ remaining) or tap **Full (Rs. X)**. The payment is saved in
  a `Payment` row and the bill's `remaining` is decremented in **ONE transaction**;
  a double-click cannot double-count because the stored `remaining` is only
  decremented by the exact amount paid and the action re-checks `ACTIVE`.
  When remaining hits 0 the bill disappears from the list.
- After saving, a small **payment receipt** can be printed (58/80mm, portaled to
  `<body>` so only the receipt prints): amount received, paid-so-far and the new
  remaining balance.

### Bill Details (`/sales-history/[billNo]`) additions

- **Payment history** table (date & time, amount, received by).
- **Receive Payment** button (hidden for voided bills / fully-paid bills).
- **Void Bill** button — **OWNER only**, server-side enforced. Requires a reason
  (min 3 characters) and a confirmation dialog. Sets `status = VOIDED`,
  `voidReason`, `voidedAt`, `voidedBy`. Bills are **never hard-deleted** and never
  re-activated; voided bills cannot receive payments; voided bills are excluded
  from all totals (including Sales History summary cards and Expected Cash) —
  they stay visible in the list with a red badge. A bill whose **Karachi day is
  already closed** cannot be voided (clear error message).

### `/daily-closing` (OWNER only)

- Date picker (default **today**, Asia/Karachi; future dates are rejected) — the
  date is stored as a **Karachi calendar day** (midnight Karachi = stored UTC
  instant), never a UTC day.
- Numbers for the day: **Bills count** (active bills created that day),
  **Total Sales**, **Cash from bills** (initial `received` of that day's active
  bills), **Cash from later payments** (payments *paid on* that day, active bills
  only) and **Expected Cash** = `Cash from bills + Cash from payments`.
- **Actual Cash in Drawer** input (whole rupees) → **Difference** = actual − expected,
  colored: **0 green**, **< 0 red**, **> 0 blue**. Optional notes. **Close Day**
  writes one `DailyClosing` row per day (`date` is unique — a day cannot be closed
  twice; the closed day shows as **locked**).
- Below the form, a list of **previous closings** (date, expected, actual,
  difference, who closed, notes).
- If today is already closed, the **New Bill** screen shows a small **yellow
  warning** ("Aaj ka din close ho chuka hai") — billing is **not** blocked.

### What changed vs earlier phases (read this)

- **Money rule corrected app-wide:** `Bill.received` is the *initial* payment at
  bill creation and never changes; later money arrives as `Payment` rows, so
  **`paid so far = received + Σ payments`** and **`remaining = total − paid so far`**.
  The **Sales History** summary cards were updated to this rule (previously they
  used only `received`). The summary is computed from ACTIVE bills including
  their payments.
- `src/lib/sales.ts` — `summarizeSales` now returns `{ totalSale, totalReceived,
  totalRemaining, totalBills }` with `totalReceived` = paid-so-far and
  `totalRemaining` = `remainingFor(...)`; input bills must include `payments[]`.
- `src/lib/payments.ts` — new pure module (shared client/server + unit tests):
  `sumPayments`, `paidSoFar`, `remainingFor`, `expectedCashForDay`.
- `src/lib/date-range.ts` — new Karachi day helpers: `karachiDateKey`,
  `closingDateFromYmd`, `closingDateForToday`.

### IMPORTANT — run the migrations once against your database

This phase changed the Prisma schema (`Bill.voidedAt/voidedById`,
`Payment.receivedById`, new indexes, `DailyClosing.closedBy` relation, user
back-relations). The repo now commits both migrations:
`20261201173238_init` and `20261202061019_phase5_payments_void_closing`.

**On every environment (dev and production), run:**

```bash
npx prisma migrate deploy
```

`migrate deploy` applies the committed migrations and is safe to re-run.
The Phase 5 migration is idempotent (uses `IF NOT EXISTS` / guarded
constraint creation), so databases where Phase 5 was already applied by hand
or by a local `migrate dev` will not break. `npm run build` (e.g. on Vercel)
re-generates the Prisma client automatically from the schema.

If you do NOT run it: the app builds fine but payment/void/closing writes fail
against the un-migrated database — the app will tell you so with an explicit
error message (Prisma P2021/P2022) instead of a generic failure.

### Tests

`npm test` — 40 tests across 4 files, including Expected Cash for: voided-bill
exclusion, payments paid on a different day than the bill, payments on voided
bills, and multiple partial payments.

## Phase 6 — Dashboard & Reports

### `/dashboard` (OWNER)

- 4 cards: **Today's Sales**, **Total Bills (today)**, **Received (today)**,
  **Remaining (current udhaar, all ACTIVE bills)**. Each card shows a vs-yesterday
  up/down % badge; the badge is **hidden when yesterday was 0**. For Remaining a
  rise is flagged red (more udhaar = bad), a fall green.
- **Sales Overview** line chart — This Week vs Last Week, **Monday–Sunday,
  Asia/Karachi** (Recharts). Future days of the current week are not drawn yet.
- **Quick Actions** — big **New Bill** button and a **Pending Payments** link
  showing the current udhaar total and how many bills it covers.
- **Recent Bills** (last 5): bill #, time, total, remaining/status —
  click through to Bill Details. VOIDED bills show a Voided badge.
- If today's **Daily Closing already exists**, a small amber badge
  ("Aaj ka din close ho chuka hai") links to `/daily-closing`.

### `/reports` (OWNER)

- Period tabs: **Daily / Weekly / Monthly / Custom (from–to)** — **Monthly is the
  default** (month-to-date). All state lives in the URL (`?tab=monthly`,
  `?tab=custom&from=2026-11-01&to=2026-12-02`), so reports are shareable and
  survive refresh. Weekly = Monday..today; Custom clamps to today and tolerates
  reversed dates.
- Summary cards: **Total Sales**, **Received**, **Remaining (this period's
  bills)**, **Total Bills**.
- **Sales Trend** chart: per-day Sales vs Received (per-HOUR on the Daily tab),
  Sales = blue, Received = green. Legend and tooltip are always shown —
  color is never the only cue.
- **Hourly Sales** bar chart: rupees per Karachi hour (00–23) to spot rush
  hours.
- **Item Breakdown**: Rs. 80 / Rs. 120 / Other, discriminated by
  `BillItem.type` (never by price) — units sold, rupees, and % share of rupees.
- **Top Days**: top-5 sales days in the period (only shown when the period is
  longer than 1 day).
- **Export CSV** button → `GET /api/reports/export` (OWNER only). Columns:
  Bill No, Date & Time, Total, Received, Remaining, Status, Customer, Phone.
  File starts with a UTF-8 BOM and uses CRLF line endings, so Urdu customer
  names open correctly in Excel. VOIDED bills are included, labelled in the
  Status column (all *numbers* in the app exclude them; an export shows what
  actually happened). Filename: `shopledger-<tab>-<from>-to-<to>.csv`.
- **Empty state**: when the period has no bills, a clean "koi bill nahi bana"
  panel replaces the cards/charts.

### Money semantics (Phase 6, app-wide)

- **Sales** = Σ `total` of **ACTIVE** bills, bucketed by the bill's `createdAt` day.
- **Received** (a period) = Σ `received` (initial payment) of the period's ACTIVE
  bills **+** Σ `Payment.amount` paid **within the period** (on ACTIVE bills).
  Note the semantics differ from Sales History's per-bill cards: Reports shows
  money that came in *during the period*; Sales History shows money collected
  *so far on that period's bills*. Paid-so-far per bill is still
  `received + Σ payments`.
- **Remaining** (dashboard) = Σ current `remaining` of **ALL** ACTIVE bills —
  the live udhaar. **Remaining** (reports) = Σ current `remaining` of the
  period's ACTIVE bills.
- VOIDED bills are excluded from every number.
- Days are **Asia/Karachi** civil days (`AT TIME ZONE 'Asia/Karachi'` in SQL;
  Karachi midnight ↔ UTC conversions in `date-range.ts`). No floating point —
  money is integer rupees; percentages are display-only and rounded.
- All aggregates run **in Postgres** (`aggregate`/`groupBy`/`GROUP BY`), never by
  loading bills into memory.

### What changed vs earlier phases (read this)

- `app/(protected)/sales-history/page.tsx` — the summary cards now use the same
  aggregate helper as everything else (`getActiveSalesSummary`, SQL `SUM`/`COUNT`
  + one payments `aggregate`). **The numbers are identical to before** — same
  paid-so-far rule, same ACTIVE-only scope — only the computation moved into the
  database.
- `src/lib/sales.ts` (and its test) were **removed**; the logic lives in
  `src/lib/stats.ts` (server-only DB aggregates) and `src/lib/report-utils.ts`
  (pure, unit-tested math shared with the charts and the CSV builder).
- New shared modules: `src/lib/report-period.ts` (URL param → period resolution,
  used by both the Reports page and the CSV route), `src/lib/report-utils.ts`
  (`changePercent`, daily/hourly bucket fills, payment merges, item breakdown,
  top days, CSV builder with BOM), `src/lib/date-range.ts` extended with
  `lastWeekRange` and `monthToDateRange`, `src/components/charts/report-charts.tsx`
  (Recharts client components with legend + tooltip).
- **Sales History was the only existing screen touched.** No schema changes,
  no new migration in this phase.

### Tests

`npm test` — **59 tests across 4 files**, now including: week/month-to-date
boundaries in Karachi time, hourly bucketing (24 slots), payment merging into
buckets, item-breakdown math (including the 0-total share case),
`changePercent` (including the **yesterday = 0 → badge hidden** case), top-days
selection, CSV BOM/escaping, and the URL→period resolver (default Monthly,
clamping, reversed/garbage custom ranges).

### Dependency note (npm audit)

`npm audit` reports 4 high-severity findings, all inside `prisma`'s transitive
dependencies (`deepmerge-ts`, `effect`). The suggested fix is a **major** upgrade
to Prisma 7, which is out of scope for this phase and was not applied. Revisit
when upgrading Prisma. Runtime builds are unaffected (no vulnerable code path is
used by the app directly).

## Phase 7 — Settings

**The final phase. No new features beyond this are planned.**

### `/settings` (OWNER only)

Left section menu + panel on the right (like the reference screen):

- **General Settings** — Shop Name, Address, Phone. Zod-validated, saved via
  Server Action with a clear success/error message. The shop name is now read
  from the database everywhere it appears: the **sidebar brand**, the **login
  screen** (and its `<title>`), and every **receipt** (via the shared
  `getShopSettings()` loader in `src/lib/settings.ts` — previously hardcoded
  "Shop Ledger").
- **Price Settings** — `priceLow` / `priceHigh` (defaults 80 / 120), positive
  whole rupees, **Price Low must be < Price High** (validated server-side and
  unit-tested). An always-visible warning explains: *"Naye prices sirf aage ke
  bills par lagenge, purane bills nahi badlenge."* — existing `BillItem`s are
  **never** rewritten (they store the price charged at the time); only New Bill
  buttons change. Reports → Item Breakdown labels the two fixed categories with
  the **current** Setting prices (`Rs. <priceLow> items`, `Rs. <priceHigh>
  items`) — `BillItem.type` (`FIXED_80` / `FIXED_120`) is interpreted purely as
  "low-price" / "high-price". If a period mixes old and new prices inside one
  category, Reports shows a small **price-change note** listing the prices found.
- **Receipt Settings** — Receipt Footer text, Paper Width (**58 or 80 mm**
  select only), and a **Show address and phone on receipt** toggle
  (`Setting.showAddressOnReceipt`). Live preview renders the **same
  `<Receipt />` component** used for real bills — footer/width/toggle react as
  you type. Shop name/address/phone come from General Settings.
- **Users** (owner only) — list of all accounts (name, username, role, active /
  locked status). The owner can **reset any cashier's password** (new password
  entered inline; also unlocks a locked account) and **create a new CASHIER
  account**. Owner accounts cannot be edited/reset/deleted from here and roles
  never change — the owner changes their own password via Change Password.
  Passwords are bcrypt-hashed, never stored or logged in plain text.
- **Change Password** — available to **both roles** via `/account/password`
  (sidebar link for everyone). Current password, new password, confirm.
  Rules: at least **8 characters**, must differ from the current password, and
  **common passwords are rejected** (`owner123`, `cashier123`, `password123`, …).
  The current password is verified with bcrypt before the new one is hashed and
  saved. On success the **session cookie is deleted and the browser is sent
  back to `/login`**. A password change also clears any login lockout.

### Login brute-force protection

- `User.failedLoginCount` and `User.lockedUntil` (new columns, committed
  migration `20261202065831_phase7_settings_lockout`).
- After **5 consecutive wrong attempts**, the username is locked for
  **15 minutes** with a clear message ("try again in N minutes"). The counter
  resets at lock time, and a successful login clears it. While locked, attempts
  are rejected before any password check.
- State is stored **in the database, not in memory** — correct on serverless
  (Vercel) where instances don't share RAM.
- Wrong username and wrong password produce the **same** message
  (`Invalid username or password.`) — no account-enumeration via the error
  text. (A lock message necessarily shows that the account exists; that is the
  intended, user-friendly behavior.)
- Passwords for seed accounts: in **production** (`NODE_ENV=production`) the
  seed **refuses to run** unless `SEED_OWNER_PASSWORD` and
  `SEED_CASHIER_PASSWORD` are set — default passwords (`owner123` /
  `cashier123`) must never be used for a real deployment. See `.env.example`.

### IMPORTANT — run the migrations before using this build

This phase changed the schema (`User.failedLoginCount`, `User.lockedUntil`,
`Setting.showAddressOnReceipt`). The migration is committed as
`prisma/migrations/20261202065831_phase7_settings_lockout/migration.sql` and is
idempotent (`ADD COLUMN IF NOT EXISTS`).

**Local development:**

```bash
npx prisma migrate dev
```

**Production (e.g. Vercel build step / on your machine against prod DB):**

```bash
npx prisma migrate deploy
```

Until it runs: login still works (lockout columns read as logged-out values
and writes will error loudly in the server logs — the login action surfaces
"Login service is unavailable" if the lookup itself fails), and the receipt
address toggle falls back to "shown". Best to just run the migration.

### What changed vs earlier phases (read this)

- New shared **`src/lib/settings.ts`** — one cached `getShopSettings()` loader
  (React `cache()` per request, never throws, safe defaults). The duplicated
  per-page Setting loaders (New Bill, Bill Details, Pending Payments) were
  removed in favour of it.
- **`<Receipt />` / `<PaymentReceipt />`** accept an optional `showAddressInfo`
  prop (default `true`) implementing the address/phone toggle everywhere
  receipts render (New Bill, Bill Details, payment dialog).
- **Sidebar/login brand** now come from `Setting.shopName` — no behavior
  change otherwise.
- **Reports Item Breakdown** labels use current Setting prices; a price-change
  note appears when a category mixes old and new prices in the selected period.
- **Login action** now implements lockout + uniform credential errors.
- New pure, unit-tested modules: `src/lib/password.ts`, `src/lib/lockout.ts`,
  `src/lib/price.ts`, plus `src/lib/now.ts` (request-time clock for dynamic
  server components).
- `/settings` placeholder replaced; new `/account/password` route; sidebar
  gained a **Change Password** entry for both roles.

### Tests

`npm test` — **78 tests across 7 files**, now including: password policy
(length/common/current-reuse), price-pair validation (`priceLow < priceHigh`,
integers only), and the full lockout state machine (5 attempts → 15-minute
lock, partial-minute rounding, reset on success).

Note: `npm run build` (prisma generate) is unchanged; runtime still needs a
real `DATABASE_URL`, so verify this phase on your own machine — see the test
steps below.

### Verify Phase 7

1. `npx prisma migrate deploy` (or `migrate dev` locally) — applies the Phase 7 migration.
2. `npm run dev`, sign in as owner → **Settings**.
3. **General**: change shop name → it shows in the sidebar, the login screen, and a new receipt.
4. **Price Settings**: set e.g. 100 / 150 → warning shows; New Bill buttons show Rs. 100 / Rs. 150; old bills keep Rs. 80 / Rs. 120 items; Reports labels follow the new prices.
5. **Receipt**: toggle address/phone off → preview updates instantly; save; print a receipt from a bill — address/phone gone; footer and 58 mm width honored.
6. **Users**: create a cashier; sign out; sign in with the new account; owner resets that cashier's password → signs in with the new one; locked account (5 wrong attempts) shows the lock message and clears after reset/unlock.
7. **Change Password**: as both owner and cashier — after a successful change you land on `/login`; old password no longer works.
8. Seed guard: `NODE_ENV=production npm run seed` without `SEED_OWNER_PASSWORD`/`SEED_CASHIER_PASSWORD` must refuse to run.

## Useful commands

```bash
npm run dev      # dev server
npm run build    # production build
npm run start    # serve production build
npm run lint     # ESLint
npm test         # vitest unit tests (billing, dates, payments/expected cash, report utils/period)
npm run seed     # same as: npx prisma db seed
npx prisma studio  # browse the database in a GUI
```

## Project structure

```
app/
  layout.tsx          Root layout
  page.tsx            "/" — redirects by role (or to /login)
  login/              Sign-in page (public)
  (protected)/        Route group behind auth (layout = sidebar + top bar)
    dashboard/        [OWNER]  Dashboard (Phase 6)
    new-bill/         [ALL]    New Bill screen (Phase 3)
    sales-history/    [ALL]    Sales History + [billNo] Bill Details (Phase 4)
    reports/          [OWNER]  Reports (Phase 6)
    daily-closing/    [OWNER]  Daily Closing (Phase 5)
    pending-payments/ [ALL]    Pending payments / udhaar (Phase 5)
    settings/         [OWNER]  Settings: General / Prices / Receipt / Users (Phase 7)
  api/reports/export/ CSV export of the report period (OWNER), UTF-8 BOM
  (protected)/account/password/  Change Password (OWNER + CASHIER) — both roles
proxy.ts              Next.js 16 proxy (route protection: session + role)
prisma/
  schema.prisma       Data model (User, Bill, BillItem, Payment, DailyClosing, Setting)
  seed.ts             Seed script (owner + cashier + default settings)
src/
  lib/prisma.ts       Prisma client singleton
  lib/jwt.ts          JWT sign/verify (jose), session cookie name + TTL
  lib/session.ts      getSession / requireUser / requireRole helpers
  lib/actions/auth.ts Server Actions: login, logout (Zod-validated)
  lib/actions/bill.ts Server Action: saveBill (Zod + Prisma transaction)
  lib/actions/payment.ts  Server Action: receivePayment (one transaction)
  lib/actions/void-bill.ts  Server Action: voidBill (OWNER only)
  lib/actions/closing.ts  Server Action: closeDay + computeDayClosing (OWNER)
  lib/billing.ts      Pure integer money math (shared client/server)
  lib/date-range.ts   Asia/Karachi day boundaries (+ lastWeekRange, monthToDateRange)
  lib/stats.ts        Server-only DB aggregates for Dashboard/Reports/Sales History
  lib/report-utils.ts Pure report math: changePercent, buckets, breakdown, top days, CSV
  lib/report-period.ts URL search params → resolved report period (shared page + CSV route)
  lib/payments.ts     Pending-payment + Expected Cash math (pure, integer rupees)
  lib/settings.ts     getShopSettings() — cached Setting loader (server)
  lib/password.ts     Password policy validator (pure, tested)
  lib/lockout.ts      Login lockout state machine (pure, tested)
  lib/price.ts        Price pair validation (pure, tested)
  lib/now.ts          Request-time clock for dynamic server components
  lib/format.ts       Karachi date/Rs formatters
  components/app-shell/  Sidebar, TopBar, nav config (single source of truth)
  components/charts/     Recharts client components (WeekCompare/Trend/Hourly + tooltips)
  components/settings/   Settings screen: section menu, forms, users list (client)
docs/                 Spec + screen reference images
docs/shop-ledger-spec.md   Main product spec — read this first
```

## Notes

- All money columns are `Int` rupees. Never use floats for money.
- Voided bills are kept (status `VOIDED`), never hard-deleted, and excluded from reports.
- Business rules (see spec section 6): `total` = sum of item subtotals;
  `paid so far = received + Σ payments`; `remaining = max(total − paid so far, 0)`;
  bills + items are saved in one transaction, payments decrement `remaining` in one transaction.
