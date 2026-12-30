"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { removeCategory, removeMember, resetData, saveCategory, saveMember, saveSettings, seedDemo } from "@/lib/actions";
import { COLOR_PALETTE, MEMBER_COLORS } from "@/lib/constants";
import { cn } from "@/lib/format";
import type { Category, Member } from "@/lib/types";
import { Icon } from "@/components/icon";
import { Modal } from "@/components/modal";
import { Card, CardHeader, PageHeader } from "@/components/ui";

const CURRENCIES = [
  { code: "NGN", label: "Nigerian Naira (₦)" },
  { code: "USD", label: "US Dollar ($)" },
  { code: "GBP", label: "British Pound (£)" },
  { code: "EUR", label: "Euro (€)" },
  { code: "ZAR", label: "South African Rand (R)" },
  { code: "KES", label: "Kenyan Shilling (KSh)" },
  { code: "GHS", label: "Ghanaian Cedi (₵)" },
];

export function SettingsView({
  settings,
  members,
  categories,
}: {
  settings: Record<string, string>;
  members: Member[];
  categories: Category[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [savedFlash, setSavedFlash] = useState(false);

  const [familyName, setFamilyName] = useState(settings.familyName ?? "");
  const [currency, setCurrency] = useState(settings.currency ?? "NGN");
  const [incomeTarget, setIncomeTarget] = useState(settings.monthlyIncomeTarget ?? "");
  const [savingsTarget, setSavingsTarget] = useState(settings.savingsTarget ?? "");

  const [memberForm, setMemberForm] = useState<{ id?: number; name: string; role: string; color: string } | null>(null);
  const [categoryForm, setCategoryForm] = useState<{ id?: number; name: string; type: "income" | "expense"; color: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetText, setResetText] = useState("");

  function flash() {
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 2000);
  }

  function savePrefs() {
    startTransition(async () => {
      await saveSettings({
        familyName: familyName.trim() || "Family Budget",
        currency,
        monthlyIncomeTarget: incomeTarget === "" ? undefined : Number(incomeTarget),
        savingsTarget: savingsTarget === "" ? undefined : Number(savingsTarget),
      });
      flash();
    });
  }

  function exportJson() {
    const payload = { settings, members, categories, exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `family-budget-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const expenseCats = categories.filter((c) => c.type === "expense");
  const incomeCats = categories.filter((c) => c.type === "income");

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" subtitle="Family, preferences, categories and your data">
        {savedFlash ? (
          <span className="chip bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Icon name="circle-check" className="h-3.5 w-3.5" /> Saved
          </span>
        ) : null}
      </PageHeader>

      {/* Preferences */}
      <Card>
        <CardHeader title="Family & preferences" subtitle="Name, currency and monthly targets" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Family name</label>
            <input className="input" value={familyName} placeholder="The Okonkwo Family" onChange={(e) => setFamilyName(e.target.value)} />
          </div>
          <div>
            <label className="label">Currency</label>
            <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Monthly income target (optional)</label>
            <input className="input tabular" inputMode="decimal" placeholder="800000" value={incomeTarget} onChange={(e) => setIncomeTarget(e.target.value)} />
          </div>
          <div>
            <label className="label">Monthly savings target % (optional)</label>
            <input className="input tabular" inputMode="decimal" placeholder="20" value={savingsTarget} onChange={(e) => setSavingsTarget(e.target.value)} />
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button className="btn-primary" disabled={pending} onClick={savePrefs}>
            Save preferences
          </button>
        </div>
      </Card>

      {/* Members */}
      <Card>
        <CardHeader
          title="Family members"
          subtitle="Tag transactions with who earned or spent them"
          action={
            <button
              className="btn-ghost !py-1.5 text-xs"
              onClick={() => setMemberForm({ name: "", role: "", color: MEMBER_COLORS[members.length % MEMBER_COLORS.length] })}
            >
              <Icon name="plus" className="h-3.5 w-3.5" /> Add member
            </button>
          }
        />
        <div className="space-y-2">
          {members.map((m) => (
            <div key={m.id} className="flex items-center gap-3 rounded-xl border border-slate-100 px-3 py-2 dark:border-white/[0.06]">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white"
                style={{ backgroundColor: m.color }}
              >
                {m.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{m.name}</p>
                <p className="truncate text-xs text-slate-400">{m.role}</p>
              </div>
              <button
                className="btn-icon h-7 w-7"
                onClick={() => setMemberForm({ id: m.id, name: m.name, role: m.role ?? "", color: m.color })}
              >
                <Icon name="pencil" className="h-3.5 w-3.5" />
              </button>
              <button className="btn-icon h-7 w-7 hover:!text-rose-500" onClick={() => startTransition(async () => { await removeMember(m.id); })}>
                <Icon name="trash-2" className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {members.length === 0 ? <p className="text-sm text-slate-400">No members yet — add mum, dad and the kids.</p> : null}
        </div>
      </Card>

      {/* Categories */}
      <Card>
        <CardHeader
          title="Categories"
          subtitle="Organise income and expenses your way"
          action={
            <button
              className="btn-ghost !py-1.5 text-xs"
              onClick={() => setCategoryForm({ name: "", type: "expense", color: COLOR_PALETTE[0] })}
            >
              <Icon name="plus" className="h-3.5 w-3.5" /> Add category
            </button>
          }
        />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-rose-500">Expense categories</p>
            <div className="flex flex-wrap gap-1.5">
              {expenseCats.map((c) => (
                <CategoryChip key={c.id} c={c} onEdit={() => setCategoryForm({ id: c.id, name: c.name, type: "expense", color: c.color })} />
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-emerald-500">Income categories</p>
            <div className="flex flex-wrap gap-1.5">
              {incomeCats.map((c) => (
                <CategoryChip key={c.id} c={c} onEdit={() => setCategoryForm({ id: c.id, name: c.name, type: "income", color: c.color })} />
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* Data */}
      <Card>
        <CardHeader title="Your data" subtitle="Demo data, export and reset" />
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-ghost"
            disabled={pending || members.length > 0}
            title={members.length ? "Clear your data first to load the demo" : "Load a realistic demo family"}
            onClick={() => startTransition(async () => { await seedDemo(); })}
          >
            <Icon name="sparkles" className="h-4 w-4" /> Load demo data
          </button>
          <button className="btn-ghost" onClick={exportJson}>
            <Icon name="download" className="h-4 w-4" /> Export JSON
          </button>
          <button className="btn-danger" disabled={pending} onClick={() => setConfirmReset(true)}>
            <Icon name="rotate-ccw" className="h-4 w-4" /> Reset all data
          </button>
        </div>
        <p className="mt-3 text-xs text-slate-400">
          Everything is stored locally in a SQLite database on this device — nothing leaves your machine.
        </p>
      </Card>

      {/* Member modal */}
      <Modal
        open={!!memberForm}
        onClose={() => setMemberForm(null)}
        title={memberForm?.id ? "Edit member" : "Add family member"}
        footer={
          <>
            <button className="btn-ghost" onClick={() => setMemberForm(null)}>Cancel</button>
            <button
              className="btn-primary"
              disabled={pending}
              onClick={() => {
                if (!memberForm?.name.trim()) return;
                startTransition(async () => {
                  await saveMember({
                    id: memberForm.id,
                    name: memberForm.name.trim(),
                    role: memberForm.role.trim() || "Family member",
                    color: memberForm.color,
                  });
                  setMemberForm(null);
                });
              }}
            >
              Save member
            </button>
          </>
        }
      >
        {memberForm ? (
          <div className="space-y-4">
            <div>
              <label className="label">Name</label>
              <input className="input" value={memberForm.name} onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })} autoFocus />
            </div>
            <div>
              <label className="label">Role</label>
              <input className="input" placeholder="Father · Main earner" value={memberForm.role} onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value })} />
            </div>
            <div>
              <label className="label">Colour</label>
              <div className="flex flex-wrap gap-2">
                {MEMBER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setMemberForm({ ...memberForm, color: c })}
                    className={cn("h-7 w-7 rounded-full", memberForm.color === c ? "ring-2 ring-slate-400 ring-offset-2 dark:ring-offset-[#0f1728]" : "")}
                    style={{ backgroundColor: c }}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Category modal */}
      <Modal
        open={!!categoryForm}
        onClose={() => setCategoryForm(null)}
        title={categoryForm?.id ? "Edit category" : "Add category"}
        footer={
          <>
            <button className="btn-ghost" onClick={() => setCategoryForm(null)}>Cancel</button>
            {categoryForm?.id ? (
              <button
                className="btn-danger"
                disabled={pending}
                onClick={() => {
                  startTransition(async () => {
                    await removeCategory(categoryForm.id!);
                    setCategoryForm(null);
                  });
                }}
              >
                Delete
              </button>
            ) : null}
            <button
              className="btn-primary"
              disabled={pending}
              onClick={() => {
                if (!categoryForm?.name.trim()) return;
                startTransition(async () => {
                  await saveCategory({
                    id: categoryForm.id,
                    name: categoryForm.name.trim(),
                    type: categoryForm.type,
                    color: categoryForm.color,
                  });
                  setCategoryForm(null);
                });
              }}
            >
              Save category
            </button>
          </>
        }
      >
        {categoryForm ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Name</label>
                <input className="input" value={categoryForm.name} onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })} autoFocus />
              </div>
              <div>
                <label className="label">Type</label>
                <select className="input" value={categoryForm.type} onChange={(e) => setCategoryForm({ ...categoryForm, type: e.target.value as "income" | "expense" })}>
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
              </div>
            </div>
            <div>
              <label className="label">Colour</label>
              <div className="flex flex-wrap gap-2">
                {COLOR_PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategoryForm({ ...categoryForm, color: c })}
                    className={cn("h-7 w-7 rounded-full", categoryForm.color === c ? "ring-2 ring-slate-400 ring-offset-2 dark:ring-offset-[#0f1728]" : "")}
                    style={{ backgroundColor: c }}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>
            <p className="text-xs text-slate-400">
              Deleting a category keeps its old transactions — they just become uncategorised.
            </p>
          </div>
        ) : null}
      </Modal>

      {/* Reset confirm */}
      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset all data?"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setConfirmReset(false)}>Cancel</button>
            <button
              className="btn-danger"
              disabled={pending || resetText !== "RESET"}
              onClick={() =>
                startTransition(async () => {
                  await resetData();
                  setConfirmReset(false);
                  setResetText("");
                })
              }
            >
              Erase everything
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          This permanently deletes all accounts, transactions, budgets, goals and members. Type{" "}
          <strong className="text-rose-500">RESET</strong> to confirm.
        </p>
        <input className="input mt-3" value={resetText} onChange={(e) => setResetText(e.target.value.toUpperCase())} placeholder="RESET" />
      </Modal>
    </div>
  );
}

function CategoryChip({ c, onEdit }: { c: Category; onEdit: () => void }) {
  return (
    <button
      onClick={onEdit}
      className="chip border border-slate-200 text-slate-600 transition hover:border-brand-400 hover:text-brand-600 dark:border-white/10 dark:text-slate-300 dark:hover:border-brand-500"
      title="Edit category"
    >
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} />
      {c.name}
    </button>
  );
}
