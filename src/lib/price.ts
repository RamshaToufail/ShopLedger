// Price-pair validation for Price Settings — pure, unit-tested with vitest.
// The two fixed prices must be positive integers with priceLow < priceHigh.

import { MAX_PRICE } from "./billing";

/**
 * Validate the fixed price pair. Accepts strings or numbers, so it can be
 * fed form data or parsed values directly. Returns an error message, or
 * null when valid.
 */
export function validatePricePair(
  priceLow: unknown,
  priceHigh: unknown,
): string | null {
  const low = typeof priceLow === "string" ? Number(priceLow.trim()) : priceLow;
  const high = typeof priceHigh === "string" ? Number(priceHigh.trim()) : priceHigh;

  if (typeof low !== "number" || typeof high !== "number" || Number.isNaN(low) || Number.isNaN(high)) {
    return "Prices must be numbers.";
  }
  if (!Number.isInteger(low) || !Number.isInteger(high)) {
    return "Prices must be whole rupees (no decimals).";
  }
  if (low < 1 || high < 1) {
    return "Prices must be at least Rs. 1.";
  }
  if (low > MAX_PRICE || high > MAX_PRICE) {
    return `Prices cannot exceed Rs. ${MAX_PRICE.toLocaleString("en-PK")}.`;
  }
  if (low >= high) {
    return "Price Low must be smaller than Price High.";
  }
  return null;
}
