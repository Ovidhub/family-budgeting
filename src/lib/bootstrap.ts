import { get } from "./db";
import { seedDemoData } from "./seed";
import { processDueRecurring } from "./recurring";

let seedPromise: Promise<void> | null = null;

/**
 * On serverless deployments (or when AUTODEMO=1) a fresh database is filled with
 * the demo family once per server instance, so the site is never empty.
 * Local development stays untouched: an empty DB remains empty until you run
 * `npm run db:seed` or use Settings → Load demo data.
 */
export function ensureDemoData(): Promise<void> {
  if (process.env.VERCEL !== "1" && process.env.AUTODEMO !== "1") return Promise.resolve();
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        const row = await get<{ c: number }>("SELECT COUNT(*) AS c FROM accounts");
        if (Number(row?.c ?? 0) === 0) {
          await seedDemoData();
          await processDueRecurring();
          console.log("[bootstrap] demo data seeded into fresh database");
        }
      } catch (err) {
        seedPromise = null; // allow a retry on the next request
        throw err;
      }
    })().catch((err) => {
      console.error("[bootstrap] demo seeding failed", err);
    });
  }
  return seedPromise;
}
