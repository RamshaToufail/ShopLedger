import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell/app-shell";
import { getSession } from "@/lib/session";
import { getShopSettings } from "@/lib/settings";

export default async function ProtectedLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Server-side session check for every protected screen. Route protection
  // is also enforced by proxy.ts — this is defense in depth.
  const session = await getSession();
  if (!session) redirect("/login");
  const shop = await getShopSettings();

  return (
    <AppShell
      user={{
        name: session.name,
        username: session.username,
        role: session.role,
      }}
      shopName={shop.shopName}
    >
      {children}
    </AppShell>
  );
}
