"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  CircleAlert,
  CircleCheck,
  CircleDollarSign,
  Coins,
  HandCoins,
  Lock,
  Loader2,
  NotebookPen,
  Receipt,
  ShoppingBag,
  type LucideIcon,
} from "lucide-react";
import { closeDay } from "@/lib/actions/closing";
import { formatKarachiDate, formatRs } from "@/lib/format";

type DaySummary = {
  billsCount: number;
  totalSales: number;
  cashFromBills: number;
  cashFromPayments: number;
  expectedCash: number;
};

export type PreviousClosing = {
  id: string;
  date: Date;
  expectedCash: number;
  actualCash: number;
  difference: number;
  notes: string | null;
  closedByName: string | null;
};

type DailyClosingClientProps = {
  dateKey: string;
  todayKey: string;
  day: DaySummary | null;
  dayAlreadyClosed: boolean;
  previousClosings: PreviousClosing[];
  dbError: string | null;
  closedByYou: string;
};

const digitsOnly = (value: string, maxLength = 10) =>
  value.replace(/\D/g, "").slice(0, maxLength);

function DiffBadge({ value }: { value: number }) {
  if (value === 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-200">
        <CircleCheck className="h-3.5 w-3.5" />
        Balanced
      </span>
    );
  }
  if (value < 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-red-700 ring-1 ring-red-200">
        Short {formatRs(-value)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-blue-800 ring-1 ring-blue-200">
      Over {formatRs(value)}
    </span>
  );
}

export function DailyClosingClient({
  dateKey,
  todayKey,
  day,
  dayAlreadyClosed,
  previousClosings,
  dbError,
  closedByYou,
}: DailyClosingClientProps) {
  const router = useRouter();
  const [actualCash, setActualCash] = useState("");
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justClosed, setJustClosed] = useState<{
    date: string;
    expectedCash: number;
    actualCash: number;
    difference: number;
  } | null>(null);

  const isToday = dateKey === todayKey;
  const expected = day?.expectedCash ?? 0;
  const parsedActual = Number(actualCash) || 0;
  const difference = parsedActual - expected;

  // Difference styling: 0 = green, <0 = red, >0 = blue
  const differenceColor =
    difference === 0
      ? "text-emerald-600"
      : difference < 0
        ? "text-red-600"
        : "text-blue-700";

  // Reset form when the selected date changes (derived-state reset during render)
  const [prevDateKey, setPrevDateKey] = useState(dateKey);
  if (prevDateKey !== dateKey) {
    setPrevDateKey(dateKey);
    setActualCash("");
    setNotes("");
    setError(null);
    setJustClosed(null);
  }

  const statCards = useMemo(
    () => [
      {
        label: "Bills Count",
        value: String(day?.billsCount ?? 0),
        icon: Receipt,
        tone: "slate" as const,
      },
      {
        label: "Total Sales",
        value: formatRs(day?.totalSales ?? 0),
        icon: ShoppingBag,
        tone: "slate" as const,
      },
      {
        label: "Cash from Bills",
        value: formatRs(day?.cashFromBills ?? 0),
        icon: Coins,
        tone: "emerald" as const,
      },
      {
        label: "Cash from Later Payments",
        value: formatRs(day?.cashFromPayments ?? 0),
        icon: HandCoins,
        tone: "emerald" as const,
      },
    ],
    [day]
  );

  const submit = async () => {
    setPending(true);
    setError(null);
    const result = await closeDay({
      date: dateKey,
      actualCash: parsedActual,
      notes: notes.trim() ? notes.trim() : undefined,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setJustClosed({
      date: result.date,
      expectedCash: result.expectedCash,
      actualCash: result.actualCash,
      difference: result.difference,
    });
    router.refresh();
  };

  const showForm = !dayAlreadyClosed && !justClosed && !dbError;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      {/* Header + date picker */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-brand-700">
            <CalendarDays className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-navy-900">Daily Closing</h1>
            <p className="text-xs font-semibold text-slate-500">
              Close the day’s books {!isToday && `· ${dateKey}`}
            </p>
          </div>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const value = new FormData(e.currentTarget).get("date");
            const next = typeof value === "string" ? value : todayKey;
            router.push(`/daily-closing?date=${encodeURIComponent(next)}`);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="date"
            name="date"
            defaultValue={dateKey}
            max={todayKey}
            aria-label="Closing date"
            className="h-12 rounded-xl border border-slate-200 px-3 text-base font-semibold outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/30"
          />
          <button
            type="submit"
            className="h-12 rounded-xl bg-brand-600 px-4 text-sm font-extrabold text-white hover:bg-brand-700"
          >
            Go
          </button>
        </form>
      </div>

      {dbError && (
        <p
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-800"
        >
          {dbError}
        </p>
      )}

      {/* Locked banners */}
      {dayAlreadyClosed && !justClosed && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
          <Lock className="h-5 w-5 shrink-0 text-amber-600" />
          <p className="text-sm font-bold text-amber-800">
            The day {dateKey} is already closed and locked. It cannot be closed again.
          </p>
        </div>
      )}
      {justClosed && (
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
          <CircleCheck className="h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <p className="text-sm font-extrabold text-emerald-800">
              Day closed! Expected {formatRs(justClosed.expectedCash)} · Actual{" "}
              {formatRs(justClosed.actualCash)} · Difference{" "}
              {justClosed.difference === 0
                ? "Balanced"
                : justClosed.difference > 0
                  ? `Over ${formatRs(justClosed.difference)}`
                  : `Short ${formatRs(-justClosed.difference)}`}
            </p>
            <p className="text-xs font-semibold text-emerald-700">
              Closed by {closedByYou}.
            </p>
          </div>
        </div>
      )}

      {/* Numbers (expected) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statCards.map((card) => (
          <StatCard key={card.label} {...card} />
        ))}
      </div>

      {/* Expected cash hero */}
      <div className="rounded-3xl border border-blue-200 bg-gradient-to-br from-blue-50 to-slate-50 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-white">
              <CircleDollarSign className="h-8 w-8" />
            </div>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-widest text-brand-800/70">
                Expected Cash
              </p>
              <p className="text-3xl font-black tabular-nums text-brand-800">
                {formatRs(expected)}
              </p>
              <p className="text-[11px] font-semibold text-slate-500">
                Initial received of today’s active bills + payments received today (voided bills excluded)
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Closing form / closed state */}
      {showForm && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-base font-extrabold uppercase tracking-wide text-slate-500">
              Drawer ka count
            </h2>

            <label
              htmlFor="actual-cash"
              className="mt-4 block text-xs font-extrabold uppercase tracking-wide text-slate-500"
            >
              Actual Cash in Drawer (Rs.)
            </label>
            <input
              id="actual-cash"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="0"
              autoFocus
              value={actualCash}
              onChange={(e) => {
                setActualCash(digitsOnly(e.target.value));
                setError(null);
              }}
              className="mt-1 h-16 w-full rounded-2xl border-2 border-slate-200 px-5 text-3xl font-black tabular-nums outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-600/20"
            />

            {/* Difference card */}
            <div className="mt-4 flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-5 py-4">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-widest text-slate-500">
                  Difference (Actual − Expected)
                </p>
                <p className="text-[11px] font-semibold text-slate-400">
                  Over = drawer has extra cash, Short = drawer is short
                </p>
              </div>
              <p
                className={`text-2xl font-black tabular-nums sm:text-3xl ${differenceColor}`}
              >
                {difference === 0
                  ? "Rs. 0"
                  : difference > 0
                    ? `+${formatRs(difference)}`
                    : `−${formatRs(-difference)}`}
              </p>
            </div>

            <label
              htmlFor="closing-notes"
              className="mt-4 block text-xs font-extrabold uppercase tracking-wide text-slate-500"
            >
              Notes (optional)
            </label>
            <textarea
              id="closing-notes"
              rows={2}
              maxLength={500}
              placeholder="e.g. customer will pay tomorrow, telly difference etc."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-base font-medium outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20"
            />

            {error && (
              <p
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-red-800"
              >
                <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" />
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={() => void submit()}
              disabled={pending || actualCash === ""}
              className="mt-4 flex h-16 w-full touch-manipulation items-center justify-center gap-2 rounded-2xl bg-brand-600 text-xl font-black text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              {pending ? (
                <>
                  <Loader2 className="h-6 w-6 animate-spin" />
                  Closing…
                </>
              ) : (
                <>
                  <Lock className="h-6 w-6" />
                  Close Day
                </>
              )}
            </button>
          </section>

          {/* Side summary */}
          <aside className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-slate-500">
              <NotebookPen className="h-4 w-4" />
              Summary — {dateKey}
            </h2>
            <dl className="mt-3 divide-y divide-slate-100 text-sm">
              {[
                ["Bills Count", String(day?.billsCount ?? 0)],
                ["Total Sales", formatRs(day?.totalSales ?? 0)],
                ["Cash from Bills", formatRs(day?.cashFromBills ?? 0)],
                [
                  "Cash from Later Payments",
                  formatRs(day?.cashFromPayments ?? 0),
                ],
                ["Expected Cash", formatRs(expected)],
              ].map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between py-2.5">
                  <dt className="font-semibold text-slate-500">{label}</dt>
                  <dd className="font-bold tabular-nums text-navy-900">{value}</dd>
                </div>
              ))}
            </dl>
            {isToday && (
              <p className="mt-3 rounded-xl bg-slate-50 p-3 text-[11px] font-semibold leading-snug text-slate-500">
                After closing, the New Bill screen shows a small yellow warning —
                billing is not blocked.
              </p>
            )}
          </aside>
        </div>
      )}

      {/* Previous closings */}
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500">
            Previous Closings
          </h2>
          <p className="text-xs font-semibold text-slate-400">
            {previousClosings.length} recent
          </p>
        </div>
        {previousClosings.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm font-medium text-slate-400">
            Abhi tak koi closing nahi hui.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[680px] w-full text-sm sm:text-base">
              <thead>
                <tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3 text-right">Expected</th>
                  <th className="px-5 py-3 text-right">Actual</th>
                  <th className="px-5 py-3 text-right">Difference</th>
                  <th className="px-5 py-3 text-right">Closed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {previousClosings.map((closing) => (
                  <tr key={closing.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <div className="font-bold text-navy-900">
                        {formatKarachiDate(closing.date)}
                      </div>
                      {closing.notes && (
                        <div className="max-w-[240px] truncate text-xs font-medium text-slate-500">
                          {closing.notes}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right font-bold tabular-nums text-slate-700">
                      {formatRs(closing.expectedCash)}
                    </td>
                    <td className="px-5 py-3 text-right font-bold tabular-nums text-navy-900">
                      {formatRs(closing.actualCash)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <DiffBadge value={closing.difference} />
                    </td>
                    <td className="px-5 py-3 text-right text-xs font-medium text-slate-500">
                      {closing.closedByName ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

const toneClasses = {
  slate: "bg-slate-100 text-slate-600",
  emerald: "bg-emerald-100 text-emerald-700",
} as const;

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  tone: keyof typeof toneClasses;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2.5">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${toneClasses[tone]}`}
        >
          <Icon className="h-5 w-5" strokeWidth={2} />
        </div>
        <p className="text-[11px] font-extrabold uppercase leading-tight tracking-wide text-slate-500">
          {label}
        </p>
      </div>
      <p className="mt-2 text-xl font-black tabular-nums text-navy-900 sm:text-2xl">
        {value}
      </p>
    </div>
  );
}
