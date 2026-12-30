import { getAccountsWithBalance, getSetting } from "@/lib/queries";
import { AccountsView } from "./accounts-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Accounts" };

export default async function AccountsPage() {
  const [accounts, currency] = await Promise.all([getAccountsWithBalance(), getSetting("currency", "NGN")]);
  return <AccountsView accounts={accounts} currency={currency} />;
}
