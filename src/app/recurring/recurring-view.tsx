"use client";

import { useState, useTransition } from "react";
import { removeRecurring, runRecurringNow, saveRecurring, toggleRecurring } from "@/lib/actions";
import { FREQUENCY_LABELS } from "@/lib/constants";
import { cn, formatDate, formatMoney, todayKey } from "@/lib/format";
import type { Recurring, TxnType } from "@/lib/types";
import { Icon } from "@/components/icon";
import { Modal } from "@/components/modal";
import { Card, CardHeader, EmptyState, PageHeader, Stat } from "@/components/ui";
import { useUI } from "@/components/shell";

const TYPE_META: Record<string, { icon: string; color: string; label: string }> = {
  income: { icon: "arrow-down-left", color: "#22a672", label: "Income" },
  expense: { icon: "arrow-up-right", color: "#f43f5e", label: "Expense" },
  transfer: { icon: "arrow-left-right", color: "#0ea5e9", label: "Transfer" },
};

interface Form {
  id?: number;
  name: string;
  type: TxnType;
  amount: string;
  frequency: "weekly" | "monthly" | "yearly";
  nextDate: string;
  accountId: number | "";
  toAccountId: number | "";
  categoryId: number | "";
  memberId: number | "";
  active: boolean;
}

function daysUntil(dateStr: string): number {
  const d = new Date(`${dateStr}T00:00:00`);
  return Math.ceil((d.getTime() - Date.now()) / 86400000);
}

export function RecurringView({
  items,
  accounts,
  categories,
  members,
  currency,
}: {
  items: Recurring[];
  accounts: Array<{ id: number; name: string; color: string; icon: string }>;
  categories: Array<{ id: number; name: string; type: string; icon: string; color: string }>;
  members: Array<{ id: number; name: string; color: string }>;
  currency: string;
}) {
  const { openTransaction } = useUI();
  const [form, setForm] = useState<Form | null>(null);
  const [deleting, setDeleting] = useState<Recurring | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const active = items.filter((i) => i.active);
  // Normalize everything to a monthly amount for the "committed" figure.
  const monthly = active.reduce((s, i) => {
    const mult = i.frequency === "weekly" ? 4.33 : i.frequency === "yearly" ? 1 / 12 : 1;
    return s + i.amount * mult;
  }, 0);
  const monthlyOut = active
    .filter((i) => i.type !== "income")
    .reduce((s, i) => {
      const mult = i.frequency === "weekly" ? 4.33 : i.frequency === "yearly" ? 1 / 12 : 1;
      return s + i.amount * mult;
    }, 0);
  const monthlyIn = monthly - monthlyOut;
  const dueNow = active.filter((i) => daysUntil(i.nextDate) <= 0);

  function submit() {
    if (!form) return;
    if (!form.name.trim() || !Number(form.amount) || !form.accountId || !form.nextDate) return;
    startTransition(async () => {
      await saveRecurring({
        id: form.id,
        name: form.name.trim(),
        type: form.type,
        amount: Number(form.amount),
        frequency: form.frequency,
        nextDate: form.nextDate,
        accountId: Number(form.accountId),
        toAccountId: form.type === "transfer" && form.toAccountId ? Number(form.toAccountId) : null,
        categoryId: form.type !== "transfer" && form.categoryId ? Number(form.categoryId) : null,
        memberId: form.memberId ? Number(form.memberId) : null,
        active: form.active,
      });
      setForm(null);
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Recurring transactions" subtitle="Automate salaries, rent, subscriptions and regular savings">
        {dueNow.length > 0 ? (
          <button
            className="btn-primary"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const res = await runRecurringNow();
                if (res.ok) {
                  setFlash(res.posted > 0 ? `Posted ${res.posted} transaction${res.posted === 1 ? "" : "s"}.` : "Nothing is due right now.");
                }
                setTimeout(() => setFlash(null), 4000);
              })
            }
          >
            <Icon name="zap" className="h-4 w-4" /> Post {dueNow.length} due now
          </button>
        ) : null}
        <button
          className="btn-primary"
          onClick={() =>
            setForm({
              name: "",
              type: "expense",
              amount: "",
              frequency: "monthly",
              nextDate: todayKey(),
              accountId: accounts[0]?.id ?? "",
              toAccountId: "",
              categoryId: "",
              memberId: "",
              active: true,
            })
          }
        >
          <Icon name="repeat" className="h-4 w-4" /> New recurring
        </button>
      </PageHeader>

      {flash ? (
        <div className="rounded-2xl border border-brand-500/30 bg-brand-500/10 px-4 py-3 text-sm font-medium text-brand-700 dark:text-brand-300">
          {flash}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Active plans" value={String(active.length)} icon="repeat" tone="brand" />
        <Stat label="Committed / month" value={formatMoney(Math.round(monthly), currency)} icon="calendar" />
        <Stat label="Recurring out" value={formatMoney(Math.round(monthlyOut), currency)} icon="arrow-up-right" tone="expense" />
        <Stat label="Recurring in" value={formatMoney(Math.round(monthlyIn), currency)} icon="arrow-down-left" tone="income" />
      </div>

      {items.length === 0 ? (
        <Card>
          <EmptyState
            icon="repeat"
            title="No recurring plans yet"
            body="Set up things that happen every week, month or year — salary, rent, data bundles, savings transfers."
            action={
              <button
                className="btn-primary"
                onClick={() =>
                  setForm({
                    name: "",
                    type: "expense",
                    amount: "",
                    frequency: "monthly",
                    nextDate: todayKey(),
                    accountId: accounts[0]?.id ?? "",
                    toAccountId: "",
                    categoryId: "",
                    memberId: "",
                    active: true,
                  })
                }
              >
                <Icon name="plus" className="h-4 w-4" /> Create a plan
              </button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((r) => {
            const meta = TYPE_META[r.type];
            const dl = daysUntil(r.nextDate);
            const account = accounts.find((a) => a.id === r.accountId);
            const toAccount = accounts.find((a) => a.id === r.toAccountId);
            const category = categories.find((c) => c.id === r.categoryId);
            const member = members.find((m) => m.id === r.memberId);
            return (
              <Card key={r.id} className={cn(!r.active && "opacity-60")}>
                <div className="mb-3 flex items-start gap-3">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                    style={{ backgroundColor: `${meta.color}1f`, color: meta.color }}
                  >
                    <Icon name={meta.icon} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{r.name}</p>
                    <p className="truncate text-xs text-slate-400">
                      {formatMoney(r.amount, currency)} · {FREQUENCY_LABELS[r.frequency] ?? r.frequency}
                      {r.type !== "transfer" && category ? ` · ${category.name}` : ""}
                      {member ? ` · ${member.name}` : ""}
                    </p>
                  </div>
                  <div className="flex">
                    <button
                      className="btn-icon h-7 w-7"
                      title={r.active ? "Pause" : "Resume"}
                      onClick={() => startTransition(async () => { await toggleRecurring(r.id, !r.active); })}
                    >
                      <Icon name={r.active ? "clock" : "rocket"} className="h-3.5 w-3.5" />
                    </button>
                    <button
                      className="btn-icon h-7 w-7"
                      title="Edit"
                      onClick={() =>
                        setForm({
                          id: r.id,
                          name: r.name,
                          type: r.type,
                          amount: String(r.amount),
                          frequency: r.frequency,
                          nextDate: r.nextDate,
                          accountId: r.accountId,
                          toAccountId: r.toAccountId ?? "",
                          categoryId: r.categoryId ?? "",
                          memberId: r.memberId ?? "",
                          active: !!r.active,
                        })
                      }
                    >
                      <Icon name="pencil" className="h-3.5 w-3.5" />
                    </button>
                    <button className="btn-icon h-7 w-7 hover:!text-rose-500" title="Delete" onClick={() => setDeleting(r)}>
                      <Icon name="trash-2" className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {r.active ? (
                    dl <= 0 ? (
                      <span className="chip bg-amber-500/15 text-amber-600 dark:text-amber-400">
                        <Icon name="zap" className="h-3 w-3" /> Due now
                      </span>
                    ) : (
                      <span className="chip bg-slate-500/10 text-slate-500 dark:text-slate-400">
                        <Icon name="calendar" className="h-3 w-3" /> Next {formatDate(r.nextDate)} · in {dl} day{dl === 1 ? "" : "s"}
                      </span>
                    )
                  ) : (
                    <span className="chip bg-slate-500/10 text-slate-500 dark:text-slate-400">
                      <Icon name="clock" className="h-3 w-3" /> Paused
                    </span>
                  )}
                  <span className="chip bg-slate-500/10 text-slate-500 dark:text-slate-400">
                    {r.type === "transfer" && toAccount
                      ? `${account?.name ?? "?"} → ${toAccount.name}`
                      : account?.name ?? "—"}
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Card>
        <CardHeader title="How it works" subtitle="Recurring plans post automatically" />
        <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
          <li className="flex gap-2">
            <Icon name="circle-check" className="h-4 w-4 shrink-0 text-brand-500" />
            Due transactions are posted shortly after you open the app, or instantly with “Post due now”.
          </li>
          <li className="flex gap-2">
            <Icon name="circle-check" className="h-4 w-4 shrink-0 text-brand-500" />
            Each posting creates a real transaction linked to its plan, then schedules the next date.
          </li>
          <li className="flex gap-2">
            <Icon name="circle-check" className="h-4 w-4 shrink-0 text-brand-500" />
            Pause a plan to stop it temporarily — its history is kept.
          </li>
        </ul>
      </Card>

      {/* Form modal */}
      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit recurring plan" : "New recurring plan"}
        subtitle="Money that moves on a schedule"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setForm(null)}>Cancel</button>
            <button className="btn-primary" disabled={pending} onClick={submit}>
              {form?.id ? "Save changes" : "Create plan"}
            </button>
          </>
        }
      >
        {form ? (
          <div className="space-y-4">
            <div>
              <label className="label">Name</label>
              <input className="input" placeholder="e.g. House rent, MTN data, Salary" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(["expense", "income", "transfer"] as TxnType[]).map((t) => {
                const meta = TYPE_META[t];
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setForm({ ...form, type: t, categoryId: "", toAccountId: "" })}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-xl border px-2 py-2 text-xs font-semibold transition",
                      form.type === t
                        ? "border-transparent text-white"
                        : "border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/[0.04]"
                    )}
                    style={form.type === t ? { backgroundColor: meta.color } : undefined}
                  >
                    <Icon name={meta.icon} className="h-4 w-4" /> {meta.label}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Amount</label>
                <input className="input tabular" inputMode="decimal" placeholder="30000" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              </div>
              <div>
                <label className="label">Frequency</label>
                <select className="input" value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value as Form["frequency"] })}>
                  <option value="weekly">Every week</option>
                  <option value="monthly">Every month</option>
                  <option value="yearly">Every year</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">{form.type === "transfer" ? "From account" : "Account"}</label>
                <select className="input" value={form.accountId} onChange={(e) => setForm({ ...form, accountId: e.target.value ? Number(e.target.value) : "" })}>
                  <option value="">Select…</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>
              {form.type === "transfer" ? (
                <div>
                  <label className="label">To account</label>
                  <select className="input" value={form.toAccountId} onChange={(e) => setForm({ ...form, toAccountId: e.target.value ? Number(e.target.value) : "" })}>
                    <option value="">Select…</option>
                    {accounts.filter((a) => a.id !== form.accountId).map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="label">Category</label>
                  <select className="input" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value ? Number(e.target.value) : "" })}>
                    <option value="">Select…</option>
                    {categories.filter((c) => c.type === form.type).map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Next date</label>
                <input type="date" className="input" value={form.nextDate} onChange={(e) => setForm({ ...form, nextDate: e.target.value })} />
              </div>
              <div>
                <label className="label">Member (optional)</label>
                <select className="input" value={form.memberId} onChange={(e) => setForm({ ...form, memberId: e.target.value ? Number(e.target.value) : "" })}>
                  <option value="">Whole family</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Active — post automatically when due
            </label>
          </div>
        ) : null}
      </Modal>

      {/* Delete confirm */}
      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete recurring plan?"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setDeleting(null)}>Cancel</button>
            <button
              className="btn-danger"
              disabled={pending}
              onClick={() => {
                if (!deleting) return;
                startTransition(async () => {
                  await removeRecurring(deleting.id);
                  setDeleting(null);
                });
              }}
            >
              Delete plan
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Delete <strong>{deleting?.name}</strong>? Transactions already posted from this plan are kept.
        </p>
      </Modal>
    </div>
  );
}
