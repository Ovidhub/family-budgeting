"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney, formatMoneyCompact } from "@/lib/format";

const GRID = "rgb(148 163 184 / 0.18)";

function TooltipCard({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | string; color?: string; payload?: { raw?: string } }>;
  label?: string | number;
  currency: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-pop backdrop-blur dark:border-white/10 dark:bg-[#0f1728]/95">
      {label !== undefined ? <p className="mb-1 font-semibold text-slate-700 dark:text-slate-200">{label}</p> : null}
      {payload.map((p, i) => (
        <p key={i} className="flex items-center gap-2 tabular text-slate-600 dark:text-slate-300">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
          <span className="min-w-16">{p.name}</span>
          <span className="ml-auto font-semibold text-slate-900 dark:text-white">
            {formatMoney(Number(p.value ?? 0), currency)}
          </span>
        </p>
      ))}
    </div>
  );
}

export function TrendChart({
  data,
  currency,
  height = 260,
}: {
  data: Array<{ label: string; income: number; expense: number }>;
  currency: string;
  height?: number;
}) {
  return (
    <div style={{ height }} className="text-slate-400">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={4}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "currentColor", fontSize: 11 }} />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fill: "currentColor", fontSize: 10 }}
            width={54}
            tickFormatter={(v: number) => formatMoneyCompact(v, currency).replace(/^₦/, "")}
          />
          <Tooltip content={<TooltipCard currency={currency} />} cursor={{ fill: "rgb(148 163 184 / 0.08)" }} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="income" name="Income" fill="#22a672" radius={[5, 5, 0, 0]} maxBarSize={26} />
          <Bar dataKey="expense" name="Expense" fill="#f43f5e" radius={[5, 5, 0, 0]} maxBarSize={26} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function NetAreaChart({
  data,
  currency,
  height = 220,
}: {
  data: Array<{ label: string; net: number }>;
  currency: string;
  height?: number;
}) {
  return (
    <div style={{ height }} className="text-slate-400">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="netFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "currentColor", fontSize: 11 }} />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fill: "currentColor", fontSize: 10 }}
            width={54}
            tickFormatter={(v: number) => formatMoneyCompact(v, currency).replace(/^₦/, "")}
          />
          <Tooltip content={<TooltipCard currency={currency} />} cursor={{ stroke: GRID }} />
          <Area
            type="monotone"
            dataKey="net"
            name="Net saved"
            stroke="#0ea5e9"
            strokeWidth={2.5}
            fill="url(#netFill)"
            dot={{ r: 3, strokeWidth: 0, fill: "#0ea5e9" }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryDonut({
  data,
  currency,
  height = 240,
  centerLabel,
}: {
  data: Array<{ name: string; total: number; color: string }>;
  currency: string;
  height?: number;
  centerLabel?: string;
}) {
  const total = data.reduce((s, d) => s + d.total, 0);
  return (
    <div style={{ height }} className="relative text-slate-400">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="total"
            nameKey="name"
            innerRadius="62%"
            outerRadius="88%"
            paddingAngle={2}
            strokeWidth={0}
          >
            {data.map((d, i) => (
              <Cell key={i} fill={d.color} />
            ))}
          </Pie>
          <Tooltip content={<TooltipCard currency={currency} />} />
        </PieChart>
      </ResponsiveContainer>
      {total > 0 ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <p className="text-[11px] uppercase tracking-wide text-slate-400 dark:text-slate-500">{centerLabel ?? "Total"}</p>
          <p className="text-base font-bold tabular text-slate-900 dark:text-white">{formatMoneyCompact(total, currency)}</p>
        </div>
      ) : null}
    </div>
  );
}

export function SimpleLineChart({
  data,
  dataKey,
  color = "#8b5cf6",
  name,
  currency,
  height = 200,
}: {
  data: Array<Record<string, number | string>>;
  dataKey: string;
  color?: string;
  name?: string;
  currency: string;
  height?: number;
}) {
  return (
    <div style={{ height }} className="text-slate-400">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "currentColor", fontSize: 11 }} />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fill: "currentColor", fontSize: 10 }}
            width={54}
            tickFormatter={(v: number) => formatMoneyCompact(v, currency).replace(/^₦/, "")}
          />
          <Tooltip content={<TooltipCard currency={currency} />} />
          <Line
            type="monotone"
            dataKey={dataKey}
            name={name ?? dataKey}
            stroke={color}
            strokeWidth={2.5}
            dot={{ r: 3, strokeWidth: 0, fill: color }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
