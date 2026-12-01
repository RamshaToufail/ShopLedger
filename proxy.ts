import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  homePathForRole,
  verifySessionToken,
} from "./src/lib/jwt";

// Owner-only sections. Cashiers are redirected to /new-bill.
const OWNER_ONLY_PREFIXES = [
  "/dashboard",
  "/reports",
  "/daily-closing",
  "/settings",
];

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySessionToken(token) : null;

  // /login: only reachable when logged out; logged-in users go to their home.
  if (pathname === "/login") {
    if (session) {
      return NextResponse.redirect(
        new URL(homePathForRole(session.role), request.url)
      );
    }
    return NextResponse.next();
  }

  // Everything else matched here requires a session.
  if (!session) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Role-based access: cashiers may not open owner-only sections.
  const isOwnerOnly = OWNER_ONLY_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (session.role === "CASHIER" && isOwnerOnly) {
    return NextResponse.redirect(new URL("/new-bill", request.url));
  }

  return NextResponse.next();
}

// Run on everything except Next.js internals and files with an extension
// (images, favicon, etc.).
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
