import { describe, expect, it } from "vitest";
import {
  LOCKOUT_MINUTES,
  MAX_FAILED_ATTEMPTS,
  isAccountLocked,
  lockedMinutesRemaining,
  lockoutReset,
  registerFailedAttempt,
} from "./lockout";

const NOW = new Date("2026-12-02T10:00:00.000Z");

describe("registerFailedAttempt", () => {
  it("increments the counter below the limit without locking", () => {
    expect(registerFailedAttempt(0, NOW)).toEqual({
      failedLoginCount: 1,
      lockedUntil: null,
    });
    expect(registerFailedAttempt(3, NOW)).toEqual({
      failedLoginCount: 4,
      lockedUntil: null,
    });
  });

  it("locks for 15 minutes on the 5th failure and resets the counter", () => {
    const result = registerFailedAttempt(MAX_FAILED_ATTEMPTS - 1, NOW);
    expect(result.failedLoginCount).toBe(0);
    expect(result.lockedUntil).not.toBeNull();
    expect(result.lockedUntil!.getTime()).toBe(
      NOW.getTime() + LOCKOUT_MINUTES * 60 * 1000,
    );
  });

  it("handles a null/undefined counter (fresh row)", () => {
    expect(registerFailedAttempt(null, NOW).failedLoginCount).toBe(1);
    expect(registerFailedAttempt(undefined, NOW).failedLoginCount).toBe(1);
  });
});

describe("isAccountLocked", () => {
  it("is false when lockedUntil is null or in the past", () => {
    expect(isAccountLocked(null, NOW)).toBe(false);
    expect(isAccountLocked(undefined, NOW)).toBe(false);
    expect(isAccountLocked(new Date(NOW.getTime() - 1), NOW)).toBe(false);
  });

  it("is true while lockedUntil is in the future", () => {
    expect(isAccountLocked(new Date(NOW.getTime() + 60_000), NOW)).toBe(true);
  });
});

describe("lockedMinutesRemaining", () => {
  it("returns 0 when not locked", () => {
    expect(lockedMinutesRemaining(null, NOW)).toBe(0);
    expect(lockedMinutesRemaining(new Date(NOW.getTime() - 1), NOW)).toBe(0);
  });

  it("rounds up partial minutes", () => {
    expect(
      lockedMinutesRemaining(new Date(NOW.getTime() + 60_000), NOW),
    ).toBe(1);
    expect(
      lockedMinutesRemaining(new Date(NOW.getTime() + 61_000), NOW),
    ).toBe(2);
    expect(
      lockedMinutesRemaining(new Date(NOW.getTime() + 15 * 60_000), NOW),
    ).toBe(15);
  });
});

describe("lockoutReset", () => {
  it("clears counter and lock", () => {
    expect(lockoutReset()).toEqual({ failedLoginCount: 0, lockedUntil: null });
  });
});
