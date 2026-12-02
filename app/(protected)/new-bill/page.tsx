import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { NewBillClient } from "./new-bill-client";
import { closingDateForToday } from "@/lib/date-range";

export const metadata: Metadata = { title: "New Bill — Shop Ledger" };

// Prices come from Settings so cashiers never see stale hardcoded values.
async function getPageSettings() {
  const fallback = {
    priceLow: 80,
    priceHigh: 120,
    shopName: "Shop Ledger",
    address: null as string | null,
    phone: null as string | null,
    receiptFooter: "Thank You!",
    paperWidthMm: 80,
  };
  try {
    const setting = await prisma.setting.findUnique({ where: { id: 1 } });
    if (!setting) return fallback;
    return {
      priceLow: setting.priceLow,
      priceHigh: setting.priceHigh,
      shopName: setting.shopName,
      address: setting.address,
      phone: setting.phone,
      receiptFooter: setting.receiptFooter,
      paperWidthMm: setting.paperWidthMm,
    };
  } catch (error) {
    console.error("New Bill: could not load Setting, using defaults", error);
    return fallback;
  }
}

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
  const [{ priceLow, priceHigh, ...shop }, todayClosed] = await Promise.all([
    getPageSettings(),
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
