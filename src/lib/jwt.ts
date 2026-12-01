import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "shop_ledger_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export type SessionRole = "OWNER" | "CASHIER";

export type SessionPayload = {
  userId: string;
  name: string;
  username: string;
  role: SessionRole;
};

export function homePathForRole(role: SessionRole): string {
  return role === "OWNER" ? "/dashboard" : "/new-bill";
}

function secretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "AUTH_SECRET is missing or too short (min 16 characters). Set it in .env — see .env.example."
    );
  }
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(
  payload: SessionPayload
): Promise<string> {
  return new SignJWT({
    name: payload.name,
    username: payload.username,
    role: payload.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      algorithms: ["HS256"],
    });

    const role = payload.role;
    if (
      typeof payload.sub !== "string" ||
      (role !== "OWNER" && role !== "CASHIER") ||
      typeof payload.name !== "string" ||
      typeof payload.username !== "string"
    ) {
      return null;
    }

    return {
      userId: payload.sub,
      name: payload.name,
      username: payload.username,
      role,
    };
  } catch {
    // Token expired, tampered with, or signed with a different secret.
    return null;
  }
}
