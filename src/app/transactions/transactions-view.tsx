"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { removeTransaction } from "@/lib/actions";
import { formatMoney, monthLabel } from "@/lib/format";
import type { TxnWithRelations } from "@/lib/types";
import { Icon } from "@/components/icon";
import { Modal } from "@/components/modal";
import { Card, EmptyState, PageHeader, Stat } from "@/components/ui";
import { TransactionModal, type TxnEditing } from "@/components/transaction-modal";
import { TxnRow } from "@/components/txn-row";
import { useUI } from "@/components/shell";

type Filters = { month: string; type: string; account: string; category: string; member: string; q: string };

const TYPE_CHIPS = [
  { value: "", label: "All" },
  { value: "income", label: "Income" },
  { value: "expense", label: "Expenses" },
  { value: "transfer", label: "Transfers" },
];

function exportCsv(rows: TxnWithRelations[]) {
  const esc = (s: string | number | null | undefined) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const lines = ["date,type,note,category,member,account,to_account,amount"];
  for (const t of rows) {
    lines.push(
      [t.date, t.type, t.note, t.categoryName, t.memberName, t.accountName, t.toAccountName, t.amount].map(esc).join(",")
    );
  }
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `transactions-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function TransactionsView({
  txns,
  accounts,
  categories,
  members,
  currency,
  filters,
  defaultMonth,
}: {
  txns: TxnWithRelations[];
  accounts: Array<{ id: number; name: string; color: string; icon: string }>;
  categories: Array<{ id: number; name: string; type: string; icon: string; color: string }>;
  members: Array<{ id: number; name: string; color: string }>;
  currency: string;
  filters: Filters;
  defaultMonth: string;
}) {
  const router = useRouter();
  const { openTransaction } = useUI();
  const [q, setQ] = useState(filters.q);
  const [editing, setEditing] = useState<TxnEditing | null>(null);
  const [deleting, setDeleting] = useState<TxnWithRelations | null>(null);
  const [pending, startTransition] = useTransition();

  // Debounced search → URL
  useEffect(() => {
    if (q === filters.q) return;
    const t = setTimeout(() => setParam("q", q), 400);
    return () => clearTimeout(t);
  }, [q, filters.q]);

  function setParam(key: string, value: string) {
    const params = new URLSearchParams(window.location.search);
    if (value) params.set(key, value);
    else params.delete(key);
    router.replace(`/transactions?${params.toString()}`, { scroll: false });
  }

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    let transfers = 0;
    for (const t of txns) {
      if (t.type === "income") income += t.amount;
      else if (t.type === "expense") expense += t.amount;
      else transfers += t.amount;
    }
    return { income, expense, transfers };
  }, [txns]);

  const hasFilters = !!(filters.month || filters.type || filters.account || filters.category || filters.member || filters.q);

  return (
    <div className="space-y-6">
      <PageHeader title="Transactions" subtitle={`${txns.length} transaction${txns.length === 1 ? "" : "s"} shown`}>
        <button className="btn-ghost" onClick={() => exportCsv(txns)} disabled={!txns.length}>
          <Icon name="download" className="h-4 w-4" /> Export CSV
        </button>
        <button className="btn-primary" onClick={() => openTransaction()}>
          <Icon name="plus" className="h-4 w-4" /> Add transaction
        </button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Income shown" value={formatMoney(totals.income, currency)} icon="arrow-down-left" tone="income" />
        <Stat label="Spending shown" value={formatMoney(totals.expense, currency)} icon="arrow-up-right" tone="expense" />
        <Stat label="Transfers shown" value={formatMoney(totals.transfers, currency)} icon="arrow-left-right" tone="brand" />
      </div>

      <Card className="!p-4">
        <div className="flex flex-wrap items-center gap-2">
          {/* Type chips */}
          <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-white/[0.05]">
            {TYPE_CHIPS.map((c) => (
              <button
                key={c.value}
                onClick={() => setParam("type", c.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  filters.type === c.value
                    ? "bg-white text-slate-900 shadow-sm dark:bg-white/[0.12] dark:text-white"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {/* Month */}
          <div className="relative">
            <input
              type="month"
              className="input !w-auto !py-1.5 text-xs"
              value={filters.month}
              onChange={(e) => setParam("month", e.target.value)}
              placeholder={monthLabel(defaultMonth)}
            />
          </div>

          <select className="input !w-auto !py-1.5 text-xs" value={filters.account} onChange={(e) => setParam("account", e.target.value)}>
            <option value="">All accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <select className="input !w-auto !py-1.5 text-xs" value={filters.category} onChange={(e) => setParam("category", e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select className="input !w-auto !py-1.5 text-xs" value={filters.member} onChange={(e) => setParam("member", e.target.value)}>
            <option value="">Everyone</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <div className="relative ml-auto min-w-[180px] flex-1 sm:max-w-xs">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input !py-1.5 pl-9 text-xs"
              placeholder="Search notes…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>

          {hasFilters ? (
            <button
              className="btn-ghost !py-1.5 text-xs"
              onClick={() => {
                setQ("");
                router.replace("/transactions", { scroll: false });
              }}
            >
              <Icon name="x" className="h-3.5 w-3.5" /> Clear
            </button>
          ) : null}
        </div>
      </Card>

      <Card className="!p-2 sm:!p-3">
        {txns.length ? (
          <div className="divide-y divide-slate-100 dark:divide-white/[0.05]">
            {txns.map((t) => (
              <TxnRow
                key={t.id}
                txn={t}
                currency={currency}
                actions={
                  <>
                    <button
                      className="btn-icon h-7 w-7"
                      title="Edit"
                      onClick={() =>
                        setEditing({
                          id: t.id,
                          type: t.type,
                          amount: t.amount,
                          note: t.note,
                          date: t.date,
                          accountId: t.accountId,
                          toAccountId: t.toAccountId,
                          categoryId: t.categoryId,
                          memberId: t.memberId,
                        })
                      }
                    >
                      <Icon name="pencil" className="h-3.5 w-3.5" />
                    </button>
                    <button className="btn-icon h-7 w-7 hover:!text-rose-500" title="Delete" onClick={() => setDeleting(t)}>
                      <Icon name="trash-2" className="h-3.5 w-3.5" />
                    </button>
                  </>
                }
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon="search"
            title={hasFilters ? "Nothing matches these filters" : "No transactions yet"}
            body={hasFilters ? "Try clearing some filters." : "Record your first income or expense with the Add button."}
            action={
              hasFilters ? (
                <button className="btn-ghost" onClick={() => router.replace("/transactions")}>
                  Clear filters
                </button>
              ) : null
            }
          />
        )}
      </Card>

      {/* Edit modal */}
      {editing ? (
        <TransactionModal
          open
          onClose={() => setEditing(null)}
          accounts={accounts}
          categories={categories}
          members={members}
          editing={editing}
          currency={currency}
        />
      ) : null}

      {/* Delete confirm */}
      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete transaction?"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button
              className="btn-danger"
              disabled={pending}
              onClick={() => {
                if (!deleting) return;
                startTransition(async () => {
                  const res = await removeTransaction(deleting.id);
                  if (res.ok) setDeleting(null);
                });
              }}
            >
              {pending ? "Deleting…" : "Delete"}
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Delete <strong>{deleting?.note || deleting?.categoryName || "this transaction"}</strong> of{" "}
          <strong>{formatMoney(deleting?.amount ?? 0, currency)}</strong>? This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
