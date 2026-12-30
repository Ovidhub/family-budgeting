import { getAccountsWithBalance, getCategories, getMembers, getRecurring, getSetting } from "@/lib/queries";
import { RecurringView } from "./recurring-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Recurring" };

export default async function RecurringPage() {
  const [items, accounts, categories, members, currency] = await Promise.all([
    getRecurring(),
    getAccountsWithBalance(),
    getCategories(),
    getMembers(),
    getSetting("currency", "NGN"),
  ]);

  return (
    <RecurringView
      items={items}
      accounts={accounts.map((a) => ({ id: a.id, name: a.name, color: a.color, icon: a.icon }))}
      categories={categories.map((c) => ({ id: c.id, name: c.name, type: c.type, icon: c.icon, color: c.color }))}
      members={members.map((m) => ({ id: m.id, name: m.name, color: m.color }))}
      currency={currency}
    />
  );
}
