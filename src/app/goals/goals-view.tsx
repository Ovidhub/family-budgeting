"use client";

import { useState, useTransition } from "react";
import { addContribution, removeContribution, removeGoal, saveGoal } from "@/lib/actions";
import { COLOR_PALETTE, GOAL_ICONS } from "@/lib/constants";
import { cn, formatMoney, formatDate, monthLabelShort } from "@/lib/format";
import type { GoalWithSaved } from "@/lib/types";
import { Icon } from "@/components/icon";
import { Modal } from "@/components/modal";
import { Card, CardHeader, EmptyState, PageHeader, Progress, Stat } from "@/components/ui";
import { useUI } from "@/components/shell";

function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return Math.ceil((d.getTime() - Date.now()) / 86400000);
}

/** Amount needed per month (simple straight-line) to reach the goal by the deadline. */
function perMonth(g: GoalWithSaved): number | null {
  const dl = daysUntil(g.deadline);
  if (!dl || dl <= 0) return null;
  const left = Math.max(g.targetAmount - g.savedAmount, 0);
  if (left === 0) return 0;
  const months = Math.max(dl / 30.4, 0.5);
  return Math.ceil(left / months);
}

interface GoalForm {
  id?: number;
  name: string;
  targetAmount: string;
  deadline: string;
  color: string;
  icon: string;
  note: string;
}

const emptyForm = (): GoalForm => ({
  name: "",
  targetAmount: "",
  deadline: "",
  color: COLOR_PALETTE[2],
  icon: "target",
  note: "",
});

export function GoalsView({ goals, currency }: { goals: GoalWithSaved[]; currency: string }) {
  const { openTransaction } = useUI();
  const [form, setForm] = useState<GoalForm | null>(null);
  const [contribFor, setContribFor] = useState<GoalWithSaved | null>(null);
  const [contribAmount, setContribAmount] = useState("");
  const [contribDate, setContribDate] = useState(new Date().toISOString().slice(0, 10));
  const [contribNote, setContribNote] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<GoalWithSaved | null>(null);
  const [pending, startTransition] = useTransition();

  const active = goals.filter((g) => !g.completedAt);
  const completed = goals.filter((g) => g.completedAt);
  const totalSaved = goals.reduce((s, g) => s + g.savedAmount, 0);
  const totalTarget = active.reduce((s, g) => s + g.targetAmount, 0);

  function submitGoal() {
    if (!form || !form.name.trim() || !Number(form.targetAmount)) return;
    startTransition(async () => {
      await saveGoal({
        id: form.id,
        name: form.name.trim(),
        targetAmount: Number(form.targetAmount),
        deadline: form.deadline || null,
        color: form.color,
        icon: form.icon,
        note: form.note,
      });
      setForm(null);
    });
  }

  function submitContribution() {
    if (!contribFor || !Number(contribAmount)) return;
    startTransition(async () => {
      await addContribution({ goalId: contribFor.id, amount: Number(contribAmount), date: contribDate, note: contribNote });
      setContribFor(null);
      setContribAmount("");
      setContribNote("");
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Goals & Savings" subtitle="Save towards projects — school fees, a house, a car, an emergency fund">
        <button className="btn-primary" onClick={() => setForm(emptyForm())}>
          <Icon name="plus" className="h-4 w-4" /> New goal
        </button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total saved" value={formatMoney(totalSaved, currency)} icon="piggy-bank" tone="brand" />
        <Stat label="Still to save" value={formatMoney(Math.max(totalTarget - active.reduce((s, g) => s + g.savedAmount, 0), 0), currency)} icon="target" />
        <Stat label="Active goals" value={String(active.length)} icon="rocket" tone="income" />
        <Stat label="Completed" value={String(completed.length)} icon="trophy" tone="income" />
      </div>

      {active.length === 0 && completed.length === 0 ? (
        <Card>
          <EmptyState
            icon="target"
            title="No savings goals yet"
            body="Create a goal for the next project — then add contributions as you save."
            action={
              <button className="btn-primary" onClick={() => setForm(emptyForm())}>
                <Icon name="plus" className="h-4 w-4" /> Create your first goal
              </button>
            }
          />
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {active.map((g) => {
          const dl = daysUntil(g.deadline);
          const pm = perMonth(g);
          const late = dl !== null && dl <= 0 && g.savedAmount < g.targetAmount;
          return (
            <Card key={g.id} className="flex flex-col">
              <div className="mb-3 flex items-start gap-3">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                  style={{ backgroundColor: `${g.color}1f`, color: g.color }}
                >
                  <Icon name={g.icon} className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{g.name}</p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {formatMoney(g.savedAmount, currency)} of {formatMoney(g.targetAmount, currency)}
                    {g.contributionsCount ? ` · ${g.contributionsCount} contribution${g.contributionsCount > 1 ? "s" : ""}` : ""}
                  </p>
                </div>
                <div className="flex">
                  <button className="btn-icon h-7 w-7" title="Edit goal" onClick={() => setForm({
                    id: g.id,
                    name: g.name,
                    targetAmount: String(g.targetAmount),
                    deadline: g.deadline ?? "",
                    color: g.color,
                    icon: g.icon,
                    note: g.note,
                  })}>
                    <Icon name="pencil" className="h-3.5 w-3.5" />
                  </button>
                  <button className="btn-icon h-7 w-7 hover:!text-rose-500" title="Delete goal" onClick={() => setDeleting(g)}>
                    <Icon name="trash-2" className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mb-1 flex items-end justify-between">
                <p className="text-2xl font-bold tabular" style={{ color: g.color }}>
                  {Math.round(g.progress * 100)}%
                </p>
                {dl !== null ? (
                  <span
                    className={cn(
                      "chip",
                      late
                        ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                        : "bg-slate-500/10 text-slate-500 dark:text-slate-400"
                    )}
                  >
                    <Icon name="calendar" className="h-3 w-3" />
                    {late ? `${formatDate(g.deadline)}` : dl > 60 ? `${Math.round(dl / 30)} months left` : `${dl} days left`}
                  </span>
                ) : null}
              </div>
              <Progress value={g.progress} color={g.color} className="h-2.5" />

              {g.note ? <p className="mt-2 truncate text-xs text-slate-400">{g.note}</p> : null}
              {pm !== null && pm > 0 ? (
                <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  Save ≈ {formatMoney(pm, currency)}/month to finish by {formatDate(g.deadline)}
                </p>
              ) : null}

              <div className="mt-4 flex gap-2">
                <button className="btn-primary flex-1 !py-1.5 text-xs" onClick={() => setContribFor(g)}>
                  <Icon name="hand-coins" className="h-3.5 w-3.5" /> Add contribution
                </button>
                <button
                  className="btn-ghost !py-1.5 text-xs"
                  onClick={() =>
                    openTransaction({
                      type: "transfer",
                      note: g.name,
                    })
                  }
                  title="Move money between accounts for this goal"
                >
                  <Icon name="arrow-left-right" className="h-3.5 w-3.5" />
                </button>
                <button className="btn-ghost !py-1.5 text-xs" onClick={() => setExpanded(expanded === g.id ? null : g.id)}>
                  <Icon name={expanded === g.id ? "chevron-down" : "chevron-right"} className="h-3.5 w-3.5" />
                  History
                </button>
              </div>

              {expanded === g.id ? (
                <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 dark:border-white/[0.06]">
                  {g.contributions.length === 0 ? (
                    <p className="text-xs text-slate-400">No contributions yet.</p>
                  ) : (
                    [...g.contributions]
                      .sort((a, b) => (a.date < b.date ? 1 : -1))
                      .map((c) => (
                        <div key={c.id} className="flex items-center gap-2 text-xs">
                          <Icon name="circle-check" className="h-3.5 w-3.5 text-emerald-500" />
                          <span className="font-semibold tabular text-slate-700 dark:text-slate-200">{formatMoney(c.amount, currency)}</span>
                          <span className="text-slate-400">{formatDate(c.date)}</span>
                          {c.note ? <span className="truncate text-slate-400">· {c.note}</span> : null}
                          <button
                            className="ml-auto text-slate-300 transition hover:text-rose-500"
                            title="Remove contribution"
                            onClick={() => startTransition(async () => { await removeContribution(c.id, g.id); })}
                          >
                            <Icon name="x" className="h-3 w-3" />
                          </button>
                        </div>
                      ))
                  )}
                </div>
              ) : null}
            </Card>
          );
        })}
      </div>

      {completed.length > 0 ? (
        <Card>
          <CardHeader title="Completed goals" subtitle="Celebrations live here 🎉" />
          <div className="space-y-2">
            {completed.map((g) => (
              <div key={g.id} className="flex items-center gap-3 rounded-xl bg-emerald-500/5 px-3 py-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: `${g.color}1f`, color: g.color }}>
                  <Icon name="trophy" className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{g.name}</p>
                  <p className="text-[11px] text-slate-400">Reached {formatMoney(g.targetAmount, currency)}</p>
                </div>
                <span className="chip bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">Achieved</span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Goal form modal */}
      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit goal" : "New savings goal"}
        subtitle="What are you saving towards?"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setForm(null)}>Cancel</button>
            <button className="btn-primary" disabled={pending} onClick={submitGoal}>
              {form?.id ? "Save changes" : "Create goal"}
            </button>
          </>
        }
      >
        {form ? (
          <div className="space-y-4">
            <div>
              <label className="label">Goal name</label>
              <input
                className="input"
                placeholder="e.g. Emergency fund, House project"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                autoFocus
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Target amount</label>
                <input
                  className="input tabular"
                  inputMode="decimal"
                  placeholder="500000"
                  value={form.targetAmount}
                  onChange={(e) => setForm({ ...form, targetAmount: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Deadline (optional)</label>
                <input type="date" className="input" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="label">Icon</label>
              <div className="grid grid-cols-8 gap-1.5">
                {GOAL_ICONS.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setForm({ ...form, icon: ic })}
                    className={cn(
                      "flex h-9 items-center justify-center rounded-lg border transition",
                      form.icon === ic
                        ? "border-brand-500 bg-brand-500/10 text-brand-600 dark:text-brand-400"
                        : "border-slate-200 text-slate-400 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/[0.05]"
                    )}
                  >
                    <Icon name={ic} className="h-4 w-4" />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="label">Colour</label>
              <div className="flex flex-wrap gap-2">
                {COLOR_PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm({ ...form, color: c })}
                    className={cn(
                      "h-7 w-7 rounded-full transition",
                      form.color === c ? "ring-2 ring-offset-2 ring-slate-400 dark:ring-offset-[#0f1728]" : ""
                    )}
                    style={{ backgroundColor: c }}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>
            <div>
              <label className="label">Note (optional)</label>
              <input className="input" placeholder="Why this goal matters" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Contribution modal */}
      <Modal
        open={!!contribFor}
        onClose={() => setContribFor(null)}
        title={`Add contribution — ${contribFor?.name ?? ""}`}
        subtitle={contribFor ? `${formatMoney(contribFor.savedAmount, currency)} saved of ${formatMoney(contribFor.targetAmount, currency)}` : undefined}
        footer={
          <>
            <button className="btn-ghost" onClick={() => setContribFor(null)}>Cancel</button>
            <button className="btn-primary" disabled={pending} onClick={submitContribution}>
              Save contribution
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="label">Amount</label>
            <input className="input tabular text-lg font-bold" inputMode="decimal" placeholder="25000" value={contribAmount} onChange={(e) => setContribAmount(e.target.value)} autoFocus />
          </div>
          <div>
            <label className="label">Date</label>
            <input type="date" className="input" value={contribDate} onChange={(e) => setContribDate(e.target.value)} />
          </div>
          <div>
            <label className="label">Note (optional)</label>
            <input className="input" value={contribNote} onChange={(e) => setContribNote(e.target.value)} />
          </div>
          {contribFor && contribFor.targetAmount > contribFor.savedAmount ? (
            <div className="rounded-xl bg-slate-100 p-3 text-xs dark:bg-white/[0.05]">
              <p className="font-semibold text-slate-600 dark:text-slate-300">Quick fill</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {perMonth(contribFor) ? (
                  <button className="chip bg-brand-500/10 text-brand-600 dark:text-brand-400" onClick={() => setContribAmount(String(perMonth(contribFor)))}>
                    Monthly plan · {formatMoney(perMonth(contribFor)!, currency)}
                  </button>
                ) : null}
                {[0.25, 0.5, 1].map((p) => (
                  <button
                    key={p}
                    className="chip bg-white text-slate-600 dark:bg-white/[0.08] dark:text-slate-300"
                    onClick={() => setContribAmount(String(Math.round((contribFor.targetAmount - contribFor.savedAmount) * p)))}
                  >
                    {p === 1 ? "Finish it" : `${p * 100}% of what's left`}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </Modal>

      {/* Delete goal */}
      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete goal?"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setDeleting(null)}>Cancel</button>
            <button
              className="btn-danger"
              disabled={pending}
              onClick={() => {
                if (!deleting) return;
                startTransition(async () => {
                  await removeGoal(deleting.id);
                  setDeleting(null);
                });
              }}
            >
              Delete goal
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Delete <strong>{deleting?.name}</strong> and its {deleting?.contributionsCount ?? 0} contribution
          {(deleting?.contributionsCount ?? 0) === 1 ? "" : "s"}? This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
