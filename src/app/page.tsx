import Link from "next/link";
import { getDashboard } from "@/lib/queries";
import { getSetting } from "@/lib/queries";
import { currentMonthKey, formatMoney, formatMoneyCompact, monthLabel } from "@/lib/format";
import { TrendChart, CategoryDonut } from "@/components/charts";
import { Icon } from "@/components/icon";
import { Card, CardHeader, EmptyState, PageHeader, Progress, Stat } from "@/components/ui";
import { TxnRow } from "@/components/txn-row";
import type { Insight } from "@/lib/types";

export const dynamic = "force-dynamic";

const INSIGHT_STYLES: Record<Insight["kind"], { icon: string; bg: string; text: string }> = {
  positive: { icon: "circle-check", bg: "bg-emerald-500/10", text: "text-emerald-600 dark:text-emerald-400" },
  warning: { icon: "triangle-alert", bg: "bg-amber-500/10", text: "text-amber-600 dark:text-amber-400" },
  info: { icon: "lightbulb", bg: "bg-sky-500/10", text: "text-sky-600 dark:text-sky-400" },
};

export default async function DashboardPage() {
  const [data, currency] = await Promise.all([getDashboard(), getSetting("currency", "NGN")]);

  const trend = data.monthlyTrend.map((m) => ({
    label: monthLabel(m.month).split(" ")[0],
    income: m.income,
    expense: m.expense,
  }));

  const budgetPct = data.budgetTotal > 0 ? data.budgetSpent / data.budgetTotal : 0;
  const goalsPct = data.goalsTotalTarget > 0 ? data.goalsTotalSaved / data.goalsTotalTarget : 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" subtitle={`Your family's money at a glance — ${monthLabel(currentMonthKey())}`}>
        <Link href="/transactions" className="btn-ghost">
          <Icon name="arrow-left-right" className="h-4 w-4" /> All transactions
        </Link>
        <Link href="/reports" className="btn-ghost">
          <Icon name="bar-chart-3" className="h-4 w-4" /> Reports
        </Link>
      </PageHeader>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Total balance"
          value={formatMoney(data.totalBalance, currency)}
          hint={`${data.accountBalances.length} account${data.accountBalances.length === 1 ? "" : "s"}`}
          icon="wallet"
          tone="brand"
        />
        <Stat label="Income this month" value={formatMoney(data.monthIncome, currency)} icon="arrow-down-left" tone="income" />
        <Stat label="Spent this month" value={formatMoney(data.monthExpense, currency)} icon="arrow-up-right" tone="expense" />
        <Stat
          label="Net this month"
          value={formatMoney(data.monthNet, currency)}
          hint={data.monthIncome > 0 ? `${Math.round(data.monthSavingsRate * 100)}% savings rate` : undefined}
          icon="trending-up"
          tone={data.monthNet >= 0 ? "income" : "expense"}
        />
      </div>

      {/* Insights */}
      {data.insights.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.insights.map((ins) => {
            const s = INSIGHT_STYLES[ins.kind];
            return (
              <div key={ins.id} className="card flex gap-3 p-4">
                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${s.bg} ${s.text}`}>
                  <Icon name={s.icon} className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{ins.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{ins.body}</p>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Trend + budget */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Income vs spending"
            subtitle="Last 6 months"
            action={
              <Link href="/reports" className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
                Reports →
              </Link>
            }
          />
          {trend.some((t) => t.income || t.expense) ? (
            <TrendChart data={trend} currency={currency} />
          ) : (
            <EmptyState icon="bar-chart-3" title="No data yet" body="Add income and expense transactions to see your trend." />
          )}
        </Card>

        <Card>
          <CardHeader title="Monthly budget" subtitle={data.budgetTotal > 0 ? `${formatMoney(data.budgetSpent, currency)} of ${formatMoney(data.budgetTotal, currency)}` : "No budgets yet"} />
          {data.budgetTotal > 0 ? (
            <div className="space-y-4">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-3xl font-bold tabular text-slate-900 dark:text-white">{Math.round(budgetPct * 100)}%</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">of budget used</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold tabular text-slate-700 dark:text-slate-200">
                    {formatMoneyCompact(Math.max(data.budgetTotal - data.budgetSpent, 0), currency)}
                  </p>
                  <p className="text-xs text-slate-400">left this month</p>
                </div>
              </div>
              <Progress value={budgetPct} color={budgetPct > 1 ? "#ef4444" : budgetPct > 0.85 ? "#f59e0b" : "#22a672"} className="h-3" />
              <Link href="/budgets" className="btn-ghost w-full">
                Manage budgets
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              <EmptyState icon="chart-pie" title="Plan your month" body="Set category budgets to compare planned vs actual spending." />
              <Link href="/budgets" className="btn-primary w-full">
                <Icon name="plus" className="h-4 w-4" /> Create a budget
              </Link>
            </div>
          )}
        </Card>
      </div>

      {/* Categories + goals */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Where money went" subtitle="This month by category" />
          {data.expenseByCategory.length ? (
            <>
              <CategoryDonut
                data={data.expenseByCategory.slice(0, 8).map((c) => ({ name: c.name, total: c.total, color: c.color }))}
                currency={currency}
                centerLabel="Spent"
              />
              <div className="mt-3 space-y-1.5">
                {data.expenseByCategory.slice(0, 4).map((c) => (
                  <div key={c.categoryId} className="flex items-center gap-2 text-xs">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} />
                    <span className="truncate text-slate-600 dark:text-slate-300">{c.name}</span>
                    <span className="ml-auto font-semibold tabular text-slate-800 dark:text-slate-100">{formatMoney(c.total, currency)}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <EmptyState icon="chart-pie" title="No expenses yet" body="Categories appear once you record expenses." />
          )}
        </Card>

        <Card>
          <CardHeader
            title="Savings goals"
            subtitle={`${data.goalCount} goal${data.goalCount === 1 ? "" : "s"} · ${formatMoney(data.goalsTotalSaved, currency)} saved`}
            action={
              <Link href="/goals" className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
                All goals →
              </Link>
            }
          />
          {data.goalCount > 0 ? (
            <div className="space-y-4">
              <div className="flex items-end justify-between">
                <p className="text-3xl font-bold tabular text-slate-900 dark:text-white">{Math.round(goalsPct * 100)}%</p>
                <p className="text-xs text-slate-400">
                  of {formatMoneyCompact(data.goalsTotalTarget, currency)} target
                </p>
              </div>
              <Progress value={goalsPct} color="#0ea5e9" className="h-3" />
              <div className="space-y-3 pt-1">
                {data.topGoals.map((g) => (
                  <div key={g.id}>
                    <div className="mb-1 flex items-center gap-2 text-xs">
                      <Icon name={g.icon} className="h-3.5 w-3.5" style={{ color: g.color }} />
                      <span className="truncate font-medium text-slate-600 dark:text-slate-300">{g.name}</span>
                      <span className="ml-auto tabular text-slate-400">
                        {Math.round(g.progress * 100)}%
                      </span>
                    </div>
                    <Progress value={g.progress} color={g.color} />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState icon="target" title="No goals yet" body="Save towards a project — school fees, a car, a house." />
          )}
        </Card>

        <Card>
          <CardHeader title="Accounts" subtitle="Balances across the family" />
          <div className="space-y-3">
            {data.accountBalances.map((a) => (
              <div key={a.id} className="flex items-center gap-3">
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${a.color}1f`, color: a.color }}
                >
                  <Icon name={a.icon} className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">{a.name}</p>
                  <p className="text-[11px] capitalize text-slate-400">{a.type.replace("_", " ")}</p>
                </div>
                <p className={`text-sm font-bold tabular ${a.balance < 0 ? "text-rose-500" : "text-slate-800 dark:text-slate-100"}`}>
                  {formatMoney(a.balance, currency)}
                </p>
              </div>
            ))}
            <Link href="/accounts" className="btn-ghost w-full">
              Manage accounts
            </Link>
          </div>
        </Card>
      </div>

      {/* Recent transactions */}
      <Card>
        <CardHeader
          title="Recent activity"
          subtitle="Latest transactions across all accounts"
          action={
            <Link href="/transactions" className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
              View all →
            </Link>
          }
        />
        {data.recentTxns.length ? (
          <div className="-mx-1 divide-y divide-slate-100 dark:divide-white/[0.05]">
            {data.recentTxns.map((t) => (
              <TxnRow key={t.id} txn={t} currency={currency} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon="receipt"
            title="No transactions yet"
            body="Use the “Add transaction” button to record your first income or expense."
          />
        )}
      </Card>
    </div>
  );
}
