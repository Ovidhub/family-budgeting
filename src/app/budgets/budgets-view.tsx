"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { copyBudgets, removeBudget, saveBudget } from "@/lib/actions";
import { formatMoney, monthLabel } from "@/lib/format";
import type { BudgetWithCategory, MonthSummary } from "@/lib/types";
import { Icon } from "@/components/icon";
import { Modal } from "@/components/modal";
import { Card, CardHeader, EmptyState, PageHeader, Progress, Stat } from "@/components/ui";
import { useUI } from "@/components/shell";

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function BudgetsView({
  month,
  budgets,
  categories,
  summary,
  currency,
  prevMonthBudgets,
  income,
  accountCount,
}: {
  month: string;
  budgets: BudgetWithCategory[];
  categories: Array<{ id: number; name: string; icon: string; color: string }>;
  summary: MonthSummary;
  currency: string;
  prevMonthBudgets: Array<{ categoryId: number; amount: number; categoryName: string }>;
  income: number;
  accountCount: number;
}) {
  const router = useRouter();
  const { openTransaction } = useUI();
  const [adding, setAdding] = useState(false);
  const [editCat, setEditCat] = useState<BudgetWithCategory | null>(null);
  const [pending, startTransition] = useTransition();

  const totalPlanned = budgets.reduce((s, b) => s + b.amount, 0);
  const totalSpent = budgets.reduce((s, b) => s + b.spent, 0);
  const unbudgeted = categories.filter((c) => !budgets.some((b) => b.categoryId === c.id));
  const overCount = budgets.filter((b) => b.spent > b.amount && b.amount > 0).length;
  const remaining = totalPlanned - totalSpent;

  const [newCat, setNewCat] = useState<number | "">("");
  const [newAmount, setNewAmount] = useState("");

  function navMonth(delta: number) {
    router.push(`/budgets?month=${shiftMonth(month, delta)}`);
  }

  function submitNew() {
    if (!newCat || !Number(newAmount)) return;
    startTransition(async () => {
      await saveBudget({ categoryId: newCat, amount: Number(newAmount), month });
      setAdding(false);
      setNewCat("");
      setNewAmount("");
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Budgets" subtitle={`Plan and track spending for ${monthLabel(month)}`}>
        <div className="flex items-center gap-1">
          <button className="btn-icon !h-9 !w-9 border border-slate-200 dark:border-white/10" onClick={() => navMonth(-1)} aria-label="Previous month">
            <Icon name="chevron-left" className="h-4 w-4" />
          </button>
          <span className="min-w-32 rounded-xl bg-slate-100 px-3 py-1.5 text-center text-sm font-semibold text-slate-700 dark:bg-white/[0.06] dark:text-slate-200">
            {monthLabel(month)}
          </span>
          <button className="btn-icon !h-9 !w-9 border border-slate-200 dark:border-white/10" onClick={() => navMonth(1)} aria-label="Next month">
            <Icon name="chevron-right" className="h-4 w-4" />
          </button>
        </div>
        <button className="btn-ghost" onClick={() => setAdding(true)}>
          <Icon name="plus" className="h-4 w-4" /> Add budget
        </button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total planned" value={formatMoney(totalPlanned, currency)} icon="chart-pie" tone="brand" />
        <Stat label="Spent so far" value={formatMoney(totalSpent, currency)} hint={totalPlanned ? `${Math.round((totalSpent / totalPlanned) * 100)}% of plan` : undefined} icon="arrow-up-right" tone="expense" />
        <Stat
          label={remaining >= 0 ? "Still available" : "Over plan"}
          value={formatMoney(Math.abs(remaining), currency)}
          icon={remaining >= 0 ? "wallet" : "triangle-alert"}
          tone={remaining >= 0 ? "income" : "expense"}
        />
        <Stat
          label="Income this month"
          value={formatMoney(income, currency)}
          hint={income > 0 && totalPlanned > income ? "Plans exceed income!" : income > 0 ? `${Math.round((totalPlanned / income) * 100)}% of income planned` : "No income yet"}
          icon="trending-up"
          tone="income"
        />
      </div>

      {overCount > 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-300/60 bg-amber-500/10 px-4 py-3 text-sm font-medium text-amber-700 dark:border-amber-500/30 dark:text-amber-400">
          <Icon name="triangle-alert" className="h-5 w-5 shrink-0" />
          {overCount} budget{overCount > 1 ? "s are" : " is"} over the limit this month. Adjust spending or review the plan.
        </div>
      ) : null}

      {budgets.length === 0 ? (
        <Card>
          <EmptyState
            icon="chart-pie"
            title={`No budgets for ${monthLabel(month)}`}
            body="Create your first budget, or copy last month's plan."
            action={
              <div className="flex gap-2">
                <button className="btn-primary" onClick={() => setAdding(true)}>
                  <Icon name="plus" className="h-4 w-4" /> Add budget
                </button>
                {prevMonthBudgets.length ? (
                  <button
                    className="btn-ghost"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        await copyBudgets(shiftMonth(month, -1), month);
                      })
                    }
                  >
                    <Icon name="rotate-ccw" className="h-4 w-4" /> Copy {monthLabel(shiftMonth(month, -1))}
                  </button>
                ) : null}
              </div>
            }
          />
        </Card>
      ) : (
        <Card>
          <CardHeader
            title="Category budgets"
            subtitle="Progress against this month's plan"
            action={
              prevMonthBudgets.length ? (
                <button
                  className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      await copyBudgets(shiftMonth(month, -1), month);
                    })
                  }
                >
                  Copy previous month
                </button>
              ) : null
            }
          />
          <div className="space-y-4">
            {budgets.map((b) => {
              const pct = b.amount > 0 ? b.spent / b.amount : 0;
              const color = pct > 1 ? "#ef4444" : pct >= 0.85 ? "#f59e0b" : b.categoryColor;
              return (
                <div key={b.id}>
                  <div className="mb-1.5 flex items-center gap-2.5">
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: `${b.categoryColor}1f`, color: b.categoryColor }}
                    >
                      <Icon name={b.categoryIcon} className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{b.categoryName}</p>
                      <p className="text-[11px] tabular text-slate-400">
                        {formatMoney(b.spent, currency)} of {formatMoney(b.amount, currency)}
                        {pct > 1 ? ` · over by ${formatMoney(b.spent - b.amount, currency)}` : ` · ${formatMoney(b.amount - b.spent, currency)} left`}
                      </p>
                    </div>
                    <span className="text-xs font-bold tabular" style={{ color }}>
                      {Math.round(pct * 100)}%
                    </span>
                    <div className="flex">
                      <button className="btn-icon h-7 w-7" title="Edit amount" onClick={() => setEditCat(b)}>
                        <Icon name="pencil" className="h-3.5 w-3.5" />
                      </button>
                      <button
                        className="btn-icon h-7 w-7 hover:!text-rose-500"
                        title="Remove budget"
                        onClick={() => startTransition(async () => { await removeBudget(b.categoryId, month); })}
                      >
                        <Icon name="trash-2" className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <Progress value={pct} color={color} className="h-2.5" />
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {unbudgeted.length > 0 ? (
        <Card>
          <CardHeader title="Suggested categories" subtitle="You spent in these categories but have no budget yet this month" />
          <div className="flex flex-wrap gap-2">
            {unbudgeted.slice(0, 10).map((c) => (
              <button
                key={c.id}
                className="chip border border-slate-200 text-slate-600 transition hover:border-brand-500 hover:text-brand-600 dark:border-white/10 dark:text-slate-300"
                onClick={() => {
                  setNewCat(c.id);
                  setAdding(true);
                }}
              >
                <Icon name={c.icon} className="h-3.5 w-3.5" style={{ color: c.color }} />
                {c.name}
                <Icon name="plus" className="h-3 w-3" />
              </button>
            ))}
          </div>
        </Card>
      ) : null}

      {accountCount === 0 ? (
        <p className="text-center text-xs text-slate-400">
          Tip: budgets work best with accounts — <Link href="/accounts" className="text-brand-600 underline dark:text-brand-400">add an account</Link> first.
        </p>
      ) : null}

      {/* Add / edit budget modal */}
      <Modal
        open={adding || !!editCat}
        onClose={() => {
          setAdding(false);
          setEditCat(null);
        }}
        title={editCat ? `Edit ${editCat.categoryName} budget` : "Add a budget"}
        subtitle={`Monthly limit for ${monthLabel(month)}`}
        footer={
          <>
            <button className="btn-ghost" onClick={() => { setAdding(false); setEditCat(null); }}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={pending}
              onClick={() => {
                if (editCat) {
                  const amt = Number(editCat.amount);
                  startTransition(async () => {
                    await saveBudget({ categoryId: editCat.categoryId, amount: amt, month });
                    setEditCat(null);
                  });
                } else {
                  submitNew();
                }
              }}
            >
              Save budget
            </button>
          </>
        }
      >
        {editCat ? (
          <div>
            <label className="label">Monthly limit</label>
            <input
              className="input tabular text-lg font-bold"
              inputMode="decimal"
              value={editCat.amount}
              onChange={(e) => setEditCat({ ...editCat, amount: Number(e.target.value) || 0 })}
              autoFocus
            />
            <p className="mt-2 text-xs text-slate-400">Spent so far: {formatMoney(editCat.spent, currency)}</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="label">Category</label>
              <select className="input" value={newCat} onChange={(e) => setNewCat(e.target.value ? Number(e.target.value) : "")} autoFocus>
                <option value="">Select a category…</option>
                {unbudgeted.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {unbudgeted.length === 0 ? (
                <p className="mt-2 text-xs text-amber-500">Every expense category already has a budget this month. 🎉</p>
              ) : null}
            </div>
            <div>
              <label className="label">Monthly limit</label>
              <input className="input tabular text-lg font-bold" inputMode="decimal" placeholder="50000" value={newAmount} onChange={(e) => setNewAmount(e.target.value)} />
            </div>
            <button className="btn-ghost w-full" onClick={() => openTransaction({ type: "expense", categoryId: newCat ? Number(newCat) : undefined })}>
              <Icon name="plus" className="h-4 w-4" /> Record an expense against it
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}
