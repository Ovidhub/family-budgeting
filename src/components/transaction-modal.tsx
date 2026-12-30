"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { saveTransaction } from "@/lib/actions";
import { formatMoney, parseMoney, todayKey } from "@/lib/format";
import type { Category, Member, TxnType } from "@/lib/types";
import { cn } from "@/lib/format";
import { Icon } from "./icon";
import { Modal } from "./modal";

export interface TxnFormDefaults {
  type?: TxnType;
  accountId?: number;
  toAccountId?: number | null;
  categoryId?: number | null;
  memberId?: number | null;
  date?: string;
  note?: string;
}

export interface TxnEditing {
  id: number;
  type: TxnType;
  amount: number;
  note: string;
  date: string;
  accountId: number;
  toAccountId: number | null;
  categoryId: number | null;
  memberId: number | null;
}

const TYPES: Array<{ value: TxnType; label: string; icon: string; color: string }> = [
  { value: "expense", label: "Expense", icon: "arrow-up-right", color: "#f43f5e" },
  { value: "income", label: "Income", icon: "arrow-down-left", color: "#22a672" },
  { value: "transfer", label: "Transfer", icon: "arrow-left-right", color: "#0ea5e9" },
];

const QUICK_AMOUNTS = [500, 1000, 2000, 5000, 10000, 20000];

export function TransactionModal({
  open,
  onClose,
  accounts,
  categories,
  members,
  preset,
  editing,
  currency,
}: {
  open: boolean;
  onClose: () => void;
  accounts: Array<Pick<AccountLite, "id" | "name" | "color" | "icon"> & { type?: string }>;
  categories: Array<{ id: number; name: string; type: string; icon: string; color: string }>;
  members: Pick<Member, "id" | "name" | "color">[];
  preset?: TxnFormDefaults;
  editing?: TxnEditing;
  currency: string;
}) {
  const [type, setType] = useState<TxnType>("expense");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayKey());
  const [accountId, setAccountId] = useState<number | "">("");
  const [toAccountId, setToAccountId] = useState<number | "">("");
  const [categoryId, setCategoryId] = useState<number | "">("");
  const [memberId, setMemberId] = useState<number | "">("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setError(null);
    const src: TxnFormDefaults = editing ?? preset ?? {};
    setType(src.type ?? "expense");
    setAmount(editing ? String(editing.amount) : "");
    setDate(editing?.date ?? src.date ?? todayKey());
    setAccountId(editing?.accountId ?? src.accountId ?? accounts[0]?.id ?? "");
    setToAccountId(editing?.toAccountId ?? src.toAccountId ?? "");
    setCategoryId(editing?.categoryId ?? src.categoryId ?? "");
    setMemberId(editing?.memberId ?? src.memberId ?? "");
    setNote(editing?.note ?? src.note ?? "");
  }, [open, editing, preset, accounts]);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === (type === "income" ? "income" : "expense")),
    [categories, type]
  );

  const amountNum = parseMoney(amount);

  function switchType(t: TxnType) {
    setType(t);
    setCategoryId("");
  }

  function submit() {
    setError(null);
    if (!amountNum || amountNum <= 0) return setError("Enter an amount greater than zero.");
    if (!accountId) return setError("Choose an account.");
    if (type === "transfer" && !toAccountId) return setError("Choose the destination account.");
    startTransition(async () => {
      const res = await saveTransaction({
        id: editing?.id,
        type,
        amount: amountNum,
        date,
        accountId,
        toAccountId: type === "transfer" ? toAccountId : null,
        categoryId: type === "transfer" ? null : categoryId || null,
        memberId: memberId || null,
        note,
      });
      if (res.ok) {
        onClose();
      } else {
        setError(res.error);
      }
    });
  }

  const title = editing ? "Edit transaction" : "Add transaction";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle={editing ? "Update the details of this transaction" : "Record money moving in, out or between accounts"}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="btn-primary" onClick={submit} disabled={pending} type="button">
            {pending ? "Saving…" : editing ? "Save changes" : "Save transaction"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Type switcher */}
        <div className="grid grid-cols-3 gap-2">
          {TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => switchType(t.value)}
              className={cn(
                "flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-semibold transition",
                type === t.value
                  ? "border-transparent text-white shadow-sm"
                  : "border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/[0.04]"
              )}
              style={type === t.value ? { backgroundColor: t.color } : undefined}
            >
              <Icon name={t.icon} className="h-4 w-4" />
              {t.label}
            </button>
          ))}
        </div>

        {/* Amount */}
        <div>
          <label className="label">Amount</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-bold text-slate-400">
              {currency === "NGN" ? "₦" : currency === "USD" ? "$" : currency === "GBP" ? "£" : currency === "EUR" ? "€" : ""}
            </span>
            <input
              className="input py-3 pl-10 text-xl font-bold tabular"
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_AMOUNTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setAmount(String((parseMoney(amount) || 0) + q))}
                className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-200 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/[0.1]"
              >
                +{q.toLocaleString("en-NG")}
              </button>
            ))}
            {amount ? (
              <button
                type="button"
                onClick={() => setAmount("")}
                className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-rose-500 hover:bg-rose-500/10"
              >
                Clear
              </button>
            ) : null}
          </div>
        </div>

        {/* Account rows */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="label">{type === "transfer" ? "From account" : "Account"}</label>
            <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value ? Number(e.target.value) : "")}>
              <option value="">Select account…</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          {type === "transfer" ? (
            <div>
              <label className="label">To account</label>
              <select className="input" value={toAccountId} onChange={(e) => setToAccountId(e.target.value ? Number(e.target.value) : "")}>
                <option value="">Select account…</option>
                {accounts
                  .filter((a) => a.id !== accountId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="label">Category</label>
              <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : "")}>
                <option value="">Select category…</option>
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Date</label>
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label className="label">
              Member <span className="font-normal normal-case text-slate-400">(optional)</span>
            </label>
            <select className="input" value={memberId} onChange={(e) => setMemberId(e.target.value ? Number(e.target.value) : "")}>
              <option value="">Whole family</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="label">
            Note <span className="font-normal normal-case text-slate-400">(optional)</span>
          </label>
          <input
            className="input"
            placeholder={type === "income" ? "e.g. Salary, sales, gift" : type === "transfer" ? "e.g. Monthly savings" : "e.g. Weekly market run"}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        {error ? (
          <div className="flex items-center gap-2 rounded-xl bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-600 dark:text-rose-400">
            <Icon name="circle-alert" className="h-4 w-4 shrink-0" />
            {error}
          </div>
        ) : null}

        {amountNum > 0 && accountId ? (
          <p className="text-center text-xs text-slate-400 dark:text-slate-500">
            {type === "income" ? "Credit" : type === "transfer" ? "Move" : "Debit"} {formatMoney(amountNum, currency)} ·{" "}
            {accounts.find((a) => a.id === accountId)?.name}
            {type === "transfer" ? ` → ${accounts.find((a) => a.id === toAccountId)?.name ?? "?"}` : ""}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

interface AccountLite {
  id: number;
  name: string;
  color: string;
  icon: string;
  type?: string;
}
