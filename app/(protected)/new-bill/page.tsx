import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { NewBillClient } from "./new-bill-client";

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

export default async function NewBillPage() {
  const session = await requireUser();
  const { priceLow, priceHigh, ...shop } = await getPageSettings();

  return (
    <NewBillClient
      priceLow={priceLow}
      priceHigh={priceHigh}
      cashierName={session.name}
      shop={shop}
    />
  );
}
