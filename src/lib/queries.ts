import { all, get, run, transaction } from "./db";
import type {
  Account,
  AccountWithBalance,
  Budget,
  BudgetWithCategory,
  Category,
  CategoryTotal,
  DashboardData,
  Goal,
  GoalWithSaved,
  Insight,
  Member,
  MonthSummary,
  GoalContribution,
  Recurring,
  Setting,
  Transaction,
  TxnWithRelations,
} from "./types";
import { currentMonthKey, lastNMonths } from "./format";

// ---------------- Accounts ----------------

export async function getAccounts(): Promise<Account[]> {
  return all<Account>("SELECT * FROM accounts ORDER BY created_at ASC, id ASC");
}

export async function getAccount(id: number): Promise<Account | undefined> {
  return get<Account>("SELECT * FROM accounts WHERE id = ?", id);
}

const BALANCE_SELECT = `
  SELECT a.*,
    a.opening_balance
      + COALESCE(SUM(CASE WHEN t.type='income' AND t.account_id=a.id THEN t.amount ELSE 0 END),0)
      - COALESCE(SUM(CASE WHEN t.type='expense' AND t.account_id=a.id THEN t.amount ELSE 0 END),0)
      + COALESCE(SUM(CASE WHEN t.type='transfer' AND t.to_account_id=a.id THEN t.amount ELSE 0 END),0)
      - COALESCE(SUM(CASE WHEN t.type='transfer' AND t.account_id=a.id THEN t.amount ELSE 0 END),0) AS balance
  FROM accounts a
  LEFT JOIN transactions t ON (t.account_id=a.id OR t.to_account_id=a.id)
  GROUP BY a.id
  ORDER BY a.created_at ASC, a.id ASC
`;

export async function getAccountsWithBalance(): Promise<AccountWithBalance[]> {
  const rows = await all<AccountWithBalance>(BALANCE_SELECT);
  // Attach period income/expense for the current month.
  const month = currentMonthKey();
  const flows = await all<{ accountId: number; income: number; expense: number }>(
    `SELECT account_id,
       COALESCE(SUM(CASE WHEN type='income' THEN amount ELSE 0 END),0) AS income,
       COALESCE(SUM(CASE WHEN type='expense' THEN amount ELSE 0 END),0) AS expense
     FROM transactions
     WHERE substr(date,1,7) = ?
     GROUP BY account_id`,
    month
  );
  const flowMap = new Map(flows.map((f) => [f.accountId, f]));
  return rows.map((r) => {
    const f = flowMap.get(r.id);
    return { ...r, balance: Math.round(r.balance * 100) / 100, income: f?.income ?? 0, expense: f?.expense ?? 0 };
  });
}

export async function getAccountBalance(id: number): Promise<number> {
  const row = await get<{ balance: number }>(
    `SELECT a.opening_balance
       + COALESCE(SUM(CASE WHEN t.type='income' AND t.account_id=a.id THEN t.amount ELSE 0 END),0)
       - COALESCE(SUM(CASE WHEN t.type='expense' AND t.account_id=a.id THEN t.amount ELSE 0 END),0)
       + COALESCE(SUM(CASE WHEN t.type='transfer' AND t.to_account_id=a.id THEN t.amount ELSE 0 END),0)
       - COALESCE(SUM(CASE WHEN t.type='transfer' AND t.account_id=a.id THEN t.amount ELSE 0 END),0) AS balance
     FROM accounts a LEFT JOIN transactions t ON (t.account_id=a.id OR t.to_account_id=a.id)
     WHERE a.id = ? GROUP BY a.id`,
    id
  );
  return row?.balance ?? 0;
}

// ---------------- Categories ----------------

export async function getCategories(type?: "income" | "expense"): Promise<Category[]> {
  if (type) {
    return all<Category>("SELECT * FROM categories WHERE type = ? ORDER BY name ASC", type);
  }
  return all<Category>("SELECT * FROM categories ORDER BY type ASC, name ASC");
}

export async function getCategory(id: number): Promise<Category | undefined> {
  return get<Category>("SELECT * FROM categories WHERE id = ?", id);
}

// ---------------- Members ----------------

export async function getMembers(): Promise<Member[]> {
  return all<Member>("SELECT * FROM members ORDER BY id ASC");
}

// ---------------- Transactions ----------------

export interface TxnFilters {
  from?: string;
  to?: string;
  month?: string;
  accountId?: number;
  categoryId?: number;
  memberId?: number;
  type?: string;
  search?: string;
  limit?: number;
  orderBy?: string;
}

const TXN_JOIN = `
  FROM transactions t
  LEFT JOIN accounts a ON a.id = t.account_id
  LEFT JOIN accounts ta ON ta.id = t.to_account_id
  LEFT JOIN categories c ON c.id = t.category_id
  LEFT JOIN members m ON m.id = t.member_id
`;

const TXN_SELECT = `
  SELECT t.*,
    a.name AS account_name, a.color AS account_color,
    ta.name AS to_account_name,
    c.name AS category_name, c.color AS category_color, c.icon AS category_icon,
    m.name AS member_name, m.color AS member_color
  ${TXN_JOIN}
`;

export async function getTransactions(filters: TxnFilters = {}): Promise<TxnWithRelations[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filters.from) {
    where.push("t.date >= ?");
    params.push(filters.from);
  }
  if (filters.to) {
    where.push("t.date <= ?");
    params.push(filters.to);
  }
  if (filters.month) {
    where.push("substr(t.date, 1, 7) = ?");
    params.push(filters.month);
  }
  if (filters.accountId) {
    where.push("(t.account_id = ? OR t.to_account_id = ?)");
    params.push(filters.accountId, filters.accountId);
  }
  if (filters.categoryId) {
    where.push("t.category_id = ?");
    params.push(filters.categoryId);
  }
  if (filters.memberId) {
    where.push("t.member_id = ?");
    params.push(filters.memberId);
  }
  if (filters.type && filters.type !== "all") {
    where.push("t.type = ?");
    params.push(filters.type);
  }
  if (filters.search) {
    where.push("(t.note LIKE ? OR c.name LIKE ? OR m.name LIKE ?)");
    const like = `%${filters.search}%`;
    params.push(like, like, like);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const limit = filters.limit ? `LIMIT ${Math.max(1, Math.floor(filters.limit))}` : "";
  const order = filters.orderBy === "amount" ? "t.amount DESC, t.date DESC" : "t.date DESC, t.id DESC";
  return all<TxnWithRelations>(`${TXN_SELECT} ${clause} ORDER BY ${order} ${limit}`, ...params);
}

export async function getTransaction(id: number): Promise<TxnWithRelations | undefined> {
  return get<TxnWithRelations>(`${TXN_SELECT} WHERE t.id = ?`, id);
}

export async function getTransactionsByMonth(month: string): Promise<TxnWithRelations[]> {
  return getTransactions({ from: `${month}-01`, to: `${month}-31` });
}

// ---------------- Budgets ----------------

export async function getBudgets(month: string): Promise<BudgetWithCategory[]> {
  const rows = await all<BudgetWithCategory>(
    `SELECT b.*, c.name AS category_name, c.color AS category_color, c.icon AS category_icon
     FROM budgets b JOIN categories c ON c.id = b.category_id
     WHERE b.month = ?
     ORDER BY c.name ASC`,
    month
  );
  const spent = await all<{ categoryId: number; spent: number }>(
    `SELECT category_id, COALESCE(SUM(amount),0) AS spent
     FROM transactions
     WHERE type='expense' AND substr(date,1,7) = ?
     GROUP BY category_id`,
    month
  );
  const spentMap = new Map(spent.map((s) => [s.categoryId, s.spent]));
  return rows.map((r) => ({ ...r, spent: spentMap.get(r.categoryId) ?? 0 }));
}

export async function getAllBudgets(): Promise<Budget[]> {
  return all<Budget>("SELECT * FROM budgets ORDER BY month DESC, id DESC");
}

// ---------------- Goals ----------------

const GOAL_SELECT = `
  SELECT g.*,
    COALESCE((SELECT SUM(amount) FROM goal_contributions gc WHERE gc.goal_id = g.id),0) AS saved_amount,
    (SELECT COUNT(*) FROM goal_contributions gc WHERE gc.goal_id = g.id) AS contributions_count
  FROM goals g
`;

export async function getGoals(): Promise<GoalWithSaved[]> {
  type GoalRow = Goal & { savedAmount: number; contributionsCount: number };
  const rows = await all<GoalRow>(`${GOAL_SELECT} ORDER BY g.completed_at IS NULL DESC, g.created_at DESC`);
  const contributions = await all<GoalContribution>("SELECT * FROM goal_contributions ORDER BY date ASC");
  const byGoal = new Map<number, GoalContribution[]>();
  for (const c of contributions) {
    const list = byGoal.get(c.goalId) ?? [];
    list.push(c);
    byGoal.set(c.goalId, list);
  }
  return rows.map((g) => ({
    ...g,
    savedAmount: Math.round(g.savedAmount * 100) / 100,
    progress: Math.min(1, g.targetAmount > 0 ? g.savedAmount / g.targetAmount : 0),
    contributionsCount: Number(g.contributionsCount),
    contributions: byGoal.get(g.id) ?? [],
  }));
}

export async function getGoal(id: number): Promise<GoalWithSaved | undefined> {
  type GoalRow = Goal & { savedAmount: number; contributionsCount: number };
  const g = await get<GoalRow>(`${GOAL_SELECT} WHERE g.id = ?`, id);
  if (!g) return undefined;
  return {
    ...g,
    savedAmount: Math.round(g.savedAmount * 100) / 100,
    progress: Math.min(1, g.targetAmount > 0 ? g.savedAmount / g.targetAmount : 0),
    contributionsCount: Number(g.contributionsCount),
    contributions: [],
  };
}

// ---------------- Recurring ----------------

export async function getRecurring(): Promise<Recurring[]> {
  return all<Recurring>("SELECT * FROM recurring ORDER BY active DESC, next_date ASC");
}

// ---------------- Settings ----------------

export async function getSettings(): Promise<Record<string, string>> {
  const rows = await all<Setting>("SELECT * FROM settings");
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export async function getSetting(key: string, fallback = ""): Promise<string> {
  const row = await get<Setting>("SELECT * FROM settings WHERE key = ?", key);
  return row?.value ?? fallback;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await run(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    key,
    value
  );
}

// ---------------- Aggregations ----------------

export async function getMonthSummary(month: string) {
  const row = await get<{ income: number; expense: number }>(
    `SELECT
       COALESCE(SUM(CASE WHEN type='income' THEN amount ELSE 0 END),0) AS income,
       COALESCE(SUM(CASE WHEN type='expense' THEN amount ELSE 0 END),0) AS expense
     FROM transactions WHERE substr(date,1,7) = ?`,
    month
  );
  const income = row?.income ?? 0;
  const expense = row?.expense ?? 0;
  const net = income - expense;
  return {
    month,
    income,
    expense,
    net,
    savingsRate: income > 0 ? Math.max(-1, Math.min(1, net / income)) : 0,
  } satisfies MonthSummary;
}

export async function getMonthlyTrend(months: number): Promise<MonthSummary[]> {
  const keys = lastNMonths(months);
  const out: MonthSummary[] = [];
  for (const m of keys) out.push(await getMonthSummary(m));
  return out;
}

export async function getCategoryTotals(
  type: "income" | "expense",
  month: string
): Promise<CategoryTotal[]> {
  return all<CategoryTotal>(
    `SELECT c.id AS categoryId, c.name, c.color, c.icon,
       COALESCE(SUM(t.amount),0) AS total, COUNT(t.id) AS count
     FROM categories c
     LEFT JOIN transactions t ON t.category_id = c.id AND t.type = ? AND substr(t.date,1,7) = ?
     WHERE c.type = ?
     GROUP BY c.id
     HAVING COALESCE(SUM(t.amount),0) > 0
     ORDER BY total DESC`,
    type,
    month,
    type
  );
}

// ---------------- Mutations ----------------

export interface TxnInput {
  type: "income" | "expense" | "transfer";
  amount: number;
  note: string;
  date: string;
  accountId: number;
  toAccountId?: number | null;
  categoryId?: number | null;
  memberId?: number | null;
}

export async function createTransaction(input: TxnInput, recurringId: number | null = null): Promise<number> {
  const res = await run(
    `INSERT INTO transactions (type, amount, note, date, account_id, to_account_id, category_id, member_id, recurring_id)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    input.type,
    input.amount,
    input.note || "",
    input.date,
    input.accountId,
    input.type === "transfer" ? input.toAccountId ?? null : null,
    input.type === "transfer" ? null : input.categoryId ?? null,
    input.memberId ?? null,
    recurringId
  );
  return res.lastInsertRowid;
}

export async function updateTransaction(id: number, input: TxnInput): Promise<void> {
  await run(
    `UPDATE transactions SET type=?, amount=?, note=?, date=?, account_id=?, to_account_id=?, category_id=?, member_id=?, updated_at=datetime('now')
     WHERE id = ?`,
    input.type,
    input.amount,
    input.note || "",
    input.date,
    input.accountId,
    input.type === "transfer" ? input.toAccountId ?? null : null,
    input.type === "transfer" ? null : input.categoryId ?? null,
    input.memberId ?? null,
    id
  );
}

export async function deleteTransaction(id: number): Promise<void> {
  await run("DELETE FROM transactions WHERE id = ?", id);
}

// ---------------- Dashboard ----------------

export async function getDashboard(): Promise<DashboardData> {
  const month = currentMonthKey();
  const [accounts, monthSummary, incomeByCategory, expenseByCategory, monthlyTrend, budgets, goals, recentTxns] =
    await Promise.all([
      getAccountsWithBalance(),
      getMonthSummary(month),
      getCategoryTotals("income", month),
      getCategoryTotals("expense", month),
      getMonthlyTrend(6),
      getBudgets(month),
      getGoals(),
      getTransactions({ limit: 8 }),
    ]);

  const totalBalance = accounts.reduce((s, a) => s + a.balance, 0);
  const budgetTotal = budgets.reduce((s, b) => s + b.amount, 0);
  const budgetSpent = budgets.reduce((s, b) => s + b.spent, 0);
  const goalsTotalSaved = goals.reduce((s, g) => s + g.savedAmount, 0);
  const goalsTotalTarget = goals.reduce((s, g) => s + g.targetAmount, 0);

  const { buildInsights } = await import("./insights");
  const insights = buildInsights({
    monthSummary,
    budgets,
    goals,
    expenseByCategory,
    incomeByCategory,
    accounts,
  });

  return {
    totalBalance,
    monthIncome: monthSummary.income,
    monthExpense: monthSummary.expense,
    monthNet: monthSummary.net,
    monthSavingsRate: monthSummary.savingsRate,
    budgetTotal,
    budgetSpent,
    goalCount: goals.filter((g) => !g.completedAt).length,
    goalsTotalSaved,
    goalsTotalTarget,
    topGoals: goals
      .filter((g) => !g.completedAt)
      .sort((a, b) => b.progress - a.progress)
      .slice(0, 4)
      .map((g) => ({ id: g.id, name: g.name, icon: g.icon, color: g.color, progress: g.progress })),
    recentTxns,
    incomeByCategory,
    expenseByCategory,
    monthlyTrend,
    accountBalances: accounts,
    insights,
  };
}

export async function getMemberTotals(
  month: string
): Promise<Array<{ memberId: number | null; name: string; color: string; total: number }>> {
  const rows = await all<{ member_id: number | null; name: string | null; color: string | null; total: number }>(
    `SELECT t.member_id, m.name AS name, m.color AS color, SUM(t.amount) AS total
     FROM transactions t LEFT JOIN members m ON m.id = t.member_id
     WHERE t.type = 'expense' AND substr(t.date, 1, 7) = ?
     GROUP BY t.member_id, m.name, m.color ORDER BY total DESC`,
    month
  );
  return rows.map((r) => ({
    memberId: r.member_id,
    name: r.name ?? "Whole family",
    color: r.color ?? "#64748b",
    total: Number(r.total ?? 0),
  }));
}
