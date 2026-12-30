import { getCategories, getMembers, getSettings } from "@/lib/queries";
import { SettingsView } from "./settings-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const [settings, members, categories] = await Promise.all([getSettings(), getMembers(), getCategories()]);
  return <SettingsView settings={settings} members={members} categories={categories} />;
}
