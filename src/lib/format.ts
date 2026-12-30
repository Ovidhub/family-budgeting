import { format, parseISO, isValid } from "date-fns";

export const DEFAULT_CURRENCY = "NGN";

const currencyCache = new Map<string, Intl.NumberFormat>();

function formatter(currency: string): Intl.NumberFormat {
  let f = currencyCache.get(currency);
  if (!f) {
    try {
      f = new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    } catch {
      f = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 2 });
    }
    currencyCache.set(currency, f);
  }
  return f;
}

export function formatMoney(amount: number, currency: string = DEFAULT_CURRENCY): string {
  if (!isFinite(amount)) amount = 0;
  try {
    return formatter(currency).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function formatMoneyCompact(amount: number, currency: string = DEFAULT_CURRENCY): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}₦${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}₦${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 100_000) return `${sign}₦${(abs / 1_000).toFixed(1)}K`;
  return formatMoney(amount, currency);
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat("en-NG").format(n);
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const d = parseISO(dateStr);
  if (!isValid(d)) return dateStr;
  return format(d, "d MMM yyyy");
}

export function formatDateShort(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const d = parseISO(dateStr);
  if (!isValid(d)) return dateStr;
  return format(d, "d MMM");
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.replace(" ", "T") + "Z");
  if (!isValid(d)) return iso;
  return format(d, "d MMM yyyy, HH:mm");
}

export function monthKey(d: Date): string {
  return format(d, "yyyy-MM");
}

export function monthLabel(key: string): string {
  const d = parseISO(`${key}-01`);
  if (!isValid(d)) return key;
  return format(d, "MMMM yyyy");
}

export function monthLabelShort(key: string): string {
  const d = parseISO(`${key}-01`);
  if (!isValid(d)) return key;
  return format(d, "MMM");
}

export function todayKey(): string {
  return format(new Date(), "yyyy-MM-dd");
}

export function currentMonthKey(): string {
  return format(new Date(), "yyyy-MM");
}

export function lastNMonths(n: number): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    out.push(monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1)));
  }
  return out;
}

export function parseMoney(input: string | number | null | undefined): number {
  if (typeof input === "number") return isFinite(input) ? input : 0;
  if (!input) return 0;
  const cleaned = String(input).replace(/[^0-9.\-]/g, "");
  const n = parseFloat(cleaned);
  return isFinite(n) ? n : 0;
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function percent(value: number): string {
  return `${Math.round(value)}%`;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function uid(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}
