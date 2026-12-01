import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  SESSION_COOKIE,
  homePathForRole,
  verifySessionToken,
  type SessionPayload,
} from "./jwt";

export type { SessionPayload };
export { homePathForRole };

/** Returns the current session (from the httpOnly cookie) or null. */
export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

/** Requires a logged-in user; redirects to /login otherwise. */
export async function requireUser(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

/** Requires an OWNER; cashiers are sent to /new-bill (their home). */
export async function requireRole(role: "OWNER"): Promise<SessionPayload> {
  const session = await requireUser();
  if (session.role !== role) redirect("/new-bill");
  return session;
}
