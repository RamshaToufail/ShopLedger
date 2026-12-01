// Sales summary math — integer rupees only.

export type SaleLike = {
  total: number;
  received: number;
  remaining: number;
};

export type SalesSummary = {
  totalSale: number;
  totalReceived: number;
  totalRemaining: number;
  totalBills: number;
};

/** Sum the ACTIVE bills of the current filter into summary cards. */
export function summarizeSales(bills: readonly SaleLike[]): SalesSummary {
  let totalSale = 0;
  let totalReceived = 0;
  let totalRemaining = 0;
  for (const bill of bills) {
    totalSale += Math.trunc(bill.total) || 0;
    totalReceived += Math.trunc(bill.received) || 0;
    totalRemaining += Math.trunc(bill.remaining) || 0;
  }
  return {
    totalSale,
    totalReceived,
    totalRemaining,
    totalBills: bills.length,
  };
}
