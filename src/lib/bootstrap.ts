import { IS_PG, run, transaction } from "./db";
import { isSeeded, seedDemoData } from "./seed";
import { processDueRecurring } from "./recurring";

let seedPromise: Promise<void> | null = null;

/**
 * On serverless deployments (or when AUTODEMO=1) a fresh database is filled with
 * the demo family once, so the site is never empty. In Postgres mode the check
 * and the seeding run inside one transaction guarded by an advisory lock, so
 * concurrent cold starts can never seed twice.
 * Local development stays untouched: an empty DB remains empty until you run
 * `npm run db:seed` or use Settings → Load demo data.
 */
export function ensureDemoData(): Promise<void> {
  if (process.env.VERCEL !== "1" && process.env.AUTODEMO !== "1") return Promise.resolve();
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        if (IS_PG) {
          await transaction(async () => {
            await run("SELECT pg_advisory_xact_lock(727201)");
            if (!(await isSeeded())) {
              await seedDemoData();
              console.log("[bootstrap] demo data seeded into fresh database");
            }
          });
        } else {
          if (!(await isSeeded())) {
            await seedDemoData();
            console.log("[bootstrap] demo data seeded into fresh database");
          }
        }
        await processDueRecurring();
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
