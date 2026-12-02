// Server-side aggregate queries for Dashboard & Reports.
// Runs SUM/COUNT in Postgres — bills are never loaded into memory.
// Money is integer rupees; VOIDED bills are excluded everywhere.
// Day boundaries are Asia/Karachi civil days (see date-range.ts).
//
// GENERIC RULES (app-wide):
//   Sales          = SUM(Bill.total)   of ACTIVE bills
//   Received(day)  = received of bills created that day + payments PAID that day
//   Remaining now  = SUM(Bill.remaining) of all ACTIVE bills (udhaar)
//   Received (udhaar list semantics) = received + ALL payments on the bill
import { BillStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type BillWhere = Prisma.BillWhereInput;

export type SalesSummary = {
  totalSale: number;
  totalReceived: number;
  totalRemaining: number;
  totalBills: number;
};

/**
 * Sales History-style summary for ANY bill filter: ACTIVE bills only.
 * totalReceived = Σ(received) + Σ(ALL payments ever made on those bills)
 * — the paid-so-far rule from Phase 5. Two aggregate queries, no rows loaded.
 */
export async function getActiveSalesSummary(where: BillWhere): Promise<SalesSummary> {
  const active: BillWhere = { ...where, status: BillStatus.ACTIVE };
  const [billAgg, payAgg] = await Promise.all([
    prisma.bill.aggregate({
      where: active,
      _sum: { total: true, received: true, remaining: true },
      _count: { _all: true },
    }),
    prisma.payment.aggregate({
      where: { bill: active },
      _sum: { amount: true },
    }),
  ]);
  return {
    totalSale: billAgg._sum.total ?? 0,
    totalReceived: (billAgg._sum.received ?? 0) + (payAgg._sum.amount ?? 0),
    totalRemaining: billAgg._sum.remaining ?? 0,
    totalBills: billAgg._count._all,
  };
}

export type PeriodStats = {
  totalSale: number;
  totalBills: number;
  receivedInitial: number;
  paymentsIn: number;
  /** receivedInitial + paymentsIn — the money that actually came in during the period. */
  cashCollected: number;
  /** Σ(stored remaining) of the period's ACTIVE bills (current udhaar). */
  remainingPeriod: number;
};

/** Stats for ACTIVE bills created in [start, end) — period-cohort cash rule. */
export async function getPeriodStats(start: Date, end: Date): Promise<PeriodStats> {
  const where: BillWhere = {
    status: BillStatus.ACTIVE,
    createdAt: { gte: start, lt: end },
  };
  const [billAgg, payAgg] = await Promise.all([
    prisma.bill.aggregate({
      where,
      _sum: { total: true, received: true, remaining: true },
      _count: { _all: true },
    }),
    prisma.payment.aggregate({
      where: {
        bill: { status: BillStatus.ACTIVE },
        paidAt: { gte: start, lt: end },
      },
      _sum: { amount: true },
    }),
  ]);
  const receivedInitial = billAgg._sum.received ?? 0;
  const paymentsIn = payAgg._sum.amount ?? 0;
  return {
    totalSale: billAgg._sum.total ?? 0,
    totalBills: billAgg._count._all,
    receivedInitial,
    paymentsIn,
    cashCollected: receivedInitial + paymentsIn,
    remainingPeriod: billAgg._sum.remaining ?? 0,
  };
}

/** Current udhaar = Σ(stored remaining) of all ACTIVE bills. One aggregate. */
export async function getRemainingAll(): Promise<{ remaining: number; bills: number }> {
  const agg = await prisma.bill.aggregate({
    where: { status: BillStatus.ACTIVE, remaining: { gt: 0 } },
    _sum: { remaining: true },
    _count: { _all: true },
  });
  return { remaining: agg._sum.remaining ?? 0, bills: agg._count._all };
}

/**
 * Udhaar as of a point in time: Σ(stored remaining) of ACTIVE bills created
 * before `end`. Exact, because stored remaining = total − received − Σ payments
 * and payments can never push it below zero (atomic decrement at payment time).
 */
export async function getRemainingBefore(end: Date): Promise<number> {
  const [billAgg, payAgg] = await Promise.all([
    prisma.bill.aggregate({
      where: { status: BillStatus.ACTIVE, createdAt: { lt: end } },
      _sum: { total: true, received: true },
    }),
    prisma.payment.aggregate({
      where: {
        bill: { status: BillStatus.ACTIVE, createdAt: { lt: end } },
        paidAt: { lt: end },
      },
      _sum: { amount: true },
    }),
  ]);
  const remaining =
    (billAgg._sum.total ?? 0) -
    (billAgg._sum.received ?? 0) -
    (payAgg._sum.amount ?? 0);
  return Math.max(0, remaining);
}

/* ------------------------------------------------------------------ */
/* Chart buckets (raw SQL — Postgres-side GROUP BY)                   */
/* Day/hour keys are Asia/Karachi civil time derived from UTC-stored  */
/* naive timestamps: first stamp them as UTC (absolute instant),      */
/* then convert to Karachi wall time. Session-timezone independent.   */
/* ------------------------------------------------------------------ */

export type DailyRow = { day: string; sales: number; received: number; bills: number };

/** ACTIVE bills per Karachi day in [start, end). */
export async function getDailyRows(start: Date, end: Date): Promise<DailyRow[]> {
  return prisma.$queryRaw<DailyRow[]>`
    SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Karachi', 'YYYY-MM-DD') AS day,
           COALESCE(SUM("total")::int, 0)    AS sales,
           COALESCE(SUM("received")::int, 0) AS received,
           COUNT(*)::int                     AS bills
    FROM "Bill"
    WHERE "status"::text = 'ACTIVE'
      AND "createdAt" >= ${start}
      AND "createdAt" <  ${end}
    GROUP BY day
    ORDER BY day`;
}

/** Payments PAID per Karachi day in [start, end), ACTIVE bills only. */
export async function getPaymentsByDay(
  start: Date,
  end: Date,
): Promise<{ day: string; amount: number }[]> {
  return prisma.$queryRaw<{ day: string; amount: number }[]>`
    SELECT to_char((p."paidAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Karachi', 'YYYY-MM-DD') AS day,
           COALESCE(SUM(p."amount")::int, 0) AS amount
    FROM "Payment" p
    JOIN "Bill" b ON b."id" = p."billId"
    WHERE b."status"::text = 'ACTIVE'
      AND p."paidAt" >= ${start}
      AND p."paidAt" <  ${end}
    GROUP BY day
    ORDER BY day`;
}

export type HourlyRow = { hour: number; sales: number; received: number; bills: number };

/** ACTIVE bills per Karachi hour-of-day in [start, end). */
export async function getHourlyRows(start: Date, end: Date): Promise<HourlyRow[]> {
  return prisma.$queryRaw<HourlyRow[]>`
    SELECT EXTRACT(HOUR FROM ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Karachi')::int AS hour,
           COALESCE(SUM("total")::int, 0)    AS sales,
           COALESCE(SUM("received")::int, 0) AS received,
           COUNT(*)::int                     AS bills
    FROM "Bill"
    WHERE "status"::text = 'ACTIVE'
      AND "createdAt" >= ${start}
      AND "createdAt" <  ${end}
    GROUP BY hour
    ORDER BY hour`;
}

/** Payments PAID per Karachi hour-of-day in [start, end), ACTIVE bills only. */
export async function getPaymentsByHour(
  start: Date,
  end: Date,
): Promise<{ hour: number; amount: number }[]> {
  return prisma.$queryRaw<{ hour: number; amount: number }[]>`
    SELECT EXTRACT(HOUR FROM (p."paidAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Karachi')::int AS hour,
           COALESCE(SUM(p."amount")::int, 0) AS amount
    FROM "Payment" p
    JOIN "Bill" b ON b."id" = p."billId"
    WHERE b."status"::text = 'ACTIVE'
      AND p."paidAt" >= ${start}
      AND p."paidAt" <  ${end}
    GROUP BY hour
    ORDER BY hour`;
}

/** Per-type item totals for ACTIVE bills created in [start, end). */
export async function getItemBreakdownRows(start: Date, end: Date) {
  const rows = await prisma.billItem.groupBy({
    by: ["type"],
    where: {
      bill: { status: BillStatus.ACTIVE, createdAt: { gte: start, lt: end } },
    },
    _sum: { quantity: true, subtotal: true },
  });
  return rows.map((row) => ({
    type: row.type as "FIXED_80" | "FIXED_120" | "OTHER",
    quantity: row._sum.quantity ?? 0,
    // groupBy raw sum comes back as number for Int columns
    amount: (row._sum.subtotal ?? 0) as number,
  }));
}

export type ItemPriceSpreadRow = {
  type: "FIXED_80" | "FIXED_120" | "OTHER";
  price: number;
  quantity: number;
};

/**
 * Distinct prices seen per item type in [start, end). Used to detect a
 * mid-period price change mixing old and new prices inside one category
 * (e.g. Rs. 80 and Rs. 100 items both stored as FIXED_80).
 */
export async function getItemPriceSpreadRows(
  start: Date,
  end: Date,
): Promise<ItemPriceSpreadRow[]> {
  const rows = await prisma.billItem.groupBy({
    by: ["type", "price"],
    where: {
      bill: { status: BillStatus.ACTIVE, createdAt: { gte: start, lt: end } },
    },
    _sum: { quantity: true },
  });
  return rows.map((row) => ({
    type: row.type as "FIXED_80" | "FIXED_120" | "OTHER",
    price: row.price,
    quantity: row._sum.quantity ?? 0,
  }));
}
