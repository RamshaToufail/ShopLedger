import { describe, expect, it } from "vitest";
import {
  COMMON_PASSWORDS,
  MIN_PASSWORD_LENGTH,
  validateNewPassword,
} from "./password";

describe("validateNewPassword", () => {
  it("accepts a strong password", () => {
    expect(validateNewPassword("s3cure!Mango42")).toBeNull();
  });

  it("rejects passwords shorter than 8 characters", () => {
    expect(validateNewPassword("short7!")).not.toBeNull();
    expect(validateNewPassword("a".repeat(MIN_PASSWORD_LENGTH - 1))).not.toBeNull();
    expect(validateNewPassword("a".repeat(MIN_PASSWORD_LENGTH))).toBeNull();
  });

  it("rejects passwords longer than 128 characters", () => {
    expect(validateNewPassword("x".repeat(129))).not.toBeNull();
    expect(validateNewPassword("x".repeat(128))).toBeNull();
  });

  it("rejects a password identical to the current one", () => {
    expect(
      validateNewPassword("same-password-1", { current: "same-password-1" }),
    ).not.toBeNull();
    expect(
      validateNewPassword("different-pass-2", { current: "same-password-1" }),
    ).toBeNull();
  });

  it("rejects common passwords case-insensitively", () => {
    expect(validateNewPassword("owner123")).not.toBeNull();
    expect(validateNewPassword("OWNER123")).not.toBeNull();
    expect(validateNewPassword("Cashier123")).not.toBeNull();
    expect(validateNewPassword("password123")).not.toBeNull();
    expect(COMMON_PASSWORDS).toContain("cashier123");
  });

  it("treats an empty string as too short", () => {
    expect(validateNewPassword("")).not.toBeNull();
  });
});
