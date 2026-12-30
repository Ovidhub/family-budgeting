import { getAccountsWithBalance, getCategoryTotals, getMemberTotals, getMonthSummary, getMonthlyTrend, getSetting, getTransactions } from "@/lib/queries";
import { currentMonthKey, formatMoney, monthLabel } from "@/lib/format";
import { CategoryDonut, NetAreaChart, TrendChart } from "@/components/charts";
import { Card, CardHeader, EmptyState, PageHeader, Stat } from "@/components/ui";
import { TxnRow } from "@/components/txn-row";
import { Icon } from "@/components/icon";
import { Avatar } from "@/components/ui";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reports" };

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined };
}) {
  const raw = Array.isArray(searchParams.month) ? searchParams.month[0] : searchParams.month;
  const month = raw && /^\d{4}-\d{2}$/.test(raw) ? raw : currentMonthKey();

  const [trend, incomeByCat, expenseByCat, memberTotals, summary, topExpenses, currency, accounts] =
    await Promise.all([
      getMonthlyTrend(6),
      getCategoryTotals("income", month),
      getCategoryTotals("expense", month),
      getMemberTotals(month),
      getMonthSummary(month),
      getTransactions({ month, type: "expense", limit: 8, orderBy: "amount" }),
      getSetting("currency", "NGN"),
      getAccountsWithBalance(),
    ]);

  const trendData = trend.map((m) => ({
    label: monthLabel(m.month).split(" ")[0],
    income: m.income,
    expense: m.expense,
    net: m.net,
    month: m.month,
  }));

  const totalExpense = expenseByCat.reduce((s, c) => s + c.total, 0);
  const totalIncome = incomeByCat.reduce((s, c) => s + c.total, 0);
  const avgNet = trend.length ? trend.reduce((s, m) => s + m.net, 0) / trend.length : 0;
  const bestMonth = [...trend].sort((a, b) => b.net - a.net)[0];

  function navMonth(delta: number) {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `/reports?month=${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Reports" subtitle="Understand where the family money goes">
        <div className="flex items-center gap-1">
          <Link className="btn-icon !h-9 !w-9 border border-slate-200 dark:border-white/10" href={navMonth(-1)} aria-label="Previous month">
            <Icon name="chevron-left" className="h-4 w-4" />
          </Link>
          <span className="min-w-32 rounded-xl bg-slate-100 px-3 py-1.5 text-center text-sm font-semibold text-slate-700 dark:bg-white/[0.06] dark:text-slate-200">
            {monthLabel(month)}
          </span>
          <Link className="btn-icon !h-9 !w-9 border border-slate-200 dark:border-white/10" href={navMonth(1)} aria-label="Next month">
            <Icon name="chevron-right" className="h-4 w-4" />
          </Link>
        </div>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Income" value={formatMoney(totalIncome, currency)} icon="arrow-down-left" tone="income" />
        <Stat label="Spending" value={formatMoney(totalExpense, currency)} icon="arrow-up-right" tone="expense" />
        <Stat
          label="Net saved"
          value={formatMoney(summary.net, currency)}
          hint={summary.income > 0 ? `${Math.round(summary.savingsRate * 100)}% savings rate` : undefined}
          icon="piggy-bank"
          tone="brand"
        />
        <Stat
          label="Avg monthly net (6 mo)"
          value={formatMoney(avgNet, currency)}
          hint={bestMonth && bestMonth.net > 0 ? `Best: ${monthLabel(bestMonth.month)}` : undefined}
          icon="trending-up"
        />
      </div>

      <Card>
        <CardHeader title="Income vs spending" subtitle="Last 6 months" />
        <TrendChart data={trendData} currency={currency} height={280} />
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Spending by category" subtitle={monthLabel(month)} />
          {expenseByCat.length ? (
            <CategoryDonut
              data={expenseByCat.slice(0, 10).map((c) => ({ name: c.name, total: c.total, color: c.color }))}
              currency={currency}
              centerLabel="Spent"
              height={260}
            />
          ) : (
            <EmptyState icon="chart-pie" title="No spending recorded" />
          )}
          {expenseByCat.length > 5 ? (
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
              {expenseByCat.map((c) => (
                <div key={c.categoryId} className="flex items-center gap-2 text-xs">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                  <span className="truncate text-slate-600 dark:text-slate-300">{c.name}</span>
                  <span className="ml-auto font-semibold tabular text-slate-800 dark:text-slate-100">
                    {formatMoney(c.total, currency)}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </Card>

        <Card>
          <CardHeader title="Income sources" subtitle={monthLabel(month)} />
          {incomeByCat.length ? (
            <CategoryDonut
              data={incomeByCat.map((c) => ({ name: c.name, total: c.total, color: c.color }))}
              currency={currency}
              centerLabel="Earned"
              height={260}
            />
          ) : (
            <EmptyState icon="chart-pie" title="No income recorded" />
          )}
          {incomeByCat.length ? (
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
              {incomeByCat.map((c) => (
                <div key={c.categoryId} className="flex items-center gap-2 text-xs">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                  <span className="truncate text-slate-600 dark:text-slate-300">{c.name}</span>
                  <span className="ml-auto font-semibold tabular text-slate-800 dark:text-slate-100">
                    {formatMoney(c.total, currency)}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Net savings trend" subtitle="What stayed in your pocket each month" />
          <NetAreaChart data={trendData} currency={currency} />
        </Card>

        <Card>
          <CardHeader title="Who spent what" subtitle={`Spending by family member — ${monthLabel(month)}`} />
          {memberTotals.length ? (
            <div className="space-y-4">
              {memberTotals.map((m) => {
                const share = totalExpense > 0 ? m.total / totalExpense : 0;
                return (
                  <div key={m.name}>
                    <div className="mb-1 flex items-center gap-2">
                      <Avatar name={m.name} color={m.color} size={24} />
                      <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{m.name}</span>
                      <span className="ml-auto text-sm font-bold tabular text-slate-800 dark:text-slate-100">
                        {formatMoney(m.total, currency)}
                      </span>
                      <span className="text-xs tabular text-slate-400">{Math.round(share * 100)}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/[0.08]">
                      <div className="h-full rounded-full transition-all" style={{ width: `${share * 100}%`, backgroundColor: m.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState icon="users" title="No member-tagged spending" body="Tag expenses with a family member to see this breakdown." />
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title="Biggest expenses" subtitle={`Top spending in ${monthLabel(month)}`} />
        {topExpenses.length ? (
          <div className="-mx-1 divide-y divide-slate-100 dark:divide-white/[0.05]">
            {topExpenses.map((t) => (
              <TxnRow key={t.id} txn={t} currency={currency} />
            ))}
          </div>
        ) : (
          <EmptyState icon="receipt" title="No expenses this month" />
        )}
      </Card>
    </div>
  );
}
