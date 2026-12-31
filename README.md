# Family Budget 🏦

A complete, self-contained family budgeting app: track income and expenses, plan monthly
budgets, save towards projects and goals, automate recurring payments, and understand your
money with reports and smart insights.

Built with **Next.js (App Router) · TypeScript · Tailwind CSS · Recharts**, storing data in
a local **SQLite** database via Node's built-in `node:sqlite` module — no external database
or native dependencies required.

## Features

- **Dashboard** — total balance, monthly income/spending/net, savings rate, income-vs-spending
  chart, budget usage, expense breakdown, goal progress and friendly rule-based insights.
- **Transactions** — income, expenses and transfers between accounts, with filters (month,
  type, account, category, member, text search), inline edit/delete and CSV export.
- **Budgets** — monthly category budgets with progress bars, over-budget warnings,
  "copy previous month", suggested categories and planned-vs-income comparison.
- **Goals & savings** — savings goals for projects (school fees, house, car, emergency fund…)
  with icons, colours, deadlines, per-month "needed to finish" maths, contribution history
  and completed-goal celebrations.
- **Accounts** — bank accounts, mobile money, cash boxes, savings pots and investments with
  computed balances and opening balances.
- **Reports** — 6-month trends, net-savings area chart, income & spending donuts per category,
  spending-by-family-member breakdown and biggest expenses.
- **Recurring transactions** — weekly/monthly/yearly automation (e.g. salary, rent, savings
  transfer) that posts due transactions automatically and can be toggled or edited.
- **Settings** — family name, currency (NGN default, plus USD/GBP/EUR/ZAR/KES/GHS),
  income & savings targets, family members, custom categories, demo data, JSON export and a
  guarded full reset.
- **Extras** — dark mode, responsive mobile layout, tabular money formatting via
  `Intl.NumberFormat("en-NG")`, Zod-validated server actions.

## Getting started

```bash
npm install
npm run db:seed     # optional: load a realistic demo family (5 months of data)
npm run dev         # http://localhost:3000
```

Other commands:

```bash
npm run build       # production build (SQLite flag included)
npm run start       # run the production build
npm run db:seed -- --reset   # wipe everything and re-seed demo data
```

The database lives at `data/budget.db` (git-ignored). Override it with `DATABASE_PATH=/path/to/db`.

> Requires Node 22+ (for the built-in `node:sqlite` module; `--experimental-sqlite` is set
> automatically in the npm scripts).

## Project structure

```
src/
├── app/                  # App Router pages (dashboard, transactions, budgets,
│                         # goals, reports, accounts, settings) + layout & styles
├── components/           # Shell/nav, modals, charts, icon map, shared UI
└── lib/
    ├── db.ts             # node:sqlite connection, schema, camelCasing helpers
    ├── queries.ts        # typed read/write layer (accounts, txns, budgets, goals…)
    ├── actions.ts        # server actions (validated with Zod) used by the UI
    ├── recurring.ts      # due-recurring posting engine
    ├── seed.ts / seed-cli.ts  # demo data + CLI seeder
    ├── insights.ts       # rule-based dashboard insights
    ├── constants.ts      # palette, default categories, account types, icons
    ├── format.ts         # money/date/month formatting helpers
    └── types.ts          # domain types
```

## Notes

- Money is stored as REAL amounts and displayed with `Intl.NumberFormat("en-NG")` using the
  currency chosen in Settings (default NGN ₦).
- All mutations go through Zod-validated server actions; `revalidatePath` keeps pages fresh.
- Deleting a category or member unlinks (never deletes) historical transactions; accounts
  with history are protected from accidental deletion.

## Hosting & persistence

The app supports two storage modes, chosen automatically by environment variables:

| Mode | When | Storage |
| --- | --- | --- |
| SQLite (default) | no database env vars | `data/budget.db` (or `/tmp/budget.db` on serverless) |
| Postgres | `POSTGRES_URL` **or** `DATABASE_URL` set | a Postgres database (tables created with an `fb_` prefix) |

The Postgres mode makes hosted deployments (e.g. Vercel) keep data across restarts. To set
it up on Vercel: open the project → **Storage** → create/connect a Postgres (Neon) database
→ redeploy. The schema is created automatically on first use, and if the database is empty
the demo family is seeded once (guarded by an advisory lock, so concurrent cold starts
never double-seed). All app tables are prefixed with `fb_`, so the app can safely share a
database with other projects; **Settings → Reset all data** only touches `fb_` tables.
