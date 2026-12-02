// Login brute-force protection — pure logic, unit-tested with vitest.
// State lives in the User table (failedLoginCount / lockedUntil) so it works
// correctly on serverless deployments (Vercel) where memory is not shared.
//
// Rules:
//   - 5 wrong attempts in a row  -> the account is locked for 15 minutes.
//   - Reaching the limit resets the counter (a fresh 5 tries after unlock).
//   - While locked, attempts are rejected before any password check.
//   - A successful login resets the counter and clears any expired lock.

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MINUTES = 15;
export const LOCKOUT_MS = LOCKOUT_MINUTES * 60 * 1000;

/** True while `lockedUntil` is in the future. */
export function isAccountLocked(
  lockedUntil: Date | null | undefined,
  now: Date = new Date(),
): boolean {
  return !!lockedUntil && lockedUntil.getTime() > now.getTime();
}

/** Whole minutes remaining on the lock (rounded up); 0 when not locked. */
export function lockedMinutesRemaining(
  lockedUntil: Date | null | undefined,
  now: Date = new Date(),
): number {
  if (!isAccountLocked(lockedUntil, now)) return 0;
  return Math.ceil(((lockedUntil as Date).getTime() - now.getTime()) / 60_000);
}

/**
 * Register one failed login attempt.
 * Returns the values to persist on the User row. On the 5th consecutive
 * failure the counter resets to 0 and a 15-minute lock is set.
 */
export function registerFailedAttempt(
  currentCount: number | null | undefined,
  now: Date = new Date(),
): { failedLoginCount: number; lockedUntil: Date | null } {
  const count = Math.max(0, Math.trunc(currentCount ?? 0)) + 1;
  if (count >= MAX_FAILED_ATTEMPTS) {
    return { failedLoginCount: 0, lockedUntil: new Date(now.getTime() + LOCKOUT_MS) };
  }
  return { failedLoginCount: count, lockedUntil: null };
}

/** Values that clear all lockout state (after a successful login / password change). */
export function lockoutReset(): { failedLoginCount: number; lockedUntil: null } {
  return { failedLoginCount: 0, lockedUntil: null };
}
