# Shop Ledger

Fast billing / POS web app for a busy shop. ~90% of products cost **Rs. 80** or **Rs. 120**; the rest use "Other Price". Money is stored as **integer rupees** only.

**Phase 1:** project setup + Prisma schema + seed. **Phase 2:** authentication (JWT cookie session) + role-based route protection + app layout (sidebar/top bar). **Phase 3:** New Bill screen (tap-to-add Rs. 80/Rs. 120 buttons, optional Other Price rows, received/return math, save via transaction, auto form reset, auto-print toggle + Last Bill Print). **Phase 4:** Sales History (filters, search, pagination), Bill Details (receipt preview + thermal print). Reports come in later phases.

## Tech stack

Next.js (App Router) · TypeScript · Tailwind CSS · Prisma · PostgreSQL · bcryptjs · jose (JWT) · Zod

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
   AUTH_SECRET="a-long-random-string"
   ```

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

## Useful commands

```bash
npm run dev      # dev server
npm run build    # production build
npm run start    # serve production build
npm run lint     # ESLint
npm test         # vitest unit tests (billing, dates, sales, payments/expected cash)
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
    dashboard/        [OWNER]  placeholder — Phase 6
    new-bill/         [ALL]    New Bill screen (Phase 3)
    sales-history/    [ALL]    Sales History + [billNo] Bill Details (Phase 4)
    reports/          [OWNER]  placeholder — Phase 6
    daily-closing/    [OWNER]  Daily Closing (Phase 5)
    pending-payments/ [ALL]    Pending payments / udhaar (Phase 5)
    settings/         [OWNER]  placeholder — Phase 7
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
  lib/date-range.ts   Asia/Karachi day boundaries + Daily Closing day helpers
  lib/sales.ts        ACTIVE-bill summary aggregation (payments-aware)
  lib/payments.ts     Pending-payment + Expected Cash math (pure, integer rupees)
  lib/format.ts       Karachi date/Rs formatters
  components/app-shell/  Sidebar, TopBar, nav config (single source of truth)
docs/                 Spec + screen reference images
docs/shop-ledger-spec.md   Main product spec — read this first
```

## Notes

- All money columns are `Int` rupees. Never use floats for money.
- Voided bills are kept (status `VOIDED`), never hard-deleted, and excluded from reports.
- Business rules (see spec section 6): `total` = sum of item subtotals;
  `paid so far = received + Σ payments`; `remaining = max(total − paid so far, 0)`;
  bills + items are saved in one transaction, payments decrement `remaining` in one transaction.
