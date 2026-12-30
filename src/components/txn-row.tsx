import { formatDateShort, formatMoney } from "@/lib/format";
import type { TxnWithRelations } from "@/lib/types";
import { cn } from "@/lib/format";
import { Icon } from "./icon";
import { Avatar } from "./ui";

export function TxnRow({
  txn,
  currency,
  actions,
}: {
  txn: TxnWithRelations;
  currency: string;
  actions?: React.ReactNode;
}) {
  const isIncome = txn.type === "income";
  const isTransfer = txn.type === "transfer";
  const color = isTransfer ? "#0ea5e9" : txn.categoryColor ?? (isIncome ? "#22a672" : "#f43f5e");
  const icon = isTransfer ? "arrow-left-right" : txn.categoryIcon ?? (isIncome ? "arrow-down-left" : "arrow-up-right");
  const title =
    txn.note?.trim() ||
    (isTransfer
      ? `${txn.accountName} → ${txn.toAccountName ?? ""}`
      : txn.categoryName ?? (isIncome ? "Income" : "General expense"));

  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <div
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
        style={{ backgroundColor: `${color}1f`, color }}
      >
        <Icon name={icon} className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</p>
        <p className="truncate text-xs text-slate-400 dark:text-slate-500">
          {isTransfer
            ? `${txn.accountName} → ${txn.toAccountName ?? ""}`
            : [
                txn.categoryName,
                txn.accountName,
                txn.memberName,
              ]
                .filter(Boolean)
                .join(" · ")}
        </p>
      </div>
      {txn.memberColor && txn.memberName ? (
        <div className="hidden sm:block">
          <Avatar name={txn.memberName} color={txn.memberColor} size={26} />
        </div>
      ) : null}
      <div className="text-right">
        <p
          className={cn(
            "text-sm font-bold tabular",
            isIncome ? "text-emerald-600 dark:text-emerald-400" : isTransfer ? "text-sky-600 dark:text-sky-400" : "text-rose-600 dark:text-rose-400"
          )}
        >
          {isIncome ? "+" : isTransfer ? "" : "−"}
          {formatMoney(txn.amount, currency)}
        </p>
        <p className="text-[11px] text-slate-400 dark:text-slate-500">{formatDateShort(txn.date)}</p>
      </div>
      {actions ? <div className="flex items-center gap-0.5">{actions}</div> : null}
    </div>
  );
}
