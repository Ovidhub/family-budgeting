"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run, transaction, get } from "./db";
import { createTransaction, updateTransaction, deleteTransaction, getSetting, setSetting } from "./queries";
import { processDueRecurring } from "./recurring";
import { seedDemoData, resetAllData, isSeeded } from "./seed";

const money = z.coerce.number().positive("Amount must be greater than zero");
const optionalMoney = z.coerce.number().nonnegative().optional();
const optionalStr = z.string().optional();
const optionalDate = z.string().nullable().optional();

function refresh() {
  revalidatePath("/", "layout");
}

function ok<T extends object = {}>(extra: T = {} as T) {
  return { ok: true as const, ...extra };
}
function fail(message: string) {
  return { ok: false as const, error: message };
}

// ---------------- Accounts ----------------

const accountSchema = z.object({
  id: z.coerce.number().optional(),
  name: z.string().min(1, "Name is required").max(80),
  type: z.string().min(1),
  institution: z.string().max(120).optional(),
  accountNumber: z.string().max(60).optional(),
  openingBalance: z.coerce.number().optional(),
  color: z.string().optional(),
  icon: z.string().optional(),
});

export async function saveAccount(input: unknown) {
  const parsed = accountSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  const d = parsed.data;
  if (d.id) {
    await run(
      `UPDATE accounts SET name=?, type=?, institution=?, account_number=?, opening_balance=?, color=?, icon=? WHERE id=?`,
      d.name,
      d.type,
      d.institution ?? "",
      d.accountNumber ?? "",
      d.openingBalance ?? 0,
      d.color ?? "#22a672",
      d.icon ?? "wallet",
      d.id
    );
  } else {
    await run(
      `INSERT INTO accounts (name, type, institution, account_number, opening_balance, color, icon)
       VALUES (?,?,?,?,?,?,?)`,
      d.name,
      d.type,
      d.institution ?? "",
      d.accountNumber ?? "",
      d.openingBalance ?? 0,
      d.color ?? "#22a672",
      d.icon ?? "wallet"
    );
  }
  refresh();
  return ok();
}

export async function removeAccount(id: number) {
  const row = await get<{ c: number }>(
    "SELECT COUNT(*) AS c FROM transactions WHERE account_id = ? OR to_account_id = ?",
    id,
    id
  );
  if (Number(row?.c ?? 0) > 0) {
    return fail(
      "This account has transactions. Delete or move its transactions first, or edit the account instead."
    );
  }
  await run("DELETE FROM accounts WHERE id = ?", id);
  refresh();
  return ok();
}

// ---------------- Categories ----------------

const categorySchema = z.object({
  id: z.coerce.number().optional(),
  name: z.string().min(1, "Name is required").max(60),
  type: z.enum(["income", "expense"]),
  icon: z.string().optional(),
  color: z.string().optional(),
});

export async function saveCategory(input: unknown) {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  const d = parsed.data;
  if (d.id) {
    await run("UPDATE categories SET name=?, type=?, icon=?, color=? WHERE id=?", d.name, d.type, d.icon ?? "tag", d.color ?? "#22a672", d.id);
  } else {
    await run(
      "INSERT INTO categories (name, type, icon, color, is_system) VALUES (?,?,?,?,0)",
      d.name,
      d.type,
      d.icon ?? "tag",
      d.color ?? "#22a672"
    );
  }
  refresh();
  return ok();
}

export async function removeCategory(id: number) {
  const inUse = await run("SELECT COUNT(*) AS c FROM transactions WHERE category_id = ?", id);
  // Unlink rather than block, so historical transactions stay intact.
  await run("UPDATE transactions SET category_id = NULL WHERE category_id = ?", id);
  await run("DELETE FROM categories WHERE id = ?", id);
  void inUse;
  refresh();
  return ok();
}

// ---------------- Members ----------------

const memberSchema = z.object({
  id: z.coerce.number().optional(),
  name: z.string().min(1, "Name is required").max(60),
  role: z.string().max(60).optional(),
  color: z.string().optional(),
});

export async function saveMember(input: unknown) {
  const parsed = memberSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  const d = parsed.data;
  if (d.id) {
    await run("UPDATE members SET name=?, role=?, color=? WHERE id=?", d.name, d.role ?? "Family member", d.color ?? "#22a672", d.id);
  } else {
    await run("INSERT INTO members (name, role, color) VALUES (?,?,?)", d.name, d.role ?? "Family member", d.color ?? "#22a672");
  }
  refresh();
  return ok();
}

export async function removeMember(id: number) {
  await run("UPDATE transactions SET member_id = NULL WHERE member_id = ?", id);
  await run("DELETE FROM members WHERE id = ?", id);
  refresh();
  return ok();
}

// ---------------- Transactions ----------------

const txnSchema = z.object({
  id: z.coerce.number().optional(),
  type: z.enum(["income", "expense", "transfer"]),
  amount: money,
  note: z.string().max(300).optional(),
  date: z.string().min(1, "Date is required"),
  accountId: z.coerce.number().min(1, "Account is required"),
  toAccountId: z.coerce.number().nullable().optional(),
  categoryId: z.coerce.number().nullable().optional(),
  memberId: z.coerce.number().nullable().optional(),
});

export async function saveTransaction(input: unknown) {
  const parsed = txnSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  const d = parsed.data;
  if (d.type === "transfer" && d.accountId === d.toAccountId) {
    return fail("Choose two different accounts for a transfer");
  }
  if (d.type === "transfer" && !d.toAccountId) {
    return fail("Choose a destination account for the transfer");
  }
  const payload = {
    type: d.type,
    amount: d.amount,
    note: d.note ?? "",
    date: d.date,
    accountId: d.accountId,
    toAccountId: d.toAccountId ?? null,
    categoryId: d.categoryId ?? null,
    memberId: d.memberId ?? null,
  };
  if (d.id) {
    await updateTransaction(d.id, payload);
  } else {
    await createTransaction(payload);
  }
  refresh();
  return ok();
}

export async function removeTransaction(id: number) {
  await deleteTransaction(id);
  refresh();
  return ok();
}

// ---------------- Budgets ----------------

const budgetSchema = z.object({
  categoryId: z.coerce.number().min(1, "Category is required"),
  amount: money,
  month: z.string().min(7),
});

export async function saveBudget(input: unknown) {
  const parsed = budgetSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  const d = parsed.data;
  await run(
    `INSERT INTO budgets (category_id, amount, month) VALUES (?,?,?)
     ON CONFLICT(category_id, month) DO UPDATE SET amount = excluded.amount`,
    d.categoryId,
    d.amount,
    d.month
  );
  refresh();
  return ok();
}

export async function removeBudget(categoryId: number, month: string) {
  await run("DELETE FROM budgets WHERE category_id = ? AND month = ?", categoryId, month);
  refresh();
  return ok();
}

export async function copyBudgets(fromMonth: string, toMonth: string) {
  if (!/^\d{4}-\d{2}$/.test(fromMonth) || !/^\d{4}-\d{2}$/.test(toMonth)) {
    return fail("Invalid month");
  }
  await run(
    `INSERT INTO budgets (category_id, amount, month)
     SELECT category_id, amount, ? FROM budgets WHERE month = ?
     ON CONFLICT(category_id, month) DO UPDATE SET amount = excluded.amount`,
    toMonth,
    fromMonth
  );
  refresh();
  return ok();
}

// ---------------- Goals ----------------

const goalSchema = z.object({
  id: z.coerce.number().optional(),
  name: z.string().min(1, "Name is required").max(80),
  targetAmount: money,
  deadline: optionalDate,
  color: z.string().optional(),
  icon: z.string().optional(),
  note: z.string().max(300).optional(),
});

export async function saveGoal(input: unknown) {
  const parsed = goalSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  const d = parsed.data;
  if (d.id) {
    await run(
      "UPDATE goals SET name=?, target_amount=?, deadline=?, color=?, icon=?, note=? WHERE id=?",
      d.name,
      d.targetAmount,
      d.deadline ?? null,
      d.color ?? "#22a672",
      d.icon ?? "target",
      d.note ?? "",
      d.id
    );
  } else {
    await run(
      "INSERT INTO goals (name, target_amount, deadline, color, icon, note) VALUES (?,?,?,?,?,?)",
      d.name,
      d.targetAmount,
      d.deadline ?? null,
      d.color ?? "#22a672",
      d.icon ?? "target",
      d.note ?? ""
    );
  }
  refresh();
  return ok();
}

export async function removeGoal(id: number) {
  await run("DELETE FROM goals WHERE id = ?", id);
  refresh();
  return ok();
}

const contributionSchema = z.object({
  goalId: z.coerce.number().min(1),
  amount: money,
  date: z.string().min(1),
  note: z.string().max(200).optional(),
});

export async function addContribution(input: unknown) {
  const parsed = contributionSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  const d = parsed.data;
  await run(
    "INSERT INTO goal_contributions (goal_id, amount, date, note) VALUES (?,?,?,?)",
    d.goalId,
    d.amount,
    d.date,
    d.note ?? ""
  );
  await maybeCompleteGoal(d.goalId);
  refresh();
  return ok();
}

export async function removeContribution(id: number, goalId: number) {
  await run("DELETE FROM goal_contributions WHERE id = ?", id);
  await run("UPDATE goals SET completed_at = NULL WHERE id = ?", goalId);
  refresh();
  return ok();
}

async function maybeCompleteGoal(goalId: number) {
  const goal = await run("SELECT 1 FROM goals WHERE id = ?", goalId);
  void goal;
  const row = await (await import("./queries")).getGoal(goalId);
  if (row && row.savedAmount >= row.targetAmount && !row.completedAt) {
    await run("UPDATE goals SET completed_at = datetime('now') WHERE id = ?", goalId);
  }
}

// ---------------- Recurring ----------------

const recurringSchema = z.object({
  id: z.coerce.number().optional(),
  name: z.string().min(1, "Name is required").max(80),
  type: z.enum(["income", "expense", "transfer"]),
  amount: money,
  frequency: z.enum(["weekly", "monthly", "yearly"]),
  nextDate: z.string().min(1, "Start date is required"),
  active: z.boolean().optional(),
  accountId: z.coerce.number().min(1),
  toAccountId: z.coerce.number().nullable().optional(),
  categoryId: z.coerce.number().nullable().optional(),
  memberId: z.coerce.number().nullable().optional(),
});

export async function saveRecurring(input: unknown) {
  const parsed = recurringSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  const d = parsed.data;
  if (d.type === "transfer" && !d.toAccountId) return fail("Choose a destination account for the transfer");
  if (d.id) {
    await run(
      `UPDATE recurring SET name=?, type=?, amount=?, frequency=?, next_date=?, active=?, account_id=?, to_account_id=?, category_id=?, member_id=? WHERE id=?`,
      d.name,
      d.type,
      d.amount,
      d.frequency,
      d.nextDate,
      d.active ? 1 : 0,
      d.accountId,
      d.type === "transfer" ? d.toAccountId ?? null : null,
      d.type === "transfer" ? null : d.categoryId ?? null,
      d.memberId ?? null,
      d.id
    );
  } else {
    await run(
      `INSERT INTO recurring (name, type, amount, frequency, next_date, active, account_id, to_account_id, category_id, member_id)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      d.name,
      d.type,
      d.amount,
      d.frequency,
      d.nextDate,
      d.active === false ? 0 : 1,
      d.accountId,
      d.type === "transfer" ? d.toAccountId ?? null : null,
      d.type === "transfer" ? null : d.categoryId ?? null,
      d.memberId ?? null
    );
  }
  refresh();
  return ok();
}

export async function toggleRecurring(id: number, active: boolean) {
  await run("UPDATE recurring SET active = ? WHERE id = ?", active ? 1 : 0, id);
  refresh();
  return ok();
}

export async function removeRecurring(id: number) {
  await run("UPDATE transactions SET recurring_id = NULL WHERE recurring_id = ?", id);
  await run("DELETE FROM recurring WHERE id = ?", id);
  refresh();
  return ok();
}

// ---------------- Settings / data ----------------

const settingsSchema = z.object({
  currency: z.string().min(3).max(3).optional(),
  familyName: z.string().max(80).optional(),
  monthlyIncomeTarget: optionalMoney,
  savingsTarget: optionalMoney,
});

export async function saveSettings(input: unknown) {
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  const d = parsed.data;
  if (d.currency) await setSetting("currency", d.currency.toUpperCase());
  if (d.familyName !== undefined) await setSetting("familyName", d.familyName);
  if (d.monthlyIncomeTarget !== undefined) await setSetting("monthlyIncomeTarget", String(d.monthlyIncomeTarget));
  if (d.savingsTarget !== undefined) await setSetting("savingsTarget", String(d.savingsTarget));
  refresh();
  return ok();
}

export async function runRecurringNow() {
  const posted = await processDueRecurring();
  if (posted > 0) refresh();
  return ok({ posted });
}

export async function seedDemo() {
  if (await isSeeded()) return fail("Data already exists. Reset first to load demo data.");
  await seedDemoData();
  refresh();
  return ok();
}

export async function resetData() {
  await resetAllData();
  refresh();
  return ok();
}

export async function getCurrencyCode(): Promise<string> {
  return getSetting("currency", "NGN");
}

export type ActionResult = { ok: true } | { ok: false; error: string };
