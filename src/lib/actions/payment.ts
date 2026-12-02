"use server";

import { z } from "zod";
import { BillStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { remainingFor } from "@/lib/payments";

const receivePaymentSchema = z.object({
  billNo: z.number().int().positive(),
  amount: z
    .number()
    .int("Amount must be a whole rupee value.")
    .min(1, "Amount must be at least Rs. 1.")
    .max(100_000_000),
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

export type ReceivePaymentResult =
  | {
      ok: true;
      paymentId: string;
      billNo: number;
      amount: number;
      paidAt: string;
      previousRemaining: number;
      newRemaining: number;
      paidSoFarAfter: number;
      customerName: string | null;
      customerPhone: string | null;
      total: number;
      receivedInitial: number;
    }
  | { ok: false; error: string };

export async function receivePayment(
  input: unknown
): Promise<ReceivePaymentResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "Not signed in. Please log in again." };

  const parsed = receivePaymentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid payment." };
  }
  const { billNo, amount } = parsed.data;

  try {
    return await prisma.$transaction(async (tx) => {
      const bill = await tx.bill.findUnique({
        where: { billNo },
        include: { payments: { select: { amount: true } } },
      });
      if (!bill) return { ok: false as const, error: "Bill not found." };
      if (bill.status === BillStatus.VOIDED) {
        return { ok: false as const, error: "This bill is VOIDED — no payment can be taken." };
      }

      const previousRemaining = remainingFor(bill);
      if (previousRemaining <= 0) {
        return { ok: false as const, error: "This bill is already fully paid." };
      }
      if (amount > previousRemaining) {
        return {
          ok: false as const,
          error: `Amount cannot be more than the remaining Rs. ${previousRemaining}.`,
        };
      }

      // Atomic guard: only decrement if the stored remaining covers THIS payment
      // and the bill is still ACTIVE — protects against double/concurrent submits.
      const updated = await tx.bill.updateMany({
        where: { id: bill.id, status: BillStatus.ACTIVE, remaining: { gte: amount } },
        data: { remaining: { decrement: amount } },
      });
      if (updated.count === 0) {
        return {
          ok: false as const,
          error: "Could not apply the payment — the remaining amount changed. Refresh and try again.",
        };
      }

      const payment = await tx.payment.create({
        data: { billId: bill.id, amount, receivedById: session.userId },
        select: { id: true, paidAt: true },
      });

      return {
        ok: true as const,
        paymentId: payment.id,
        billNo: bill.billNo,
        amount,
        paidAt: payment.paidAt.toISOString(),
        previousRemaining,
        newRemaining: previousRemaining - amount,
        paidSoFarAfter: bill.total - (previousRemaining - amount),
        customerName: bill.customerName,
        customerPhone: bill.customerPhone,
        total: bill.total,
        receivedInitial: bill.received,
      };
    });
  } catch (error) {
    console.error("[receivePayment] transaction failed:", error);
    if (isMissingSchemaError(error)) {
      return {
        ok: false,
        error:
          "Database is not migrated yet — run: npx prisma migrate dev --name phase5 (offline server: npx prisma migrate deploy).",
      };
    }
    return { ok: false, error: prismaFailureMessage("Could not save the payment. Please try again.", error) };
  }
}
