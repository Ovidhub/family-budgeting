import { format, subDays, subMonths } from "date-fns";
import { run, getDb, transaction } from "./db";
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from "./constants";

export async function isSeeded(): Promise<boolean> {
  const conn = await getDb();
  const row = conn.prepare("SELECT COUNT(*) AS c FROM accounts").get() as { c: number };
  return Number(row.c) > 0;
}

export async function resetAllData(): Promise<void> {
  await transaction(async () => {
    for (const t of [
      "goal_contributions",
      "goals",
      "budgets",
      "transactions",
      "recurring",
      "categories",
      "members",
      "accounts",
    ]) {
      await run(`DELETE FROM ${t}`);
    }
    await run("DELETE FROM sqlite_sequence WHERE name IN ('accounts','categories','members','transactions','budgets','goals','goal_contributions','recurring')");
  });
}

interface CatRef {
  id: number;
  name: string;
}

async function ensureCategories(): Promise<{ expense: CatRef[]; income: CatRef[] }> {
  const expense: CatRef[] = [];
  const income: CatRef[] = [];
  for (const c of DEFAULT_EXPENSE_CATEGORIES) {
    await run(
      "INSERT INTO categories (name, type, icon, color, is_system) VALUES (?,?,?,?,1)",
      c.name,
      "expense",
      c.icon,
      c.color
    );
    const row = await (await import("./db")).get<{ id: number }>("SELECT id FROM categories WHERE name=? AND type='expense'", c.name);
    expense.push({ id: row!.id, name: c.name });
  }
  for (const c of DEFAULT_INCOME_CATEGORIES) {
    await run(
      "INSERT INTO categories (name, type, icon, color, is_system) VALUES (?,?,?,?,1)",
      c.name,
      "income",
      c.icon,
      c.color
    );
    const row = await (await import("./db")).get<{ id: number }>("SELECT id FROM categories WHERE name=? AND type='income'", c.name);
    income.push({ id: row!.id, name: c.name });
  }
  return { expense, income };
}

const byName = (list: CatRef[], name: string) => list.find((c) => c.name === name)!;

export async function seedDemoData(): Promise<void> {
  const now = new Date();

  // Accounts
  const accounts = [
    { name: "GTBank Current", type: "bank", institution: "Guaranty Trust Bank", number: "0123456789", opening: 250000, color: "#0ea5e9", icon: "landmark" },
    { name: "Access Savings", type: "bank", institution: "Access Bank", number: "9876543210", opening: 800000, color: "#f59e0b", icon: "piggy-bank" },
    { name: "Opay Wallet", type: "mobile_money", institution: "Opay", number: "0801 234 5678", opening: 45000, color: "#8b5cf6", icon: "smartphone" },
    { name: "Home Cash", type: "cash", institution: "", number: "", opening: 30000, color: "#22a672", icon: "banknote" },
  ];
  const accIds: number[] = [];
  for (const a of accounts) {
    const r = await run(
      "INSERT INTO accounts (name, type, institution, account_number, opening_balance, color, icon) VALUES (?,?,?,?,?,?,?)",
      a.name, a.type, a.institution, a.number, a.opening, a.color, a.icon
    );
    accIds.push(r.lastInsertRowid);
  }
  const [gt, access, opay, cash] = accIds;

  // Members
  const members = [
    { name: "Emeka", role: "Father · Main earner", color: "#0ea5e9" },
    { name: "Ada", role: "Mother · Business", color: "#ec4899" },
    { name: "Chidi", role: "Son · Student", color: "#8b5cf6" },
    { name: "Amara", role: "Daughter · Pupil", color: "#22a672" },
  ];
  const memIds: number[] = [];
  for (const m of members) {
    const r = await run("INSERT INTO members (name, role, color) VALUES (?,?,?)", m.name, m.role, m.color);
    memIds.push(r.lastInsertRowid);
  }
  const [emeka, ada, chidi, amara] = memIds;

  const { expense, income } = await ensureCategories();
  const cat = (name: string) => byName(expense, name).id;
  const incCat = (name: string) => byName(income, name).id;

  const insertTxn = async (
    type: "income" | "expense" | "transfer",
    amount: number,
    date: Date,
    accountId: number,
    categoryId: number | null,
    memberId: number | null,
    note: string,
    toAccountId: number | null = null
  ) => {
    await run(
      `INSERT INTO transactions (type, amount, note, date, account_id, to_account_id, category_id, member_id)
       VALUES (?,?,?,?,?,?,?,?)`,
      type, amount, note, format(date, "yyyy-MM-dd"), accountId, toAccountId, categoryId, memberId
    );
  };

  // Four months of history.
  for (let m = 4; m >= 0; m--) {
    const base = subMonths(now, m);
    const first = new Date(base.getFullYear(), base.getMonth(), 1);
    const daysInMonth = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    const last = new Date(base.getFullYear(), base.getMonth(), daysInMonth);

    // Salary
    await insertTxn("income", 620000, first, gt, incCat("Salary"), emeka, "Monthly salary — Nigeria Ltd");
    // Business profit
    await insertTxn("income", 185000, new Date(base.getFullYear(), base.getMonth(), 8), opay, incCat("Business / Trade"), ada, "Provision store weekly returns");
    await insertTxn("income", 120000, new Date(base.getFullYear(), base.getMonth(), 22), opay, incCat("Business / Trade"), ada, "Sales — month end");

    // Rent
    await insertTxn("expense", 180000, first, gt, cat("Housing / Rent"), emeka, "House rent");

    // Weekly cash withdrawal for day-to-day spending
    for (let w = 0; w < 4; w++) {
      const d = new Date(base.getFullYear(), base.getMonth(), Math.min(4 + w * 7, daysInMonth));
      await insertTxn("transfer", 20000, d, gt, null, ada, "Cash withdrawal", cash);
    }

    // Utilities & data
    await insertTxn("expense", 28000, new Date(base.getFullYear(), base.getMonth(), 5), opay, cat("Utilities"), ada, "NEPA / light bill");
    await insertTxn("expense", 15500, new Date(base.getFullYear(), base.getMonth(), 6), opay, cat("Data & Airtime"), chidi, "MTN data + airtime");
    await insertTxn("expense", 12000, new Date(base.getFullYear(), base.getMonth(), 20), opay, cat("Data & Airtime"), amara, "Glo data bundle");

    // Groceries across the month
    for (let w = 0; w < 4; w++) {
      const d = new Date(base.getFullYear(), base.getMonth(), Math.min(3 + w * 7, daysInMonth));
      await insertTxn("expense", 26000 + Math.round(Math.random() * 9000), d, gt, cat("Groceries"), ada, "Weekly market run");
    }

    // Transport
    for (let w = 0; w < 4; w++) {
      const d = new Date(base.getFullYear(), base.getMonth(), Math.min(2 + w * 7, daysInMonth));
      await insertTxn("expense", 4500 + Math.round(Math.random() * 3000), d, cash, cat("Transport"), chidi, "Fuel + bus fare");
    }

    // Feeding out
    await insertTxn("expense", 18000, new Date(base.getFullYear(), base.getMonth(), 12), cash, cat("Feeding / Food"), ada, "Eating out — family treat");

    // Health
    if (m % 2 === 1) {
      await insertTxn("expense", 22000, new Date(base.getFullYear(), base.getMonth(), 15), opay, cat("Health"), amara, "Pharmacy + checkup");
    }

    // Education
    if (m === 1 || m === 3) {
      await insertTxn("expense", 95000, new Date(base.getFullYear(), base.getMonth(), 10), gt, cat("Education"), emeka, "School fees + books");
    }

    // Church / giving
    await insertTxn("expense", 20000, new Date(base.getFullYear(), base.getMonth(), 7), gt, cat("Church / Giving"), emeka, "Tithe & offering");

    // Family & friends
    await insertTxn("expense", 15000, new Date(base.getFullYear(), base.getMonth(), 18), cash, cat("Family & Friends"), ada, "Support for aunty");

    // Savings transfer to Access
    await insertTxn("transfer", 150000, new Date(base.getFullYear(), base.getMonth(), 2), gt, null, emeka, "Monthly savings transfer", access);

    // Entertainment
    await insertTxn("expense", 9000, new Date(base.getFullYear(), base.getMonth(), 25), cash, cat("Entertainment"), chidi, "Streaming + games");

    // Misc
    await insertTxn("expense", 7500, last, cash, cat("Miscellaneous"), ada, "Household bits");

    // Business expense
    await insertTxn("expense", 88000, new Date(base.getFullYear(), base.getMonth(), 14), opay, cat("Business Expenses"), ada, "Restock provisions");
  }

  // Recurring — scheduled in the future so they don't duplicate what's already seeded
  const nextMonthFirst = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const nextMonthSecond = new Date(now.getFullYear(), now.getMonth() + 1, 2);
  const nextWeek = new Date(now.getTime() + 7 * 86400000);
  await run(
    `INSERT INTO recurring (name, type, amount, frequency, next_date, active, account_id, to_account_id, category_id, member_id)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    "Monthly salary", "income", 620000, "monthly", format(nextMonthFirst, "yyyy-MM-dd"), 1, gt, null, incCat("Salary"), emeka
  );
  await run(
    `INSERT INTO recurring (name, type, amount, frequency, next_date, active, account_id, to_account_id, category_id, member_id)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    "Weekly groceries", "expense", 32000, "weekly", format(nextWeek, "yyyy-MM-dd"), 1, gt, null, cat("Groceries"), ada
  );
  await run(
    `INSERT INTO recurring (name, type, amount, frequency, next_date, active, account_id, to_account_id, category_id, member_id)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    "Savings transfer", "transfer", 150000, "monthly", format(nextMonthSecond, "yyyy-MM-dd"), 1, gt, access, null, emeka
  );

  // Budgets for the current month
  const month = format(now, "yyyy-MM");
  const budgets: Array<[string, number]> = [
    ["Groceries", 120000],
    ["Feeding / Food", 40000],
    ["Transport", 40000],
    ["Housing / Rent", 180000],
    ["Utilities", 35000],
    ["Data & Airtime", 30000],
    ["Health", 40000],
    ["Education", 100000],
    ["Church / Giving", 25000],
    ["Family & Friends", 25000],
    ["Entertainment", 20000],
    ["Savings & Investment", 150000],
  ];
  for (const [name, amount] of budgets) {
    await run(
      `INSERT INTO budgets (category_id, amount, month) VALUES (?,?,?)
       ON CONFLICT(category_id, month) DO UPDATE SET amount = excluded.amount`,
      cat(name), amount, month
    );
  }

  // Goals
  const goals: Array<{ name: string; target: number; saved: number; deadline: Date | null; color: string; icon: string; note: string }> = [
    { name: "Emergency Fund", target: 500000, saved: 275000, deadline: null, color: "#0ea5e9", icon: "shield", note: "3–6 months of essential expenses" },
    { name: "Children's School Fees", target: 400000, saved: 180000, deadline: new Date(now.getFullYear(), now.getMonth() + 2, 15), color: "#8b5cf6", icon: "graduation-cap", note: "Next term, both children" },
    { name: "Family Vacation", target: 800000, saved: 120000, deadline: new Date(now.getFullYear(), now.getMonth() + 6, 1), color: "#f59e0b", icon: "plane", note: "December trip to Ghana" },
    { name: "New Car", target: 9000000, saved: 900000, deadline: new Date(now.getFullYear(), now.getMonth() + 18, 1), color: "#22a672", icon: "car", note: "Tokunbo car replacement" },
    { name: "House Project", target: 15000000, saved: 1200000, deadline: null, color: "#ef4444", icon: "home", note: "Build the family house in Asaba" },
  ];
  for (const g of goals) {
    const r = await run(
      "INSERT INTO goals (name, target_amount, deadline, color, icon, note) VALUES (?,?,?,?,?,?)",
      g.name, g.target, g.deadline ? format(g.deadline, "yyyy-MM-dd") : null, g.color, g.icon, g.note
    );
    if (g.saved > 0) {
      // Spread contributions across recent months.
      const chunks = 4;
      const part = Math.round(g.saved / chunks);
      for (let i = 1; i <= chunks; i++) {
        await run(
          "INSERT INTO goal_contributions (goal_id, amount, date, note) VALUES (?,?,?,?)",
          r.lastInsertRowid, i === chunks ? g.saved - part * (chunks - 1) : part, format(subDays(now, i * 28), "yyyy-MM-dd"), "Auto contribution"
        );
      }
    }
  }

  // Settings
  await run("INSERT INTO settings (key, value) VALUES ('currency','NGN') ON CONFLICT(key) DO NOTHING");
  await run("INSERT INTO settings (key, value) VALUES ('familyName','The Okonkwo Family') ON CONFLICT(key) DO NOTHING");
}
