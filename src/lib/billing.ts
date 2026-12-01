// Pure money math for the New Bill screen.
// Rules: all money is INTEGER rupees. Never floats. Client and server both
// use these functions so the numbers always match.

export type OtherItemInput = {
  price: number;
  quantity: number;
};

export type BillTotalsInput = {
  /** Fixed low price from Setting (e.g. 80). */
  priceLow: number;
  /** Fixed high price from Setting (e.g. 120). */
  priceHigh: number;
  fixedLowQty: number;
  fixedHighQty: number;
  otherItems: OtherItemInput[];
};

export type BillTotals = {
  priceLow: number;
  priceHigh: number;
  fixedLowQty: number;
  fixedHighQty: number;
  otherQty: number;
  fixedLowSubtotal: number;
  fixedHighSubtotal: number;
  otherSubtotal: number;
  total: number;
  /** Total number of units across all item types. */
  itemCount: number;
};

export type Settlement = {
  /** What the customer handed over (tendered), clamped to >= 0. */
  tendered: number;
  /** Amount that counts against THIS bill: min(tendered, total). Change is NOT stored. */
  received: number;
  /** max(total - received, 0) */
  remaining: number;
  /** Change to give back: max(tendered - total, 0) */
  change: number;
};

/** Coerce anything to a safe non-negative integer (NaN/negative -> 0, truncates). */
export function toInt(value: unknown): number {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : NaN;
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.trunc(n));
}

/** A positive-integer quantity cap to keep typos from exploding totals. */
export const MAX_QUANTITY = 10_000;
export const MAX_PRICE = 1_000_000;

function qty(value: unknown): number {
  return Math.min(toInt(value), MAX_QUANTITY);
}

function money(value: unknown): number {
  return Math.min(toInt(value), MAX_PRICE);
}

/** Compute subtotals and grand total. Invalid "Other Price" rows are ignored. */
export function computeTotals(input: BillTotalsInput): BillTotals {
  const priceLow = money(input.priceLow);
  const priceHigh = money(input.priceHigh);

  const fixedLowQty = qty(input.fixedLowQty);
  const fixedHighQty = qty(input.fixedHighQty);

  let otherSubtotal = 0;
  let otherQty = 0;
  for (const item of input.otherItems ?? []) {
    const price = money(item?.price);
    const quantity = qty(item?.quantity);
    if (price <= 0 || quantity <= 0) continue; // ignore incomplete/invalid rows
    otherSubtotal += price * quantity;
    otherQty += quantity;
  }

  const fixedLowSubtotal = priceLow * fixedLowQty;
  const fixedHighSubtotal = priceHigh * fixedHighQty;
  const total = fixedLowSubtotal + fixedHighSubtotal + otherSubtotal;

  return {
    priceLow,
    priceHigh,
    fixedLowQty,
    fixedHighQty,
    otherQty,
    fixedLowSubtotal,
    fixedHighSubtotal,
    otherSubtotal,
    total,
    itemCount: fixedLowQty + fixedHighQty + otherQty,
  };
}

/**
 * Split a tendered amount into received (counts against this bill), remaining
 * (to udhaar / pending) and change (to return to the customer).
 *
 * received = min(tendered, total) — change is never stored as received.
 */
export function computeSettlement(total: number, tenderedRaw: unknown): Settlement {
  const safeTotal = toInt(total);
  const tendered = toInt(tenderedRaw);
  const received = Math.min(tendered, safeTotal);
  const remaining = safeTotal - received;
  const change = tendered - safeTotal > 0 ? tendered - safeTotal : 0;
  return { tendered, received, remaining, change };
}

/** True when every Other Price row is either empty or fully valid. */
export function hasIncompleteOtherRow(
  rows: { price: unknown; quantity: unknown }[]
): boolean {
  return (rows ?? []).some((row) => {
    const price = toInt(row?.price);
    const quantity = toInt(row?.quantity);
    const hasAny = price > 0 || quantity > 0;
    const hasBoth = price > 0 && quantity > 0;
    return hasAny && !hasBoth;
  });
}
