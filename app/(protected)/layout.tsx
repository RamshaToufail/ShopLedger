import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell/app-shell";
import { getSession } from "@/lib/session";

export default async function ProtectedLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Server-side session check for every protected screen. Route protection
  // is also enforced by proxy.ts — this is defense in depth.
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <AppShell
      user={{
        name: session.name,
        username: session.username,
        role: session.role,
      }}
    >
      {children}
    </AppShell>
  );
}
