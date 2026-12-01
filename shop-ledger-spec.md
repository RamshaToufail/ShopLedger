# Shop Ledger: Project Spec & Build Guide

A fast billing / POS web app for a busy shop with many customers per day.
Use this file as reference context for any AI coding assistant (arena.ai, Claude Project, etc.).

---

## 1. Project Overview

- **Product:** Shop Ledger, a billing, sales history, reports and daily closing system for one shop.
- **Key business fact:** About 90% of products cost exactly **Rs. 80** or **Rs. 120**. The remaining ~10% have custom prices ("Other Price").
- **Key priority:** **Speed at the counter.** A normal bill should take 2 to 4 taps. The shop is busy, so the cashier must never wait on the UI.
- **Devices:** Tablet / phone / desktop. Touch-friendly with big buttons. Responsive.
- **Currency:** Pakistani Rupee (Rs.). Store all money as **integers** (no floats/decimals).
- **Users / roles:**
  - **Owner:** full access (dashboard, reports, settings, void bills, daily closing).
  - **Cashier:** only creates bills, sees today's history, can print receipts.

---

## 2. Tech Stack

| Layer | Choice |
|---|---|
| Framework | **Next.js (App Router) + TypeScript** (React + Node.js runtime) |
| Backend | Next.js Server Actions / Route Handlers (no separate Express) |
| UI | Tailwind CSS + shadcn/ui, lucide-react icons |
| Charts | Recharts |
| ORM | **Prisma** |
| Database | **PostgreSQL** (Neon or Supabase) |
| Auth | Auth.js (credentials) or simple JWT; PIN login for cashier |
| Validation | Zod |
| Printing | `window.print()` with thermal-printer CSS (58mm / 80mm); ESC/POS later |
| Deploy | Vercel + Neon |
| Later (V2) | PWA + offline queue with sync |

---

## 3. Screens (UI design reference)

Sidebar (dark navy) items: Dashboard, New Bill, Sales History, Reports, Daily Closing, Settings, Logout.
Top bar: page title, current date, user avatar. Primary color: blue. Cards with soft pastel backgrounds.

1. **Dashboard (owner):** Today's Sales, Total Bills, Received, Remaining cards; Sales Overview line chart (This Week vs Last Week); Quick Actions ("New Bill" button); Recent Bills list.
2. **New Bill (cashier home):** see section 4 for the improved design.
3. **Sales History:** summary cards (Total Sale, Total Received, Remaining, Total Bills); search by bill number; date filter (Today etc.); table with Bill #, Date & Time, Total, Received, Remaining, Actions (View); pagination.
4. **Bill Details:** receipt preview (Shop Ledger, bill no, date, items, grand total, received, remaining, "Thank You!"), "Print Receipt" button, Bill Information panel.
5. **Reports:** Daily / Weekly / Monthly / Custom Date; summary cards (Total Sales, Received, Remaining, Total Bills); Monthly Sales Trend chart (Sales vs Received); Category Breakdown (Rs. 80 items, Rs. 120 items, Other Prices).
6. **Daily Closing:** see section 5.
7. **Settings:** General (shop name, address, phone), Price Settings (the two fixed prices, editable), Receipt Settings (header/footer text, paper width), Change Password.

---

## 4. New Bill Screen (most important, build this first)

Improvements over the first mockup:

1. **This is the default landing screen** for cashiers after login.
2. **Two huge buttons: "Rs. 80" and "Rs. 120".** Each tap adds 1 item and shows the running quantity (e.g. 80 x 3 = Rs. 240). Small "-" / Undo for mistakes. Fixed prices come from Settings.
3. **Other Price (optional) section:** add row(s) with price and quantity; subtotal auto-calculated; delete row button.
4. **Bill Summary panel:** line per category (80 items, 120 items, Other Items) and **Grand Total** in large text.
5. **Received Amount:**
   - Defaults to the Grand Total (most customers pay exact).
   - Quick buttons: **Exact**, 500, 1000, 5000.
   - If Received > Total, show a large **"Return: Rs. X"** (change to give back).
   - If Received < Total, show **"Remaining: Rs. X"** and then ask for **Customer Name / Phone** (only when Remaining > 0).
6. **Save Bill:** also works with the Enter key. After saving: print receipt (optional toggle "Auto print"), then **reset the form for the next customer** automatically. Do not navigate away.
7. Big touch targets (min 56px height), minimal typing, auto-focus, no confirmation popups.

---

## 5. Additional Features

- **Pending Payments (udhaar):** list of bills with Remaining > 0, with customer name/phone, "Receive Payment" / "Mark as Paid" (partial payments allowed, stored in a Payment table).
- **Daily Closing:** Expected Cash (sum of received for the day), Actual Cash in Drawer (entered by owner), Difference, notes, and a locked closing record per day.
- **Void bill (not delete):** only the Owner, with a required reason. Bill stays in the database with status `VOIDED` and is excluded from totals.
- **Reports additions:** count of Rs. 80 items vs Rs. 120 items sold (not only rupees), Hourly Sales (peak rush hours), top days.
- **Roles:** Owner and Cashier with route protection.
- **UI fixes from the first mockup:** no truncated sidebar labels (e.g. "Sales Histo"); only ONE active menu item highlighted at a time; remove decorative "Welcome back" clutter to give space to useful data.
- **V2 (later):** PWA + offline queue (bills saved locally, synced when internet returns), ESC/POS thermal printing, daily backup/export to Excel/CSV.

---

## 6. Data Model (Prisma, starting point)

```prisma
enum Role { OWNER CASHIER }
enum BillStatus { ACTIVE VOIDED }
enum ItemType { FIXED_80 FIXED_120 OTHER }

model User {
  id        String   @id @default(cuid())
  name      String
  username  String   @unique
  password  String
  role      Role     @default(CASHIER)
  bills     Bill[]
  createdAt DateTime @default(now())
}

model Bill {
  id           String     @id @default(cuid())
  billNo       Int        @unique @default(autoincrement())
  createdAt    DateTime   @default(now())
  total        Int
  received     Int
  remaining    Int        @default(0)
  status       BillStatus @default(ACTIVE)
  voidReason   String?
  customerName  String?
  customerPhone String?
  createdById  String
  createdBy    User       @relation(fields: [createdById], references: [id])
  items        BillItem[]
  payments     Payment[]
  @@index([createdAt])
}

model BillItem {
  id       String   @id @default(cuid())
  billId   String
  bill     Bill     @relation(fields: [billId], references: [id], onDelete: Cascade)
  type     ItemType
  price    Int
  quantity Int
  subtotal Int
}

model Payment {            // later payments against remaining balance
  id        String   @id @default(cuid())
  billId    String
  bill      Bill     @relation(fields: [billId], references: [id])
  amount    Int
  paidAt    DateTime @default(now())
}

model DailyClosing {
  id            String   @id @default(cuid())
  date          DateTime @unique
  expectedCash  Int
  actualCash    Int
  difference    Int
  notes         String?
  closedById    String
  createdAt     DateTime @default(now())
}

model Setting {
  id            Int     @id @default(1)
  shopName      String  @default("Shop Ledger")
  address       String?
  phone         String?
  priceLow      Int     @default(80)
  priceHigh     Int     @default(120)
  receiptFooter String  @default("Thank You!")
  paperWidthMm  Int     @default(80)
}
```

Business rules: `total` = sum of item subtotals; `remaining` = max(total - received, 0); voided bills are excluded from all reports; use a DB transaction when saving a bill with its items.

---

## 7. Build Order (give the AI one phase at a time)

1. Project setup + Prisma schema + seed (1 owner, 1 cashier, default settings).
2. Auth (login, roles, protected routes) + app layout (sidebar, top bar).
3. **New Bill screen** (section 4), including Save and form reset.
4. Sales History + Bill Details + Print Receipt (thermal CSS).
5. Pending Payments + Daily Closing + Void bill.
6. Dashboard + Reports (charts, 80/120 counts, hourly sales).
7. Settings (shop info, prices, receipt, password).
8. Polish: responsive/tablet, loading states, error handling, then V2 (PWA offline).

---

## 8. Ready-to-use Prompts

### Prompt 0: Context (paste first, every new chat)
> I am building "Shop Ledger", a fast billing/POS web app for a busy shop where ~90% of products cost Rs. 80 or Rs. 120. Stack: Next.js App Router + TypeScript, Tailwind + shadcn/ui, Prisma, PostgreSQL, Zod, Recharts. Money is stored as integers. Roles: Owner and Cashier. Speed at the counter is the top priority. I will give you one phase at a time. Write complete, working code with file paths, and do not skip files.

### Prompt 1: Setup
> Phase 1: Create the Next.js project structure, the Prisma schema (use the data model from the spec), and a seed script that creates one Owner, one Cashier and default Settings (priceLow 80, priceHigh 120). Include .env.example and run instructions.

### Prompt 2: Auth + layout
> Phase 2: Add authentication (credentials login, hashed passwords, session) with role-based route protection. Build the app layout with a dark navy sidebar (Dashboard, New Bill, Sales History, Reports, Daily Closing, Settings, Logout) and a top bar. Only one menu item may be highlighted. Cashiers see only New Bill and Sales History, and land on New Bill after login.

### Prompt 3: New Bill (most important)
> Phase 3: Build the New Bill screen exactly as described in section 4 of the spec: two huge buttons for Rs. 80 and Rs. 120 (each tap adds 1, quantity shown, undo), optional "Other Price" rows, Bill Summary with Grand Total, Received Amount defaulting to the total with quick buttons (Exact, 500, 1000, 5000), a large "Return: Rs. X" display, Remaining with Customer Name/Phone only when remaining > 0, Save Bill via a Server Action inside a Prisma transaction, Enter key to save, optional auto-print, and automatic form reset for the next customer. Make it touch friendly for a tablet.

### Prompt 4: History + receipt
> Phase 4: Build Sales History (summary cards, search by bill number, date filter, paginated table) and Bill Details with a receipt preview and a Print Receipt button using thermal-printer CSS (58mm/80mm, configurable in Settings).

### Prompt 5: Pending, closing, void
> Phase 5: Build the Pending Payments list with partial payment support (Payment table), the Daily Closing screen (expected cash, actual cash, difference, notes, one record per day), and Void Bill (owner only, reason required, status VOIDED, excluded from totals).

### Prompt 6: Dashboard + reports
> Phase 6: Build the Dashboard (today's sales, bills, received, remaining, weekly line chart, recent bills) and Reports (daily/weekly/monthly/custom date) with a sales vs received trend chart, category breakdown, counts of Rs. 80 vs Rs. 120 items, and hourly sales chart.

### Prompt 7: Settings
> Phase 7: Build Settings: General (shop name, address, phone), Price Settings (the two fixed prices), Receipt Settings (footer text, paper width), and Change Password.

---

## 9. Notes for the AI assistant

- Always use integer rupees. Never use floating-point for money.
- Keep the cashier flow minimal: no extra pages, no confirmation dialogs on the New Bill screen.
- Prefer Server Actions with Zod validation; wrap multi-row writes in `prisma.$transaction`.
- Never hard-delete bills. Void them instead.
- Keep components small and reusable; tablet-first responsive layout.
