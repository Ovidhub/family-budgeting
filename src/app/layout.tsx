import type { Metadata, Viewport } from "next";
import { getAccountsWithBalance, getCategories, getMembers, getSetting } from "@/lib/queries";
import { ensureDemoData } from "@/lib/bootstrap";
import { RecurringRunner } from "@/components/recurring-runner";
import { Shell } from "@/components/shell";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Family Budget",
    template: "%s · Family Budget",
  },
  description: "Track income, expenses, budgets, savings goals and recurring payments for your family.",
};

export const viewport: Viewport = {
  themeColor: "#0b1220",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await ensureDemoData();

  const [accounts, categories, members, familyName, currency] = await Promise.all([
    getAccountsWithBalance(),
    getCategories(),
    getMembers(),
    getSetting("familyName", "Family Budget"),
    getSetting("currency", "NGN"),
  ]);

  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Shell
          familyName={familyName}
          currency={currency}
          accounts={accounts.map((a) => ({ id: a.id, name: a.name, type: a.type, color: a.color, icon: a.icon }))}
          categories={categories.map((c) => ({ id: c.id, name: c.name, type: c.type, icon: c.icon, color: c.color }))}
          members={members.map((m) => ({ id: m.id, name: m.name, color: m.color }))}
        >
          {children}
        </Shell>
        <RecurringRunner />
      </body>
    </html>
  );
}
