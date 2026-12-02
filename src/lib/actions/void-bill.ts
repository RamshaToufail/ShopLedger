"use server";

import { z } from "zod";
import { BillStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { closingDateFromYmd, karachiDateKey } from "@/lib/date-range";

const voidBillSchema = z.object({
  billNo: z.number().int().positive(),
  reason: z
    .string()
    .trim()
    .min(3, "Reason is required (at least 3 characters).")
    .max(500, "Reason is too long (max 500 characters)."),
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

export type VoidBillResult = { ok: true } | { ok: false; error: string };

export async function voidBill(input: unknown): Promise<VoidBillResult> {
  // Owner-only, enforced server-side.
  const session = await getSession();
  if (!session) return { ok: false, error: "Not signed in. Please log in again." };
  if (session.role !== "OWNER") {
    return { ok: false, error: "Only the owner can void bills." };
  }

  const parsed = voidBillSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }
  const { billNo, reason } = parsed.data;

  try {
    // One transaction: the day-closed check and the void itself are serialized
    // with closeDay through a per-day advisory lock (both flows take the same
    // lock) and a `FOR UPDATE` read of the bill row. No interleaving possible.
    return await prisma.$transaction(async (tx) => {
      const bill = await tx.bill.findUnique({
        where: { billNo },
        select: { id: true, status: true, createdAt: true },
      });
      if (!bill) return { ok: false as const, error: "Bill not found." };
      if (bill.status === BillStatus.VOIDED) {
        return { ok: false as const, error: "This bill is already VOIDED." };
      }

      const dayKey = karachiDateKey(bill.createdAt);
      // Serialize with closeDay for this Karachi day (both flows take this lock).
      await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${`day:${dayKey}`}))) AS _day_lock`;

      // Lock the bill row — pairs with closeDay's day-scoped FOR UPDATE snapshot.
      await tx.$queryRaw`SELECT "id" FROM "Bill" WHERE "id" = ${bill.id} FOR UPDATE`;

      // An ACTIVE bill with any payment cannot be voided — the money that was
      // taken has to be reconciled first (business rule, enforced server-side).
      const paymentsCount = await tx.payment.count({ where: { billId: bill.id } });
      if (paymentsCount > 0) {
        return {
          ok: false as const,
          error: "Is bill par payments hui hain, pehle unka hisaab alag karein.",
        };
      }

      // If the bill's day is already closed, it cannot be voided.
      const closingDate = closingDateFromYmd(dayKey);
      const closing = closingDate
        ? await tx.dailyClosing.findUnique({
            where: { date: closingDate },
            select: { id: true, createdAt: true },
          })
        : null;
      if (closing) {
        return {
          ok: false as const,
          error: `The day ${dayKey} is already closed — this bill can no longer be voided.`,
        };
      }

      // Atomic guard: never flip a VOIDED bill (and never hard-delete).
      const updated = await tx.bill.updateMany({
        where: { id: bill.id, status: BillStatus.ACTIVE },
        data: {
          status: BillStatus.VOIDED,
          voidReason: reason,
          voidedAt: new Date(),
          voidedById: session.userId,
        },
      });
      if (updated.count === 0) {
        return { ok: false as const, error: "Could not void — the bill was already voided." };
      }

      return { ok: true } as const;
    });
  } catch (error) {
    console.error("[voidBill] failed:", error);
    if (isMissingSchemaError(error)) {
      return {
        ok: false,
        error:
          "Database is not migrated yet — run: npx prisma migrate dev --name phase5 (offline server: npx prisma migrate deploy).",
      };
    }
    return { ok: false, error: prismaFailureMessage("Could not void the bill. Please try again.", error) };
  }
}
