"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  createSessionToken,
  homePathForRole,
} from "@/lib/jwt";
import {
  isAccountLocked,
  lockedMinutesRemaining,
  lockoutReset,
  registerFailedAttempt,
} from "@/lib/lockout";

// Used to run a bcrypt compare even when the username does not exist,
// so login timing does not reveal which usernames are valid.
const DUMMY_PASSWORD_HASH =
  "$2a$10$C6UzMDM.H6dfI/f/IKcEeO7ZBZQfW3Q5wZHk0V0wQm0sZp0b0m0nW";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username is required."),
  password: z.string().min(1, "Password is required."),
});

export type LoginState = { error?: string } | undefined;

export async function login(
  _prevState: LoginState,
  formData: FormData
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const { username, password } = parsed.data;

  let user = null;
  try {
    user = await prisma.user.findUnique({ where: { username } });
  } catch (error) {
    console.error("Login: database lookup failed", error);
    return { error: "Login service is unavailable right now. Try again." };
  }

  // Locked? Reject before any password check — state lives in the DB,
  // so this is correct on serverless too. The message is the same for
  // good and bad passwords, revealing nothing extra.
  if (user && isAccountLocked(user.lockedUntil)) {
    const minutes = lockedMinutesRemaining(user.lockedUntil);
    return {
      error: `Too many failed attempts. This account is locked — try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
    };
  }

  const passwordOk = await bcrypt.compare(
    password,
    user?.password ?? DUMMY_PASSWORD_HASH
  );

  if (!user || !passwordOk) {
    if (user) {
      // Record the failure; on the 5th consecutive failure the account locks.
      const next = registerFailedAttempt(user.failedLoginCount);
      try {
        await prisma.user.update({ where: { id: user.id }, data: next });
      } catch (error) {
        console.error("Login: could not record failed attempt", error);
      }
      if (next.lockedUntil) {
        return {
          error:
            "Too many failed attempts (5). This account is locked for 15 minutes.",
        };
      }
    }
    return { error: "Invalid username or password." };
  }

  // Success — clear any previous failure state.
  if (user.failedLoginCount !== 0 || user.lockedUntil) {
    try {
      await prisma.user.update({ where: { id: user.id }, data: lockoutReset() });
    } catch (error) {
      // Do not block a valid login just because the reset failed.
      console.error("Login: could not reset lockout counter", error);
    }
  }

  const token = await createSessionToken({
    userId: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
  });

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_TTL_SECONDS,
    path: "/",
  });

  redirect(homePathForRole(user.role));
}

export async function logout(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/login");
}
