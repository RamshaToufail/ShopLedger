// Pure password-policy checks — shared by the change-password, create-cashier
// and reset-cashier-password server actions, and unit-tested with vitest.
// Everything here is deterministic and free of I/O (bcrypt stays in the actions).

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

/**
 * Frequently used passwords that must never be accepted. Compared
 * case-insensitively against the trimmed input.
 */
export const COMMON_PASSWORDS: readonly string[] = [
  "owner123",
  "cashier123",
  "password",
  "password1",
  "password123",
  "admin123",
  "admin1234",
  "administrator",
  "12345678",
  "123456789",
  "1234567890",
  "qwerty123",
  "qwertyuiop",
  "asdfghjkl",
  "letmein",
  "letmein123",
  "welcome1",
  "welcome123",
  "changeme",
  "changeme123",
  "shop123",
  "shop1234",
  "pakistan",
  "iloveyou",
  "abc12345",
];

/** Code-point length (an Urdu character counts as one character, not two UTF-16 units). */
function codePointLength(value: string): number {
  return Array.from(value).length;
}

/**
 * Validate a NEW password. Returns an error message, or null when acceptable.
 * Rules: ≥ 8 characters, ≤ 128, different from the current password,
 * and not a common/weak password.
 */
export function validateNewPassword(
  next: string,
  opts: { current?: string | null } = {},
): string | null {
  const value = typeof next === "string" ? next : "";

  if (codePointLength(value) < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
  }
  if (codePointLength(value) > MAX_PASSWORD_LENGTH) {
    return `Password cannot be longer than ${MAX_PASSWORD_LENGTH} characters.`;
  }
  if (opts.current != null && value === opts.current) {
    return "New password must be different from your current password.";
  }
  if (COMMON_PASSWORDS.includes(value.trim().toLowerCase())) {
    return "This password is too common. Please choose a stronger one.";
  }
  return null;
}
