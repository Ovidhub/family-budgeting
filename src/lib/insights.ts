import type {
  AccountWithBalance,
  BudgetWithCategory,
  CategoryTotal,
  GoalWithSaved,
  Insight,
  MonthSummary,
} from "./types";
import { monthLabel } from "./format";

interface InsightInput {
  monthSummary: MonthSummary;
  budgets: BudgetWithCategory[];
  goals: GoalWithSaved[];
  expenseByCategory: CategoryTotal[];
  incomeByCategory: CategoryTotal[];
  accounts: AccountWithBalance[];
}

function money(n: number): string {
  return `₦${Math.abs(n).toLocaleString("en-NG", { maximumFractionDigits: 0 })}`;
}

/** Builds friendly, rule-based money insights for the current month. */
export function buildInsights(input: InsightInput): Insight[] {
  const out: Insight[] = [];
  const { monthSummary, budgets, goals, expenseByCategory, incomeByCategory, accounts } = input;
  const month = monthLabel(monthSummary.month);

  // Savings rate
  if (monthSummary.income > 0) {
    const rate = monthSummary.savingsRate;
    if (rate >= 0.3) {
      out.push({
        id: "savings-high",
        kind: "positive",
        title: "Excellent savings rate",
        body: `You kept ${(rate * 100).toFixed(0)}% of ${month} income (${money(monthSummary.net)}). That is well above the 20% target.`,
      });
    } else if (rate < 0.1) {
      out.push({
        id: "savings-low",
        kind: "warning",
        title: "Savings rate is low",
        body: `Only ${(rate * 100).toFixed(0)}% of ${month} income was saved. Try the 50/30/20 rule: 50% needs, 30% wants, 20% savings.`,
      });
    }
  }

  if (monthSummary.income === 0 && monthSummary.expense === 0) {
    out.push({
      id: "no-activity",
      kind: "info",
      title: "No transactions this month",
      body: "Add income and expenses to unlock insights, budgets and reports.",
    });
  }

  // Budget overruns
  const over = budgets.filter((b) => b.amount > 0 && b.spent > b.amount);
  if (over.length) {
    const worst = over.sort((a, b) => b.spent / b.amount - a.spent / a.amount)[0];
    out.push({
      id: "budget-over",
      kind: "warning",
      title: `${over.length} budget${over.length > 1 ? "s" : ""} exceeded`,
      body: `${worst.categoryName} is ${money(worst.spent - worst.amount)} over its ${money(worst.amount)} limit. Consider trimming discretionary spending.`,
    });
  }

  const near = budgets.filter((b) => b.amount > 0 && b.spent <= b.amount && b.spent / b.amount >= 0.85);
  if (near.length) {
    const names = near
      .slice(0, 3)
      .map((b) => `${b.categoryName} (${Math.round((b.spent / b.amount) * 100)}%)`)
      .join(", ");
    const suffix = near.length > 3 ? " and more" : "";
    out.push({
      id: "budget-near",
      kind: "info",
      title: `${near.length} budget${near.length > 1 ? "s" : ""} near the limit`,
      body: `${names}${suffix} ${near.length > 1 ? "are" : "is"} close to running out.`,
    });
  }

  // Top expense category
  if (expenseByCategory.length) {
    const top = expenseByCategory[0];
    const share = monthSummary.expense > 0 ? top.total / monthSummary.expense : 0;
    out.push({
      id: "top-expense",
      kind: "info",
      title: `Top expense: ${top.name}`,
      body: `${money(top.total)} went to ${top.name} this month (${(share * 100).toFixed(0)}% of spending).`,
    });
  }

  // Goals
  const activeGoals = goals.filter((g) => !g.completedAt);
  const stalled = activeGoals.filter((g) => g.contributionsCount === 0);
  if (stalled.length) {
    const names = stalled.slice(0, 3).map((g) => g.name).join(", ");
    const suffix = stalled.length > 3 ? " and more" : "";
    out.push({
      id: "goal-stalled",
      kind: "info",
      title: `${stalled.length} goal${stalled.length > 1 ? "s" : ""} not funded yet`,
      body: `${names}${suffix} ${stalled.length > 1 ? "have" : "has"} no contributions. Even small amounts add up.`,
    });
  }

  // Low balance warning
  const negative = accounts.filter((a) => a.balance < 0);
  if (negative.length) {
    out.push({
      id: "negative-balance",
      kind: "warning",
      title: "Negative account balance",
      body: `${negative.map((a) => a.name).join(", ")} ${negative.length > 1 ? "are" : "is"} overdrawn by ${money(
        negative.reduce((s, a) => s + Math.abs(a.balance), 0)
      )}.`,
    });
  }

  // Suggestion when no budgets
  if (budgets.length === 0 && monthSummary.income > 0) {
    out.push({
      id: "no-budgets",
      kind: "info",
      title: "Set a budget to stay in control",
      body: "Create monthly category budgets to see exactly where your money should go.",
    });
  }

  return out.slice(0, 6);
}
