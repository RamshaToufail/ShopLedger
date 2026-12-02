import type { Metadata } from "next";
import { requireRole } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getShopSettings } from "@/lib/settings";
import { SettingsClient } from "@/components/settings/settings-client";
import { requestNowMs } from "@/lib/now";
import type { UserRow } from "@/components/settings/users-section";

export const metadata: Metadata = { title: "Settings — Shop Ledger" };

export default async function SettingsPage() {
  await requireRole("OWNER");
  const setting = await getShopSettings();

  let users: UserRow[] = [];
  let usersError: string | null = null;
  try {
    const rows = await prisma.user.findMany({
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        name: true,
        username: true,
        role: true,
        lockedUntil: true,
      },
    });
    users = rows.map((row) => ({
      id: row.id,
      name: row.name,
      username: row.username,
      role: row.role,
      lockedUntil: row.lockedUntil ? row.lockedUntil.toISOString() : null,
    }));
  } catch (error) {
    console.error("Settings: could not load users", error);
    usersError =
      "Could not load the users list from the database. General/Price/Receipt settings can still be changed.";
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      {usersError && (
        <p
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-800"
        >
          {usersError}
        </p>
      )}
      <SettingsClient
        setting={setting}
        users={users}
        serverNowMs={requestNowMs()}
      />
    </div>
  );
}
