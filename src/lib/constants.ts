// Shared constants: icons, colors, category and account definitions.

export const COLOR_PALETTE = [
  "#22a672", // brand green
  "#0ea5e9", // sky
  "#8b5cf6", // violet
  "#f59e0b", // amber
  "#ef4444", // red
  "#ec4899", // pink
  "#14b8a6", // teal
  "#6366f1", // indigo
  "#84cc16", // lime
  "#f97316", // orange
  "#64748b", // slate
  "#eab308", // yellow
];

export const MEMBER_COLORS = [
  "#22a672",
  "#0ea5e9",
  "#8b5cf6",
  "#f59e0b",
  "#ef4444",
  "#ec4899",
  "#14b8a6",
  "#6366f1",
];

export interface AccountTypeDef {
  value: string;
  label: string;
  icon: string;
}

export const ACCOUNT_TYPES: AccountTypeDef[] = [
  { value: "cash", label: "Cash", icon: "banknote" },
  { value: "bank", label: "Bank account", icon: "landmark" },
  { value: "mobile_money", label: "Mobile money", icon: "smartphone" },
  { value: "savings", label: "Savings pot", icon: "piggy-bank" },
  { value: "investment", label: "Investment", icon: "trending-up" },
  { value: "other", label: "Other", icon: "wallet" },
];

export const ACCOUNT_TYPE_MAP: Record<string, AccountTypeDef> = Object.fromEntries(
  ACCOUNT_TYPES.map((t) => [t.value, t])
);

export interface CategoryDef {
  name: string;
  icon: string;
  color: string;
}

export const DEFAULT_EXPENSE_CATEGORIES: CategoryDef[] = [
  { name: "Groceries", icon: "shopping-cart", color: "#22a672" },
  { name: "Feeding / Food", icon: "utensils", color: "#f97316" },
  { name: "Business Expenses", icon: "store", color: "#0d9488" },
  { name: "Transport", icon: "bus", color: "#0ea5e9" },
  { name: "Housing / Rent", icon: "home", color: "#8b5cf6" },
  { name: "Utilities", icon: "zap", color: "#f59e0b" },
  { name: "Data & Airtime", icon: "wifi", color: "#14b8a6" },
  { name: "Health", icon: "heart-pulse", color: "#ef4444" },
  { name: "Education", icon: "graduation-cap", color: "#6366f1" },
  { name: "Clothing", icon: "shirt", color: "#ec4899" },
  { name: "Family & Friends", icon: "users", color: "#84cc16" },
  { name: "Church / Giving", icon: "hand-coins", color: "#eab308" },
  { name: "Savings & Investment", icon: "piggy-bank", color: "#10b981" },
  { name: "Debt Repayment", icon: "credit-card", color: "#f43f5e" },
  { name: "Personal Care", icon: "sparkles", color: "#a855f7" },
  { name: "Entertainment", icon: "gamepad-2", color: "#06b6d4" },
  { name: "Fuel / Gas", icon: "fuel", color: "#78716c" },
  { name: "Baby & Kids", icon: "baby", color: "#f472b6" },
  { name: "Travel", icon: "plane", color: "#38bdf8" },
  { name: "Insurance", icon: "shield", color: "#64748b" },
  { name: "Miscellaneous", icon: "tag", color: "#94a3b8" },
];

export const DEFAULT_INCOME_CATEGORIES: CategoryDef[] = [
  { name: "Salary", icon: "briefcase", color: "#22a672" },
  { name: "Business / Trade", icon: "store", color: "#0ea5e9" },
  { name: "Freelance / Side hustle", icon: "laptop", color: "#8b5cf6" },
  { name: "Farm / Agriculture", icon: "wheat", color: "#84cc16" },
  { name: "Rental Income", icon: "building-2", color: "#f59e0b" },
  { name: "Interest / Dividends", icon: "percent", color: "#14b8a6" },
  { name: "Gifts Received", icon: "gift", color: "#ec4899" },
  { name: "Bonus", icon: "trophy", color: "#eab308" },
  { name: "Refund", icon: "rotate-ccw", color: "#64748b" },
  { name: "Other Income", icon: "plus-circle", color: "#94a3b8" },
];

export const GOAL_ICONS = [
  "target",
  "home",
  "car",
  "plane",
  "graduation-cap",
  "baby",
  "gift",
  "shield",
  "piggy-bank",
  "laptop",
  "phone",
  "heart",
  "umbrella",
  "trophy",
  "rocket",
  "landmark",
];

export const DEFAULT_CURRENCY = "NGN";

export const FREQUENCY_LABELS: Record<string, string> = {
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
};

export const TXN_TYPE_LABELS: Record<string, string> = {
  income: "Income",
  expense: "Expense",
  transfer: "Transfer",
};
