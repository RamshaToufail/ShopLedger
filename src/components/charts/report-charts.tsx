"use client";

import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatRs } from "@/lib/format";

const BLUE = "#2563eb"; // Sales
const GREEN = "#059669"; // Received
const SLATE = "#94a3b8"; // Last week

type RsTooltipPayloadItem = {
  name?: string | number;
  value?: number | string;
  payload?: Record<string, unknown>;
  color?: string;
};

/** Shared tooltip — label on top, one line per series, money formatted. */
function RsTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: RsTooltipPayloadItem[];
  label?: string | number;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-lg backdrop-blur">
      <p className="mb-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <ul className="space-y-0.5">
        {payload.map((item, index) => (
          <li
            key={index}
            className="flex items-center gap-2 text-xs font-bold text-navy-900"
          >
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: item.color ?? BLUE }}
            />
            <span className="text-slate-500">{item.name}:</span>
            <span className="tabular-nums">
              {formatRs(Number(item.value ?? 0))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const compactRs = (value: number) =>
  value >= 100000
    ? `${Math.round(value / 1000)}k`
    : value >= 1000
      ? `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`
      : String(value);

/* ------------------------------------------------------------------ */
/* Dashboard: This Week vs Last Week (Mon–Sun)                        */
/* ------------------------------------------------------------------ */

export function WeekCompareChart({
  points,
}: {
  /** 7 entries, Mon..Sun; thisWeek values may be null for future days */
  points: { label: string; thisWeek: number | null; lastWeek: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height={230}>
      <LineChart data={points} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 12, fill: "#64748b", fontWeight: 600 }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "#94a3b8" }}
          tickLine={false}
          axisLine={false}
          tickFormatter={compactRs}
          width={44}
        />
        <Tooltip content={<RsTooltip />} />
        <Legend wrapperStyle={{ fontSize: 12, fontWeight: 700 }} />
        <Line
          type="monotone"
          dataKey="thisWeek"
          name="This Week"
          stroke={BLUE}
          strokeWidth={3}
          dot={{ r: 4, fill: BLUE }}
          activeDot={{ r: 6 }}
          connectNulls={false}
        />
        <Line
          type="monotone"
          dataKey="lastWeek"
          name="Last Week"
          stroke={SLATE}
          strokeWidth={2.5}
          strokeDasharray="6 4"
          dot={{ r: 3, fill: SLATE }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

/* ------------------------------------------------------------------ */
/* Reports: Sales vs Received trend (per day, or per hour on Daily)   */
/* ------------------------------------------------------------------ */

export function TrendChart({
  points,
}: {
  points: { label: string; sales: number; received: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height={250}>
      <ComposedChart data={points} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11, fill: "#64748b", fontWeight: 600 }}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
          minTickGap={18}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "#94a3b8" }}
          tickLine={false}
          axisLine={false}
          tickFormatter={compactRs}
          width={44}
        />
        <Tooltip content={<RsTooltip />} />
        <Legend wrapperStyle={{ fontSize: 12, fontWeight: 700 }} />
        <Area
          type="monotone"
          dataKey="sales"
          name="Sales"
          stroke={BLUE}
          strokeWidth={3}
          fill={BLUE}
          fillOpacity={0.12}
          dot={false}
          activeDot={{ r: 5 }}
        />
        <Line
          type="monotone"
          dataKey="received"
          name="Received"
          stroke={GREEN}
          strokeWidth={3}
          dot={false}
          activeDot={{ r: 5 }}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/* ------------------------------------------------------------------ */
/* Reports (Daily tab): hourly sales bar chart                        */
/* ------------------------------------------------------------------ */

function HourlyTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { payload?: { bills?: number; sales?: number } }[];
  label?: string | number;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload ?? {};
  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-lg backdrop-blur">
      <p className="mb-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">
        {label}:00 – {label}:59 (Karachi)
      </p>
      <p className="text-xs font-bold text-navy-900">
        Sales: <span className="tabular-nums">{formatRs(Number(row.sales ?? 0))}</span>
      </p>
      <p className="text-xs font-bold text-navy-900">
        Bills: <span className="tabular-nums">{Number(row.bills ?? 0)}</span>
      </p>
    </div>
  );
}

export function HourlyChart({
  points,
}: {
  points: { label: string; sales: number; bills: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={points} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 10, fill: "#64748b", fontWeight: 600 }}
          tickLine={false}
          axisLine={false}
          interval={2}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "#94a3b8" }}
          tickLine={false}
          axisLine={false}
          tickFormatter={compactRs}
          width={44}
        />
        <Tooltip content={<HourlyTooltip />} cursor={{ fill: "rgba(37, 99, 235, 0.08)" }} />
        <Legend wrapperStyle={{ fontSize: 12, fontWeight: 700 }} />
        <Bar
          dataKey="sales"
          name="Sales (Rs.)"
          fill={BLUE}
          radius={[6, 6, 0, 0]}
          maxBarSize={26}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
