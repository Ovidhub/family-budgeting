/**
 * CLI seeding: `npm run db:seed` (add `-- --reset` to clear existing data first).
 * Run with NODE_OPTIONS=--experimental-sqlite which the db:seed script sets.
 */
import { isSeeded, resetAllData, seedDemoData } from "./seed";
import { processDueRecurring } from "./recurring";

async function main() {
  const args = process.argv.slice(2);
  const reset = args.includes("--reset");

  if (reset) {
    await resetAllData();
    console.log("✓ Cleared all existing data");
  }

  if (await isSeeded()) {
    console.log("• Database already has data; nothing to seed. Use `npm run db:seed -- --reset` to start over.");
  } else {
    await seedDemoData();
    console.log("✓ Seeded demo family, accounts, 5 months of transactions, budgets, goals and recurring plans");
  }

  const posted = await processDueRecurring();
  if (posted > 0) console.log(`✓ Posted ${posted} due recurring transaction(s)`);
  console.log("Done.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
