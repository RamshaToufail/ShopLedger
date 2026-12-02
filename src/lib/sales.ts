// Sales summary math — integer rupees only.
// "Total Received" = paid so far (initial received + later payments).
// "Remaining"       = outstanding udhaar (total - paid so far).

import { paidSoFar, remainingFor, type BillMoneyParts } from "./payments";

export type SaleWithPayments = BillMoneyParts;

export type SalesSummary = {
  totalSale: number;
  totalReceived: number;
  totalRemaining: number;
  totalBills: number;
};

/** Sum the ACTIVE bills of the current filter into summary cards. */
export function summarizeSales(bills: readonly SaleWithPayments[]): SalesSummary {
  let totalSale = 0;
  let totalReceived = 0;
  let totalRemaining = 0;
  for (const bill of bills ?? []) {
    totalSale += Math.trunc(bill.total) || 0;
    totalReceived += paidSoFar(bill);
    totalRemaining += remainingFor(bill);
  }
  return {
    totalSale,
    totalReceived,
    totalRemaining,
    totalBills: bills?.length ?? 0,
  };
}
