import { getAccountsWithBalance, getCategories, getMembers, getSetting, getTransactions } from "@/lib/queries";
import { currentMonthKey } from "@/lib/format";
import { TransactionsView } from "./transactions-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Transactions" };

function num(v: string | undefined): number | undefined {
  if (!v) return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined };
}) {
  const sp = (k: string) => (Array.isArray(searchParams[k]) ? searchParams[k]?.[0] : searchParams[k]) as string | undefined;

  const type = sp("type");
  const accountId = num(sp("account"));
  const categoryId = num(sp("category"));
  const memberId = num(sp("member"));
  const month = sp("month");
  const q = sp("q") ?? "";

  const [txns, accounts, categories, members, currency] = await Promise.all([
    getTransactions({
      type: type === "income" || type === "expense" || type === "transfer" ? type : undefined,
      accountId,
      categoryId,
      memberId,
      month,
      search: q || undefined,
      limit: 300,
    }),
    getAccountsWithBalance(),
    getCategories(),
    getMembers(),
    getSetting("currency", "NGN"),
  ]);

  return (
    <TransactionsView
      txns={txns}
      accounts={accounts.map((a) => ({ id: a.id, name: a.name, color: a.color, icon: a.icon }))}
      categories={categories.map((c) => ({ id: c.id, name: c.name, type: c.type, icon: c.icon, color: c.color }))}
      members={members.map((m) => ({ id: m.id, name: m.name, color: m.color }))}
      currency={currency}
      filters={{
        month: month ?? "",
        type: type ?? "",
        account: accountId ? String(accountId) : "",
        category: categoryId ? String(categoryId) : "",
        member: memberId ? String(memberId) : "",
        q,
      }}
      defaultMonth={currentMonthKey()}
    />
  );
}
