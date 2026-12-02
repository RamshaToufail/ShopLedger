// Pending payment (udhaar) + expected cash math.
// All integer rupees. Client, server actions and tests share this module.

import { toInt } from "./billing";

export type PaymentLike = {
  amount: number;
  /** Required for expected-cash calculations, ignored otherwise. */
  paidAt?: Date;
};

export type BillMoneyParts = {
  total: number;
  /** Initial payment captured when the bill was created. NEVER changes later. */
  received: number;
  payments: readonly PaymentLike[];
};

/** Initial received + sum(later payments). */
export function paidSoFar(bill: BillMoneyParts): number {
  return toInt(bill.received) + sumPayments(bill.payments);
}

/** total - received - sum(payments), clamped at 0. */
export function remainingFor(bill: BillMoneyParts): number {
  return Math.max(0, toInt(bill.total) - paidSoFar(bill));
}

export function sumPayments(payments: readonly PaymentLike[]): number {
  let sum = 0;
  for (const payment of payments ?? []) {
    sum += toInt(payment?.amount);
  }
  return sum;
}

export type ClosingBillInput = BillMoneyParts & {
  status: "ACTIVE" | "VOIDED";
};

/**
 * Payments made on ACTIVE bills only, counted by payment day.
 * `paymentsOnActiveBills` must already be filtered to the day + to ACTIVE bills
 * by the caller — this function just sums them.
 */
export type DayClosing = {
  /** ACTIVE bills count for the day. */
  billsCount: number;
  /** Sum of totals of the day's ACTIVE bills. */
  totalSales: number;
  /** Sum of initial `received` of the day's ACTIVE bills. */
  cashFromBills: number;
  /** Sum of payments PAID ON the day, on ACTIVE bills. */
  cashFromPayments: number;
  /** cashFromBills + cashFromPayments. */
  expectedCash: number;
};

/**
 * Expected Cash for a Karachi day.
 *
 * @param billsOfDay  Bills CREATED on that day (both statuses — VOIDED ones are excluded here).
 * @param paymentsPaidOnDay  Payments whose paidAt falls on that day, each with the owning bill's status.
 */
export function expectedCashForDay(
  billsOfDay: readonly ClosingBillInput[],
  paymentsPaidOnDay: readonly { amount: number; billStatus: "ACTIVE" | "VOIDED" }[]
): DayClosing {
  let billsCount = 0;
  let totalSales = 0;
  let cashFromBills = 0;

  for (const bill of billsOfDay ?? []) {
    if (bill.status !== "ACTIVE") continue; // VOIDED bills are excluded entirely
    billsCount += 1;
    totalSales += toInt(bill.total);
    cashFromBills += toInt(bill.received);
  }

  let cashFromPayments = 0;
  for (const payment of paymentsPaidOnDay ?? []) {
    if (payment.billStatus !== "ACTIVE") continue; // voided bill's payments don't count
    cashFromPayments += toInt(payment.amount);
  }

  return {
    billsCount,
    totalSales,
    cashFromBills,
    cashFromPayments,
    expectedCash: cashFromBills + cashFromPayments,
  };
}
