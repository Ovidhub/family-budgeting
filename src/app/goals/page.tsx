import { getGoals, getSetting } from "@/lib/queries";
import { GoalsView } from "./goals-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Goals & Savings" };

export default async function GoalsPage() {
  const [goals, currency] = await Promise.all([getGoals(), getSetting("currency", "NGN")]);
  return <GoalsView goals={goals} currency={currency} />;
}
