"use server";

import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { expectedCashForDay } from "@/lib/payments";
import {
  closingDateFromYmd,
  getSalesRange,
  karachiDateKey,
} from "@/lib/date-range";

const closeDaySchema = z.object({
  /** "yyyy-mm-dd" — Karachi calendar day */
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date."),
  actualCash: z
    .number()
    .int("Actual cash must be a whole rupee value.")
    .min(0, "Actual cash cannot be negative.")
    .max(100_000_000),
  notes: z.string().trim().max(500, "Notes too long (max 500 characters).").optional(),
});


/** Extract the Prisma error code from an unknown thrown value (or null). */
function prismaCode(error: unknown): string | null {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && code.length > 0 ? code : null;
}

/** P2022 = column missing, P2021 = table missing — i.e. schema migration not applied yet. */
function isMissingSchemaError(error: unknown): boolean {
  const code = prismaCode(error);
  return code === "P2022" || code === "P2021";
}

/** Build the user-facing message for an unexpected failure — never silent. */
function prismaFailureMessage(fallback: string, error: unknown): string {
  const code = prismaCode(error);
  if (code === "P2003") {
    // Foreign key failed — the session's user no longer exists (DB was re-seeded/reset).
    return "Your login session points at a user that no longer exists — log out and log in again.";
  }
  const name = error instanceof Error ? error.name : null;
  if (process.env.NODE_ENV !== "production") {
    const message = error instanceof Error ? error.message.split("\n")[0] : String(error);
    return `${fallback} [${name ?? "Error"}${code ? ` ${code}` : ""}] ${message}`;
  }
  return code ? `${fallback} (${code})` : name ? `${fallback} (${name})` : fallback;
}

export type CloseDayResult =
  | {
      ok: true;
      date: string;
      billsCount: number;
      totalSales: number;
      cashFromBills: number;
      cashFromPayments: number;
      expectedCash: number;
      actualCash: number;
      difference: number;
    }
  | { ok: false; error: string };

/** Per-day advisory lock key — shared with voidBill so both flows serialize per Karachi day. */
function dayLockKey(dayKey: string): string {
  return `day:${dayKey}`;
}

/**
 * Recompute the day's numbers from the database (server-side, never trust client).
 * When `options.tx` is provided the reads run inside that transaction (used by
 * closeDay, which locks the day's bill rows first); otherwise a fresh read is used.
 */
export async function computeDayClosing(
  dayKey: string,
  options?: { tx?: Prisma.TransactionClient }
) {
  const client = options?.tx ?? prisma;
  const closingDate = closingDateFromYmd(dayKey);
  if (!closingDate) return null;
  const { start, end } = getSalesRange("custom", { from: dayKey, to: dayKey });

  // Sequential (not Promise.all): an interactive-transaction client must not
  // receive concurrent queries.
  const dayBills = await client.bill.findMany({
    where: { createdAt: { gte: start, lt: end } },
    select: {
      total: true,
      received: true,
      remaining: true,
      status: true,
    },
  });
  const paymentsThatDay = await client.payment.findMany({
    where: { paidAt: { gte: start, lt: end } },
    select: { amount: true, bill: { select: { status: true } } },
  });

  const computed = expectedCashForDay(
    dayBills.map((bill) => ({
      total: bill.total,
      received: bill.received,
      payments: [],
      status: bill.status,
    })),
    paymentsThatDay.map((payment) => ({
      amount: payment.amount,
      billStatus: payment.bill.status,
    }))
  );

  return { closingDate, ...computed };
}

export async function closeDay(input: unknown): Promise<CloseDayResult> {
  // Owner-only, enforced server-side.
  const session = await getSession();
  if (!session) return { ok: false, error: "Not signed in. Please log in again." };
  if (session.role !== "OWNER") {
    return { ok: false, error: "Only the owner can close the day." };
  }

  const parsed = closeDaySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }
  const { date, actualCash, notes } = parsed.data;

  // No closing in the future (compare Karachi day keys).
  const todayKey = karachiDateKey(new Date());
  if (date > todayKey) {
    return { ok: false, error: "Cannot close a future date — pick today or a past date." };
  }

  const day = closingDateFromYmd(date);
  if (!day) return { ok: false, error: "Pick a valid date." };

  try {
    return await prisma.$transaction(async (tx) => {
      // Serialize with voidBill for this Karachi day (both flows take this lock).
      await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${dayLockKey(date)}))) AS _day_lock`;

      // Already closed? (unique date — one closing per day)
      const existing = await tx.dailyClosing.findUnique({
        where: { date: day },
        select: { id: true },
      });
      if (existing) {
        return { ok: false as const, error: `The day ${date} is already closed.` };
      }

      // Lock the day's bill rows so a concurrent payment is either fully
      // committed (counted) or blocked until this close commits — never seen
      // half-applied. receivePayment locks the same rows via its guarded UPDATE.
      const { start, end } = getSalesRange("custom", { from: date, to: date });
      await tx.$queryRaw`SELECT "id" FROM "Bill" WHERE "createdAt" >= ${start} AND "createdAt" < ${end} FOR UPDATE`;

      // Recompute the day's numbers inside the same transaction (locked read).
      const computed = await computeDayClosing(date, { tx });
      if (!computed) {
        return { ok: false as const, error: "Pick a valid date." };
      }

      const difference = actualCash - computed.expectedCash;

      await tx.dailyClosing.create({
        data: {
          date: day,
          expectedCash: computed.expectedCash,
          actualCash,
          difference,
          notes: notes?.trim() ? notes.trim() : null,
          closedById: session.userId,
        },
      });

      return {
        ok: true as const,
        date,
        billsCount: computed.billsCount,
        totalSales: computed.totalSales,
        cashFromBills: computed.cashFromBills,
        cashFromPayments: computed.cashFromPayments,
        expectedCash: computed.expectedCash,
        actualCash,
        difference,
      };
    });
  } catch (error) {
    console.error("[closeDay] create failed:", error);
    if (isMissingSchemaError(error)) {
      return {
        ok: false,
        error:
          "Database is not migrated yet — run: npx prisma migrate dev --name phase5 (offline server: npx prisma migrate deploy).",
      };
    }
    return {
      ok: false,
      error: prismaFailureMessage(
        "Could not close the day (maybe it was just closed by someone else).",
        error
      ),
    };
  }
}
