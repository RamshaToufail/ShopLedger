import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { NewBillClient } from "./new-bill-client";

export const metadata: Metadata = { title: "New Bill — Shop Ledger" };

// Prices come from Settings so cashiers never see stale hardcoded values.
async function getFixedPrices() {
  try {
    const setting = await prisma.setting.findUnique({ where: { id: 1 } });
    return {
      priceLow: setting?.priceLow ?? 80,
      priceHigh: setting?.priceHigh ?? 120,
    };
  } catch (error) {
    console.error("New Bill: could not load Setting, using defaults", error);
    return { priceLow: 80, priceHigh: 120 };
  }
}

export default async function NewBillPage() {
  const session = await requireUser();
  const { priceLow, priceHigh } = await getFixedPrices();

  return (
    <NewBillClient
      priceLow={priceLow}
      priceHigh={priceHigh}
      cashierName={session.name}
    />
  );
}
