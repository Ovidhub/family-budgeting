"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { cn } from "@/lib/format";
import { Icon } from "./icon";
import { ThemeToggle } from "./theme";
import { TransactionModal, type TxnFormDefaults } from "./transaction-modal";
import type { Account, Category, Member } from "@/lib/types";

const NAV = [
  { href: "/", label: "Dashboard", icon: "layout-dashboard" },
  { href: "/transactions", label: "Transactions", icon: "arrow-left-right" },
  { href: "/budgets", label: "Budgets", icon: "chart-pie" },
  { href: "/goals", label: "Goals & Savings", icon: "target" },
  { href: "/recurring", label: "Recurring", icon: "repeat" },
  { href: "/reports", label: "Reports", icon: "bar-chart-3" },
  { href: "/accounts", label: "Accounts", icon: "wallet" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

interface ShellData {
  accounts: Pick<Account, "id" | "name" | "type" | "color" | "icon">[];
  categories: Pick<Category, "id" | "name" | "type" | "icon" | "color">[];
  members: Pick<Member, "id" | "name" | "color">[];
}

interface UIContextValue extends ShellData {
  openTransaction: (preset?: TxnFormDefaults) => void;
}

const UIContext = createContext<UIContextValue | null>(null);

export function useUI(): UIContextValue {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error("useUI must be used inside the app shell");
  return ctx;
}

export function Shell({
  familyName,
  currency,
  accounts,
  categories,
  members,
  children,
}: {
  familyName: string;
  currency: string;
} & ShellData & { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [txnOpen, setTxnOpen] = useState(false);
  const [preset, setPreset] = useState<TxnFormDefaults | undefined>(undefined);

  const openTransaction = useCallback((p?: TxnFormDefaults) => {
    setPreset(p);
    setTxnOpen(true);
  }, []);

  const value = useMemo<UIContextValue>(
    () => ({ accounts, categories, members, openTransaction }),
    [accounts, categories, members, openTransaction]
  );

  const nav = (
    <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
      {NAV.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className={cn(
              "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
              active
                ? "bg-brand-500/15 text-brand-300"
                : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-100"
            )}
          >
            <Icon
              name={item.icon}
              className={cn("h-[18px] w-[18px]", active ? "text-brand-400" : "text-slate-500 group-hover:text-slate-300")}
            />
            {item.label}
            {active ? <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-400" /> : null}
          </Link>
        );
      })}
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-3 px-5 py-5">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-lg">
        <Icon name="vault" className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-white">{familyName || "Family Budget"}</p>
        <p className="truncate text-[11px] text-slate-500">Budget · Save · Grow</p>
      </div>
    </div>
  );

  const footer = (
    <div className="border-t border-white/[0.06] px-5 py-4">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-slate-500">Currency · {currency}</span>
        <ThemeToggle className="btn-icon text-slate-400 hover:bg-white/[0.06] hover:text-slate-100" />
      </div>
    </div>
  );

  return (
    <UIContext.Provider value={value}>
      <div className="flex min-h-screen">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col bg-[#0b1220] lg:flex">
          {brand}
          {nav}
          {footer}
        </aside>

        {/* Mobile drawer */}
        {mobileOpen ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
            <aside className="absolute left-0 top-0 flex h-full w-[270px] flex-col bg-[#0b1220] animate-slide-in">
              <div className="flex items-center justify-between pr-3">
                {brand}
                <button className="btn-icon text-slate-400" onClick={() => setMobileOpen(false)} aria-label="Close menu">
                  <Icon name="x" className="h-5 w-5" />
                </button>
              </div>
              {nav}
              {footer}
            </aside>
          </div>
        ) : null}

        {/* Main column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-slate-200 bg-white/85 px-4 py-3 backdrop-blur dark:border-white/[0.06] dark:bg-[#0a111e]/85 sm:px-6">
            <button
              className="btn-icon lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Icon name="menu" className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{familyName || "Family Budget"}</p>
              <p className="hidden text-[11px] text-slate-500 dark:text-slate-400 sm:block">
                {new Date().toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
              </p>
            </div>
            <button className="btn-primary" onClick={() => openTransaction()}>
              <Icon name="plus" className="h-4 w-4" />
              <span className="hidden sm:inline">Add transaction</span>
              <span className="sm:hidden">Add</span>
            </button>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>
        </div>
      </div>

      <TransactionModal
        open={txnOpen}
        onClose={() => {
          setTxnOpen(false);
          setPreset(undefined);
        }}
        accounts={accounts}
        categories={categories}
        members={members}
        preset={preset}
        currency={currency}
      />
    </UIContext.Provider>
  );
}
