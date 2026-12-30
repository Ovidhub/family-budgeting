// Domain types for the family budgeting app.

export type AccountType =
  | "cash"
  | "bank"
  | "mobile_money"
  | "savings"
  | "investment"
  | "other";

export type TxnType = "income" | "expense" | "transfer";

export type CategoryType = "income" | "expense";

export type Frequency = "weekly" | "monthly" | "yearly";

export interface Account {
  id: number;
  name: string;
  type: AccountType;
  institution: string;
  accountNumber: string;
  openingBalance: number;
  color: string;
  icon: string;
  createdAt: string;
}

export interface Category {
  id: number;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  isSystem: number; // 0 | 1
  createdAt: string;
}

export interface Member {
  id: number;
  name: string;
  role: string;
  color: string;
  createdAt: string;
}

export interface Transaction {
  id: number;
  type: TxnType;
  amount: number;
  note: string;
  date: string; // YYYY-MM-DD
  accountId: number;
  toAccountId: number | null;
  categoryId: number | null;
  memberId: number | null;
  recurringId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface Budget {
  id: number;
  categoryId: number;
  amount: number;
  month: string; // YYYY-MM
  createdAt: string;
}

export interface Goal {
  id: number;
  name: string;
  targetAmount: number;
  deadline: string | null; // YYYY-MM-DD
  color: string;
  icon: string;
  note: string;
  createdAt: string;
  completedAt: string | null;
}

export interface GoalContribution {
  id: number;
  goalId: number;
  amount: number;
  date: string;
  note: string;
  createdAt: string;
}

export interface Recurring {
  id: number;
  name: string;
  type: TxnType;
  amount: number;
  frequency: Frequency;
  nextDate: string;
  active: number; // 0 | 1
  lastPosted: string | null;
  accountId: number;
  toAccountId: number | null;
  categoryId: number | null;
  memberId: number | null;
  createdAt: string;
}

export interface Setting {
  key: string;
  value: string;
}

// ---------- View / aggregate types ----------

export interface TxnWithRelations extends Transaction {
  accountName: string;
  toAccountName: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  categoryIcon: string | null;
  memberName: string | null;
  memberColor: string | null;
}

export interface AccountWithBalance extends Account {
  balance: number;
  income: number;
  expense: number;
}

export interface CategoryTotal {
  categoryId: number;
  name: string;
  color: string;
  icon: string;
  total: number;
  count: number;
}

export interface BudgetWithCategory extends Budget {
  categoryName: string;
  categoryColor: string;
  categoryIcon: string;
  spent: number;
}

export interface GoalWithSaved extends Goal {
  savedAmount: number;
  progress: number; // 0..1
  contributionsCount: number;
  contributions: GoalContribution[];
}

export interface MonthSummary {
  month: string; // YYYY-MM
  income: number;
  expense: number;
  net: number;
  savingsRate: number; // 0..1
}

export interface DashboardData {
  totalBalance: number;
  monthIncome: number;
  monthExpense: number;
  monthNet: number;
  monthSavingsRate: number;
  budgetTotal: number;
  budgetSpent: number;
  goalCount: number;
  goalsTotalSaved: number;
  goalsTotalTarget: number;
  topGoals: Array<{ id: number; name: string; icon: string; color: string; progress: number }>;
  recentTxns: TxnWithRelations[];
  incomeByCategory: CategoryTotal[];
  expenseByCategory: CategoryTotal[];
  monthlyTrend: MonthSummary[];
  accountBalances: AccountWithBalance[];
  insights: Insight[];
}

export interface Insight {
  id: string;
  kind: "positive" | "warning" | "info";
  title: string;
  body: string;
}
