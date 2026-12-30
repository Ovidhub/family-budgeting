import { getAccountsWithBalance, getBudgets, getCategories, getMonthSummary, getSetting } from "@/lib/queries";
import { currentMonthKey, lastNMonths } from "@/lib/format";
import { BudgetsView } from "./budgets-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Budgets" };

export default async function BudgetsPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined };
}) {
  const raw = Array.isArray(searchParams.month) ? searchParams.month[0] : searchParams.month;
  const month = raw && /^\d{4}-\d{2}$/.test(raw) ? raw : currentMonthKey();

  const [budgets, categories, summary, accounts, currency, prevBudgets] = await Promise.all([
    getBudgets(month),
    getCategories("expense"),
    getMonthSummary(month),
    getAccountsWithBalance(),
    getSetting("currency", "NGN"),
    getBudgets(lastNMonths(2)[0]),
  ]);

  return (
    <BudgetsView
      month={month}
      budgets={budgets}
      categories={categories.map((c) => ({ id: c.id, name: c.name, icon: c.icon, color: c.color }))}
      summary={summary}
      currency={currency}
      prevMonthBudgets={prevBudgets.map((b) => ({ categoryId: b.categoryId, amount: b.amount, categoryName: b.categoryName }))}
      income={summary.income}
      accountCount={accounts.length}
    />
  );
}
