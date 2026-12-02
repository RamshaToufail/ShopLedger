// Server-side Shop Settings loader — the single source of truth for the
// Setting row (id = 1). Never throws: on a database error it logs and
// returns safe defaults so pages/receipts still render.
//
// Wrapped in React's per-request cache(): multiple components/layouts in
// the same request share one DB hit.

import { cache } from "react";
import { prisma } from "@/lib/prisma";

export type ShopSettings = {
  shopName: string;
  address: string | null;
  phone: string | null;
  /** Fixed low price (e.g. Rs. 80) — applied server-side for new bills. */
  priceLow: number;
  /** Fixed high price (e.g. Rs. 120) — applied server-side for new bills. */
  priceHigh: number;
  receiptFooter: string;
  /** 58 or 80 */
  paperWidthMm: number;
  /** "Show address and phone on receipt" toggle. */
  showAddressOnReceipt: boolean;
};

export const DEFAULT_SHOP_SETTINGS: ShopSettings = {
  shopName: "Shop Ledger",
  address: null,
  phone: null,
  priceLow: 80,
  priceHigh: 120,
  receiptFooter: "Thank You!",
  paperWidthMm: 80,
  showAddressOnReceipt: true,
};

export const getShopSettings = cache(async (): Promise<ShopSettings> => {
  try {
    const setting = await prisma.setting.findUnique({ where: { id: 1 } });
    if (!setting) return DEFAULT_SHOP_SETTINGS;
    return {
      shopName: setting.shopName,
      address: setting.address,
      phone: setting.phone,
      priceLow: setting.priceLow,
      priceHigh: setting.priceHigh,
      receiptFooter: setting.receiptFooter,
      paperWidthMm: setting.paperWidthMm,
      showAddressOnReceipt: setting.showAddressOnReceipt,
    };
  } catch (error) {
    console.error("settings: could not load Setting row, using defaults", error);
    return DEFAULT_SHOP_SETTINGS;
  }
});
