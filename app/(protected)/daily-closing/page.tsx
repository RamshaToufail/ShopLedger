import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { computeDayClosing } from "@/lib/actions/closing";
import { karachiDateKey } from "@/lib/date-range";
import { DailyClosingClient } from "./daily-closing-client";

export const metadata: Metadata = { title: "Daily Closing — Shop Ledger" };

const YMD = /^\d{4}-\d{2}-\d{2}$/;

export default async function DailyClosingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Owner-only page (server-side enforcement).
  const session = await requireUser();
  if (session.role !== "OWNER") {
    redirect("/new-bill");
  }

  const sp = await searchParams;
  const raw = typeof sp.date === "string" ? sp.date : "";
  // Default = today (Karachi). Invalid input falls back to today.
  const todayKey = karachiDateKey(new Date());
  const dateKey = YMD.test(raw) ? raw : todayKey;

  // Future dates are not closable — clamp to today.
  const clampedKey = dateKey > todayKey ? todayKey : dateKey;

  let dbError: string | null = null;
  let day = null as Awaited<ReturnType<typeof computeDayClosing>>;
  let dayClosed = false;
  let previousClosings: {
    id: string;
    date: Date;
    expectedCash: number;
    actualCash: number;
    difference: number;
    notes: string | null;
    closedByName: string | null;
  }[] = [];

  try {
    day = await computeDayClosing(clampedKey);
    if (day) {
      const existing = await prisma.dailyClosing.findUnique({
        where: { date: day.closingDate },
        select: { id: true, actualCash: true, notes: true, closedBy: { select: { name: true } } },
      });
      dayClosed = !!existing;
      const closings = await prisma.dailyClosing.findMany({
        orderBy: { date: "desc" },
        take: 30,
        include: { closedBy: { select: { name: true } } },
      });
      previousClosings = closings.map((c) => ({
        id: c.id,
        date: c.date,
        expectedCash: c.expectedCash,
        actualCash: c.actualCash,
        difference: c.difference,
        notes: c.notes,
        closedByName: c.closedBy?.name ?? null,
      }));
    }
  } catch (error) {
    console.error("Daily Closing: database query failed", error);
    dbError =
      "Could not load closing data from the database. Check your DATABASE_URL and that the database is reachable.";
  }

  return (
    <DailyClosingClient
      dateKey={clampedKey}
      todayKey={todayKey}
      day={
        day
          ? {
              billsCount: day.billsCount,
              totalSales: day.totalSales,
              cashFromBills: day.cashFromBills,
              cashFromPayments: day.cashFromPayments,
              expectedCash: day.expectedCash,
            }
          : null
      }
      dayAlreadyClosed={dayClosed}
      previousClosings={previousClosings}
      dbError={dbError}
      closedByYou={session.name}
    />
  );
}
