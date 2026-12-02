import { describe, expect, it } from "vitest";
import { validatePricePair } from "./price";

describe("validatePricePair", () => {
  it("accepts the defaults", () => {
    expect(validatePricePair(80, 120)).toBeNull();
  });

  it("accepts string input (form data)", () => {
    expect(validatePricePair("80", "120")).toBeNull();
  });

  it("rejects priceLow >= priceHigh", () => {
    expect(validatePricePair(120, 80)).not.toBeNull();
    expect(validatePricePair(100, 100)).not.toBeNull();
  });

  it("rejects zero, negatives and non-integers", () => {
    expect(validatePricePair(0, 120)).not.toBeNull();
    expect(validatePricePair(80, 0)).not.toBeNull();
    expect(validatePricePair(-5, 120)).not.toBeNull();
    expect(validatePricePair(80.5, 120)).not.toBeNull();
    expect(validatePricePair(80, 120.25)).not.toBeNull();
  });

  it("rejects empty and non-numeric input", () => {
    expect(validatePricePair("", 120)).not.toBeNull();
    expect(validatePricePair(80, "")).not.toBeNull();
    expect(validatePricePair("abc", "def")).not.toBeNull();
  });
});
