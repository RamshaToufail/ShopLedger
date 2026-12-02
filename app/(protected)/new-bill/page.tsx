import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { NewBillClient } from "./new-bill-client";
import { closingDateForToday } from "@/lib/date-range";
import { getShopSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "New Bill — Shop Ledger" };

// Small non-blocking warning: today already has a DailyClosing.
async function isTodayClosed(): Promise<boolean> {
  try {
    const closing = await prisma.dailyClosing.findUnique({
      where: { date: closingDateForToday() },
      select: { id: true },
    });
    return !!closing;
  } catch {
    return false; // DB down — don't scare anyone with a false warning
  }
}

export default async function NewBillPage() {
  const session = await requireUser();
  // Prices come from Settings (never hardcoded, never trusted from the client).
  const [{ priceLow, priceHigh, ...shop }, todayClosed] = await Promise.all([
    getShopSettings(),
    isTodayClosed(),
  ]);

  return (
    <NewBillClient
      priceLow={priceLow}
      priceHigh={priceHigh}
      cashierName={session.name}
      shop={shop}
      todayClosed={todayClosed}
    />
  );
}
