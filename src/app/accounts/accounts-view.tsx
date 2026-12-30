"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { removeAccount, saveAccount } from "@/lib/actions";
import { ACCOUNT_TYPES, ACCOUNT_TYPE_MAP, COLOR_PALETTE } from "@/lib/constants";
import { cn, formatMoney } from "@/lib/format";
import type { AccountWithBalance } from "@/lib/types";
import { Icon } from "@/components/icon";
import { Modal } from "@/components/modal";
import { EmptyState, PageHeader, Stat } from "@/components/ui";
import { useUI } from "@/components/shell";

interface Form {
  id?: number;
  name: string;
  type: string;
  institution: string;
  accountNumber: string;
  openingBalance: string;
  color: string;
  icon: string;
}

const emptyForm = (): Form => ({
  name: "",
  type: "bank",
  institution: "",
  accountNumber: "",
  openingBalance: "0",
  color: COLOR_PALETTE[1],
  icon: "landmark",
});

export function AccountsView({ accounts, currency }: { accounts: AccountWithBalance[]; currency: string }) {
  const router = useRouter();
  const { openTransaction } = useUI();
  const [form, setForm] = useState<Form | null>(null);
  const [deleting, setDeleting] = useState<AccountWithBalance | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const total = accounts.reduce((s, a) => s + a.balance, 0);
  const bankTotal = accounts.filter((a) => a.type === "bank" || a.type === "savings").reduce((s, a) => s + a.balance, 0);
  const cashTotal = accounts.filter((a) => a.type === "cash" || a.type === "mobile_money").reduce((s, a) => s + a.balance, 0);

  function submit() {
    if (!form) return;
    setError(null);
    if (!form.name.trim()) return setError("Account name is required.");
    startTransition(async () => {
      const res = await saveAccount({
        id: form.id,
        name: form.name.trim(),
        type: form.type,
        institution: form.institution,
        accountNumber: form.accountNumber,
        openingBalance: Number(form.openingBalance) || 0,
        color: form.color,
        icon: form.icon,
      });
      if (res.ok) setForm(null);
      else setError(res.error);
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Accounts" subtitle="Bank accounts, mobile money, cash and savings pots">
        <button className="btn-primary" onClick={() => setForm(emptyForm())}>
          <Icon name="plus" className="h-4 w-4" /> Add account
        </button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Total balance" value={formatMoney(total, currency)} icon="wallet" tone="brand" />
        <Stat label="Bank & savings" value={formatMoney(bankTotal, currency)} icon="landmark" tone="income" />
        <Stat label="Cash & mobile money" value={formatMoney(cashTotal, currency)} icon="smartphone" />
      </div>

      {accounts.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="wallet"
            title="No accounts yet"
            body="Add the accounts where your family keeps money — bank, mobile money, cash box, savings pot."
            action={
              <button className="btn-primary" onClick={() => setForm(emptyForm())}>
                <Icon name="plus" className="h-4 w-4" /> Add your first account
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {accounts.map((a) => {
            const typeDef = ACCOUNT_TYPE_MAP[a.type];
            return (
              <div key={a.id} className="card p-5">
                <div className="mb-3 flex items-start gap-3">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                    style={{ backgroundColor: `${a.color}1f`, color: a.color }}
                  >
                    <Icon name={a.icon || typeDef?.icon || "wallet"} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{a.name}</p>
                    <p className="truncate text-xs text-slate-400">
                      {typeDef?.label ?? a.type}
                      {a.institution ? ` · ${a.institution}` : ""}
                      {a.accountNumber ? ` · ${a.accountNumber}` : ""}
                    </p>
                  </div>
                  <div className="flex">
                    <button
                      className="btn-icon h-7 w-7"
                      title="Edit account"
                      onClick={() =>
                        setForm({
                          id: a.id,
                          name: a.name,
                          type: a.type,
                          institution: a.institution ?? "",
                          accountNumber: a.accountNumber ?? "",
                          openingBalance: String(a.openingBalance),
                          color: a.color,
                          icon: a.icon,
                        })
                      }
                    >
                      <Icon name="pencil" className="h-3.5 w-3.5" />
                    </button>
                    <button className="btn-icon h-7 w-7 hover:!text-rose-500" title="Delete account" onClick={() => setDeleting(a)}>
                      <Icon name="trash-2" className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className={cn("text-2xl font-bold tabular", a.balance < 0 ? "text-rose-500" : "text-slate-900 dark:text-white")}>
                  {formatMoney(a.balance, currency)}
                </p>
                <p className="mb-3 text-[11px] text-slate-400">
                  Opening {formatMoney(a.openingBalance, currency)} · In {formatMoney(a.income, currency)} · Out{" "}
                  {formatMoney(a.expense, currency)}
                </p>
                <div className="flex gap-2">
                  <button
                    className="btn-ghost flex-1 !py-1.5 text-xs"
                    onClick={() => openTransaction({ type: "income", accountId: a.id })}
                  >
                    <Icon name="arrow-down-left" className="h-3.5 w-3.5 text-emerald-500" /> Income
                  </button>
                  <button
                    className="btn-ghost flex-1 !py-1.5 text-xs"
                    onClick={() => openTransaction({ type: "expense", accountId: a.id })}
                  >
                    <Icon name="arrow-up-right" className="h-3.5 w-3.5 text-rose-500" /> Expense
                  </button>
                  <button
                    className="btn-ghost flex-1 !py-1.5 text-xs"
                    onClick={() => openTransaction({ type: "transfer", accountId: a.id })}
                  >
                    <Icon name="arrow-left-right" className="h-3.5 w-3.5 text-sky-500" /> Move
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Account form */}
      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit account" : "Add account"}
        subtitle="Where the family keeps money"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setForm(null)}>Cancel</button>
            <button className="btn-primary" disabled={pending} onClick={submit}>
              {form?.id ? "Save changes" : "Add account"}
            </button>
          </>
        }
      >
        {form ? (
          <div className="space-y-4">
            <div>
              <label className="label">Account name</label>
              <input className="input" placeholder="e.g. GTBank Current, Opay Wallet" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Type</label>
                <select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value, icon: ACCOUNT_TYPE_MAP[e.target.value]?.icon ?? form.icon })}>
                  {ACCOUNT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Opening balance</label>
                <input className="input tabular" inputMode="decimal" value={form.openingBalance} onChange={(e) => setForm({ ...form, openingBalance: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Institution (optional)</label>
                <input className="input" placeholder="e.g. GTBank" value={form.institution} onChange={(e) => setForm({ ...form, institution: e.target.value })} />
              </div>
              <div>
                <label className="label">Account no. (optional)</label>
                <input className="input" placeholder="0123456789" value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} />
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
                    className={cn("h-7 w-7 rounded-full", form.color === c ? "ring-2 ring-slate-400 ring-offset-2 dark:ring-offset-[#0f1728]" : "")}
                    style={{ backgroundColor: c }}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>
            {error ? (
              <div className="flex items-center gap-2 rounded-xl bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-600 dark:text-rose-400">
                <Icon name="circle-alert" className="h-4 w-4 shrink-0" /> {error}
              </div>
            ) : null}
            <p className="text-xs text-slate-400">
              The opening balance is counted as money the account already had before you started tracking.
            </p>
          </div>
        ) : null}
      </Modal>

      {/* Delete confirm */}
      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete account?"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setDeleting(null)}>Cancel</button>
            <button
              className="btn-danger"
              disabled={pending}
              onClick={() => {
                if (!deleting) return;
                startTransition(async () => {
                  const res = await removeAccount(deleting.id);
                  if (res.ok) setDeleting(null);
                  else setDeleteError(res.error);
                });
              }}
            >
              Delete
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Delete <strong>{deleting?.name}</strong> and remove it from the dashboard? Accounts with transaction history cannot
          be deleted — move or delete their transactions first.
        </p>
        {deleteError ? (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-600 dark:text-rose-400">
            <Icon name="circle-alert" className="h-4 w-4 shrink-0" /> {deleteError}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
