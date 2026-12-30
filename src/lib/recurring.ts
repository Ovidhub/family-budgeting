import { addWeeks, addMonths, addYears, parseISO, format, isValid } from "date-fns";
import { all, run, transaction } from "./db";
import type { Recurring } from "./types";

export function nextDateAfter(date: string, frequency: Recurring["frequency"]): string {
  const d = parseISO(date);
  const base = isValid(d) ? d : new Date();
  const next =
    frequency === "weekly"
      ? addWeeks(base, 1)
      : frequency === "yearly"
      ? addYears(base, 1)
      : addMonths(base, 1);
  return format(next, "yyyy-MM-dd");
}

/**
 * Posts any recurring transactions whose next_date is due (today or earlier),
 * then advances their schedule. Safe to call frequently; idempotent.
 */
export async function processDueRecurring(today = new Date()): Promise<number> {
  const todayKey = format(today, "yyyy-MM-dd");
  const due = await all<Recurring>(
    "SELECT * FROM recurring WHERE active = 1 AND next_date <= ? ORDER BY next_date ASC",
    todayKey
  );
  if (due.length === 0) return 0;

  let posted = 0;
  for (const r of due) {
    await transaction(async () => {
      await run(
        `INSERT INTO transactions (type, amount, note, date, account_id, to_account_id, category_id, member_id, recurring_id)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        r.type,
        r.amount,
        r.name,
        r.nextDate,
        r.accountId,
        r.type === "transfer" ? r.toAccountId ?? null : null,
        r.type === "transfer" ? null : r.categoryId ?? null,
        r.memberId ?? null,
        r.id
      );

      // Advance until the next date is strictly in the future (catch up safely).
      let next = r.nextDate;
      let guard = 0;
      while (next <= todayKey && guard < 120) {
        next = nextDateAfter(next, r.frequency);
        guard += 1;
      }
      await run("UPDATE recurring SET last_posted = ?, next_date = ? WHERE id = ?", r.nextDate, next, r.id);
      posted += 1;
    });
  }
  return posted;
}
