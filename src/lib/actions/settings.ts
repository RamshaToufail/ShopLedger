"use server";

// Settings server actions — all Zod-validated, OWNER-only sections marked.
// Passwords: hashed with bcrypt, never logged, never returned.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { SESSION_COOKIE } from "@/lib/jwt";
import { validateNewPassword } from "@/lib/password";
import { validatePricePair } from "@/lib/price";

export type SettingsFormState =
  | { error?: string; success?: string }
  | undefined;

/** Returns the OWNER session, or a ready-to-return error state. */
async function requireOwner() {
  const session = await getSession();
  if (!session) return { error: "Not signed in. Please log in again." } as const;
  if (session.role !== "OWNER") return { error: "Owner only." } as const;
  return { session } as const;
}

const emptyToNull = (value: string | undefined): string | null => {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
};

/* ------------------------------------------------------------------ */
/* 1) General Settings                                                */
/* ------------------------------------------------------------------ */

const generalSchema = z.object({
  shopName: z
    .string()
    .trim()
    .min(2, "Shop name must be at least 2 characters.")
    .max(80, "Shop name cannot be longer than 80 characters."),
  address: z.string().trim().max(200, "Address cannot be longer than 200 characters.").optional(),
  phone: z
    .string()
    .trim()
    .max(40, "Phone cannot be longer than 40 characters.")
    .regex(/^[+0-9()\-\s.]*$/, "Phone may only contain digits, +, spaces, dashes and brackets.")
    .optional(),
});

export async function updateGeneralSettings(
  _prev: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  const auth = await requireOwner();
  if ("error" in auth) return auth;

  const parsed = generalSchema.safeParse({
    shopName: formData.get("shopName"),
    address: formData.get("address") ?? "",
    phone: formData.get("phone") ?? "",
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const data = {
    shopName: parsed.data.shopName,
    address: emptyToNull(parsed.data.address),
    phone: emptyToNull(parsed.data.phone),
  };

  try {
    await prisma.setting.upsert({
      where: { id: 1 },
      update: data,
      create: { id: 1, ...data },
    });
  } catch (error) {
    console.error("Settings: could not save general settings", error);
    return { error: "Could not save. The database is unreachable — try again." };
  }

  revalidatePath("/", "layout"); // sidebar brand everywhere
  return { success: "General settings saved." };
}

/* ------------------------------------------------------------------ */
/* 2) Price Settings                                                  */
/* ------------------------------------------------------------------ */

export async function updatePriceSettings(
  _prev: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  const auth = await requireOwner();
  if ("error" in auth) return auth;

  // validatePricePair also rejects decimals/strings/negatives.
  const priceError = validatePricePair(
    formData.get("priceLow"),
    formData.get("priceHigh"),
  );
  if (priceError) return { error: priceError };

  const priceLow = Math.trunc(Number(String(formData.get("priceLow")).trim()));
  const priceHigh = Math.trunc(Number(String(formData.get("priceHigh")).trim()));

  try {
    await prisma.setting.upsert({
      where: { id: 1 },
      update: { priceLow, priceHigh },
      create: { id: 1, priceLow, priceHigh },
    });
  } catch (error) {
    console.error("Settings: could not save prices", error);
    return { error: "Could not save. The database is unreachable — try again." };
  }

  // NOTE: existing BillItems are NEVER touched — they store the price that
  // was in effect when the bill was created. Only future bills use the new prices.
  revalidatePath("/", "layout");
  revalidatePath("/new-bill");
  revalidatePath("/reports");
  return {
    success:
      "Prices saved. New prices apply from the next bill onwards — old bills are not affected.",
  };
}

/* ------------------------------------------------------------------ */
/* 3) Receipt Settings                                                */
/* ------------------------------------------------------------------ */

const receiptSchema = z.object({
  receiptFooter: z
    .string()
    .trim()
    .min(1, "Footer text is required.")
    .max(60, "Footer text cannot be longer than 60 characters."),
  paperWidthMm: z.coerce
    .number()
    .refine((v) => v === 58 || v === 80, "Paper width must be 58 or 80 mm."),
});

export async function updateReceiptSettings(
  _prev: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  const auth = await requireOwner();
  if ("error" in auth) return auth;

  const parsed = receiptSchema.safeParse({
    receiptFooter: formData.get("receiptFooter"),
    paperWidthMm: formData.get("paperWidthMm"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const data = {
    receiptFooter: parsed.data.receiptFooter,
    paperWidthMm: parsed.data.paperWidthMm,
    showAddressOnReceipt: formData.get("showAddressOnReceipt") === "on",
  };

  try {
    await prisma.setting.upsert({
      where: { id: 1 },
      update: data,
      create: { id: 1, ...data },
    });
  } catch (error) {
    console.error("Settings: could not save receipt settings", error);
    return { error: "Could not save. The database is unreachable — try again." };
  }

  revalidatePath("/", "layout");
  return { success: "Receipt settings saved." };
}

/* ------------------------------------------------------------------ */
/* 4) Change Password (OWNER and CASHIER — own account)               */
/* ------------------------------------------------------------------ */

export async function changePassword(
  _prev: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  const session = await getSession();
  if (!session) return { error: "Not signed in. Please log in again." };

  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!currentPassword) return { error: "Enter your current password." };
  if (newPassword !== confirmPassword) {
    return { error: "New password and confirm password do not match." };
  }

  let user;
  try {
    user = await prisma.user.findUnique({ where: { id: session.userId } });
  } catch (error) {
    console.error("Change password: database lookup failed", error);
    return { error: "Could not reach the database. Try again." };
  }
  if (!user) return { error: "Account not found." };

  const currentOk = await bcrypt.compare(currentPassword, user.password);
  if (!currentOk) return { error: "Current password is incorrect." };

  const ruleError = validateNewPassword(newPassword, { current: currentPassword });
  if (ruleError) return { error: ruleError };

  const hash = await bcrypt.hash(newPassword, 10);
  try {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hash,
        // Clear any login lockout: a successful password change proves ownership.
        failedLoginCount: 0,
        lockedUntil: null,
      },
    });
  } catch (error) {
    console.error("Change password: could not update password", error);
    return { error: "Could not save the new password. Try again." };
  }

  // End the session so the old cookie is never used again.
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/login");
}

/* ------------------------------------------------------------------ */
/* 5) Users (OWNER only) — list handled by the page; actions below    */
/* ------------------------------------------------------------------ */

const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username must be at least 3 characters.")
  .max(32, "Username cannot be longer than 32 characters.")
  .regex(
    /^[a-z0-9_.]+$/,
    "Username may only contain lowercase letters, digits, dots and underscores.",
  );

export async function createCashier(
  _prev: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  const auth = await requireOwner();
  if ("error" in auth) return auth;

  const name = String(formData.get("name") ?? "").trim();
  const usernameRaw = String(formData.get("username") ?? "");
  const newPassword = String(formData.get("password") ?? "");

  if (name.length < 2 || name.length > 80) {
    return { error: "Name must be between 2 and 80 characters." };
  }
  const usernameParsed = usernameSchema.safeParse(usernameRaw);
  if (!usernameParsed.success) {
    return { error: usernameParsed.error.issues[0]?.message ?? "Invalid username." };
  }
  const username = usernameParsed.data;

  const ruleError = validateNewPassword(newPassword);
  if (ruleError) return { error: ruleError };

  try {
    const existing = await prisma.user.findUnique({ where: { username } });
    if (existing) return { error: `Username "${username}" is already taken.` };

    const hash = await bcrypt.hash(newPassword, 10);
    await prisma.user.create({
      data: {
        name,
        username,
        password: hash,
        role: "CASHIER",
      },
    });
  } catch (error) {
    console.error("Create cashier: database error", error);
    return { error: "Could not create the account. Try again." };
  }

  revalidatePath("/settings");
  return { success: `Cashier "${username}" created. Password handed over — it can be reset anytime from this page.` };
}

export async function resetCashierPassword(
  _prev: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  const auth = await requireOwner();
  if ("error" in auth) return auth;

  const userId = String(formData.get("userId") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");

  if (!userId) return { error: "Missing user." };
  const ruleError = validateNewPassword(newPassword);
  if (ruleError) return { error: ruleError };

  let target;
  try {
    target = await prisma.user.findUnique({ where: { id: userId } });
  } catch (error) {
    console.error("Reset password: database lookup failed", error);
    return { error: "Could not reach the database. Try again." };
  }
  if (!target) return { error: "User not found." };
  if (target.role !== "CASHIER") {
    return {
      error:
        "Only cashier accounts can be reset from here. The owner changes their own password via Change Password.",
    };
  }

  const hash = await bcrypt.hash(newPassword, 10);
  try {
    await prisma.user.update({
      where: { id: target.id },
      data: {
        password: hash,
        // A reset also unlocks the account and clears failed attempts.
        failedLoginCount: 0,
        lockedUntil: null,
      },
    });
  } catch (error) {
    console.error("Reset password: could not update", error);
    return { error: "Could not reset the password. Try again." };
  }

  revalidatePath("/settings");
  return {
    success: `Password reset for "${target.username}" (account unlocked).`,
  };
}
