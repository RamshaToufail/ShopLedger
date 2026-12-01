# Shop Ledger

Fast billing / POS web app for a busy shop. ~90% of products cost **Rs. 80** or **Rs. 120**; the rest use "Other Price". Money is stored as **integer rupees** only.

**Phase 1:** project setup + Prisma schema + seed. **Phase 2:** authentication (JWT cookie session) + role-based route protection + app layout (sidebar/top bar) + placeholder pages. Billing screens come in later phases.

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
- Placeholder pages ("Coming in Phase X") exist for `/dashboard`, `/new-bill`,
  `/sales-history`, `/reports`, `/daily-closing`, `/settings`.

## Useful commands

```bash
npm run dev      # dev server
npm run build    # production build
npm run start    # serve production build
npm run lint     # ESLint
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
    new-bill/         [ALL]    placeholder — Phase 3
    sales-history/    [ALL]    placeholder — Phase 4
    reports/          [OWNER]  placeholder — Phase 6
    daily-closing/    [OWNER]  placeholder — Phase 5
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
  components/app-shell/  Sidebar, TopBar, nav config (single source of truth)
docs/                 Spec + screen reference images
docs/shop-ledger-spec.md   Main product spec — read this first
```

## Notes

- All money columns are `Int` rupees. Never use floats for money.
- Voided bills are kept (status `VOIDED`), never hard-deleted, and excluded from reports.
- Business rules (see spec section 6): `total` = sum of item subtotals;
  `remaining` = max(total − received, 0); bills + items are saved in one transaction.
