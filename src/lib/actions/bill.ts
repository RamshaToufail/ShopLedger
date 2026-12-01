"use server";

import { z } from "zod";
import { ItemType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import {
  MAX_PRICE,
  MAX_QUANTITY,
  computeSettlement,
  computeTotals,
} from "@/lib/billing";

const otherItemSchema = z.object({
  price: z.number().int().min(1, "Other item price must be at least Rs. 1.").max(MAX_PRICE),
  quantity: z.number().int().min(1, "Other item quantity must be at least 1.").max(MAX_QUANTITY),
});

const billSchema = z.object({
  fixedLowQty: z.number().int().min(0).max(MAX_QUANTITY),
  fixedHighQty: z.number().int().min(0).max(MAX_QUANTITY),
  otherItems: z.array(otherItemSchema).max(100),
  /** What the customer handed over (tendered). */
  tendered: z.number().int().min(0, "Received amount cannot be negative.").max(100_000_000),
  customerName: z.string().trim().max(120).optional(),
  customerPhone: z.string().trim().max(40).optional(),
});

export type SaveBillResult =
  | {
      ok: true;
      billNo: number;
      total: number;
      /** received stored on the bill (capped at total) */
      received: number;
      remaining: number;
      /** change the customer should get back (not stored) */
      change: number;
      /** ISO timestamp of the created bill (for the receipt) */
      createdAt: string;
    }
  | { ok: false; error: string };

export async function saveBill(input: unknown): Promise<SaveBillResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "Not signed in. Please log in again." };

  const parsed = billSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid bill data." };
  }
  const data = parsed.data;

  // Prices come from Settings (never hardcoded, never trusted from client).
  const setting = await prisma.setting.findUnique({ where: { id: 1 } });
  const priceLow = setting?.priceLow ?? 80;
  const priceHigh = setting?.priceHigh ?? 120;

  const totals = computeTotals({
    priceLow,
    priceHigh,
    fixedLowQty: data.fixedLowQty,
    fixedHighQty: data.fixedHighQty,
    otherItems: data.otherItems,
  });

  if (totals.itemCount === 0) {
    return { ok: false, error: "Bill is empty. Add at least one item." };
  }

  const settlement = computeSettlement(totals.total, data.tendered);
  const customerName = data.customerName?.trim() ?? "";
  const customerPhone = data.customerPhone?.trim() ?? "";

  if (settlement.remaining > 0 && customerName.length === 0) {
    return {
      ok: false,
      error: "Customer name is required when there is a remaining amount.",
    };
  }

  // Build the item rows with the prices that apply RIGHT NOW.
  const items: {
    type: ItemType;
    price: number;
    quantity: number;
    subtotal: number;
  }[] = [];
  if (data.fixedLowQty > 0) {
    items.push({
      type: ItemType.FIXED_80,
      price: priceLow,
      quantity: data.fixedLowQty,
      subtotal: priceLow * data.fixedLowQty,
    });
  }
  if (data.fixedHighQty > 0) {
    items.push({
      type: ItemType.FIXED_120,
      price: priceHigh,
      quantity: data.fixedHighQty,
      subtotal: priceHigh * data.fixedHighQty,
    });
  }
  for (const row of data.otherItems) {
    items.push({
      type: ItemType.OTHER,
      price: row.price,
      quantity: row.quantity,
      subtotal: row.price * row.quantity,
    });
  }

  try {
    const bill = await prisma.$transaction((tx) =>
      tx.bill.create({
        data: {
          total: totals.total,
          // Store only what counts against THIS bill. Change is NOT stored.
          received: settlement.received,
          remaining: settlement.remaining,
          customerName: settlement.remaining > 0 ? customerName : null,
          customerPhone: settlement.remaining > 0 && customerPhone ? customerPhone : null,
          createdById: session.userId,
          items: { create: items },
        },
        select: {
          billNo: true,
          total: true,
          received: true,
          remaining: true,
          createdAt: true,
        },
      })
    );

    return {
      ok: true,
      billNo: bill.billNo,
      total: bill.total,
      received: bill.received,
      remaining: bill.remaining,
      change: settlement.change,
      createdAt: bill.createdAt.toISOString(),
    };
  } catch (error) {
    console.error("saveBill: transaction failed", error);
    return { ok: false, error: "Could not save the bill. Please try again." };
  }
}
