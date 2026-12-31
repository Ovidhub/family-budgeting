import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AsyncLocalStorage } from "node:async_hooks";
import type { DatabaseSync, StatementSync } from "node:sqlite";
import type { Pool as PgPool, PoolClient as PgPoolClient } from "pg";

// ---------------------------------------------------------------------------
// Dual-driver data layer.
//
//  - SQLite (node:sqlite) when no POSTGRES_URL/DATABASE_URL is set — the local
//    development default, stored in ./data/budget.db.
//  - Postgres when POSTGRES_URL (or DATABASE_URL) is set — used on hosting so
//    data survives restarts. Tables are created with an `fb_` prefix so the app
//    can safely share a database with other projects; all SQL is rewritten
//    transparently (table prefix, $n placeholders, datetime('now')).
// ---------------------------------------------------------------------------

const PG_URL = process.env.POSTGRES_URL || process.env.DATABASE_URL || "";
export const IS_PG = PG_URL.length > 0;
const P = "fb_"; // table prefix in Postgres mode

const SERVERLESS = process.env.VERCEL === "1";
const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH =
  process.env.DATABASE_PATH || path.join(SERVERLESS ? os.tmpdir() : DATA_DIR, "budget.db");

// ---------- SQLite (lazy-loaded built-in) ----------

let sqliteCtor: typeof DatabaseSync | null = null;

async function loadSqlite(): Promise<typeof DatabaseSync> {
  if (!sqliteCtor) {
    const mod = await import("node:sqlite");
    sqliteCtor = mod.DatabaseSync;
  }
  return sqliteCtor;
}

let db: DatabaseSync | null = null;
let initPromise: Promise<DatabaseSync> | null = null;

const SQLITE_SCHEMA = `
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'bank',
  institution TEXT NOT NULL DEFAULT '',
  account_number TEXT NOT NULL DEFAULT '',
  opening_balance REAL NOT NULL DEFAULT 0,
  color TEXT NOT NULL DEFAULT '#22a672',
  icon TEXT NOT NULL DEFAULT 'wallet',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income','expense')),
  icon TEXT NOT NULL DEFAULT 'tag',
  color TEXT NOT NULL DEFAULT '#22a672',
  is_system INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Family member',
  color TEXT NOT NULL DEFAULT '#22a672',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK (type IN ('income','expense','transfer')),
  amount REAL NOT NULL CHECK (amount > 0),
  note TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  to_account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
  recurring_id INTEGER REFERENCES recurring(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  amount REAL NOT NULL CHECK (amount > 0),
  month TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (category_id, month)
);

CREATE TABLE IF NOT EXISTS goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  target_amount REAL NOT NULL CHECK (target_amount > 0),
  deadline TEXT,
  color TEXT NOT NULL DEFAULT '#22a672',
  icon TEXT NOT NULL DEFAULT 'target',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS goal_contributions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  goal_id INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  amount REAL NOT NULL CHECK (amount > 0),
  date TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS recurring (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income','expense','transfer')),
  amount REAL NOT NULL CHECK (amount > 0),
  frequency TEXT NOT NULL CHECK (frequency IN ('weekly','monthly','yearly')),
  next_date TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  last_posted TEXT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  to_account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_txn_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_txn_account ON transactions(account_id);
CREATE INDEX IF NOT EXISTS idx_txn_category ON transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_txn_type ON transactions(type);
CREATE INDEX IF NOT EXISTS idx_budget_month ON budgets(month);
CREATE INDEX IF NOT EXISTS idx_goal_contrib ON goal_contributions(goal_id);
`;

async function ensureSqlite(): Promise<DatabaseSync> {
  if (db) return db;
  if (!initPromise) {
    initPromise = (async () => {
      const DatabaseSync = await loadSqlite();
      try {
        fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
      } catch {
        if (!fs.existsSync(path.dirname(DB_PATH))) {
          throw new Error(`Cannot create data directory ${path.dirname(DB_PATH)}`);
        }
      }
      const conn = new DatabaseSync(DB_PATH);
      conn.exec("PRAGMA journal_mode = WAL;");
      conn.exec("PRAGMA foreign_keys = ON;");
      conn.exec("PRAGMA busy_timeout = 5000;");
      conn.exec(SQLITE_SCHEMA);
      return conn;
    })();
  }
  db = await initPromise;
  return db;
}

// ---------- Postgres ----------

let pool: PgPool | null = null;
let pgInit: Promise<PgPool> | null = null;

const PG_SCHEMA = `
CREATE TABLE IF NOT EXISTS ${P}accounts (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'bank',
  institution TEXT NOT NULL DEFAULT '',
  account_number TEXT NOT NULL DEFAULT '',
  opening_balance DOUBLE PRECISION NOT NULL DEFAULT 0,
  color TEXT NOT NULL DEFAULT '#22a672',
  icon TEXT NOT NULL DEFAULT 'wallet',
  created_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS ${P}categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income','expense')),
  icon TEXT NOT NULL DEFAULT 'tag',
  color TEXT NOT NULL DEFAULT '#22a672',
  is_system INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS ${P}members (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Family member',
  color TEXT NOT NULL DEFAULT '#22a672',
  created_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS ${P}recurring (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income','expense','transfer')),
  amount DOUBLE PRECISION NOT NULL CHECK (amount > 0),
  frequency TEXT NOT NULL CHECK (frequency IN ('weekly','monthly','yearly')),
  next_date TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  last_posted TEXT,
  account_id INTEGER NOT NULL REFERENCES ${P}accounts(id) ON DELETE CASCADE,
  to_account_id INTEGER REFERENCES ${P}accounts(id) ON DELETE SET NULL,
  category_id INTEGER REFERENCES ${P}categories(id) ON DELETE SET NULL,
  member_id INTEGER REFERENCES ${P}members(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS ${P}transactions (
  id SERIAL PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('income','expense','transfer')),
  amount DOUBLE PRECISION NOT NULL CHECK (amount > 0),
  note TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  account_id INTEGER NOT NULL REFERENCES ${P}accounts(id) ON DELETE CASCADE,
  to_account_id INTEGER REFERENCES ${P}accounts(id) ON DELETE SET NULL,
  category_id INTEGER REFERENCES ${P}categories(id) ON DELETE SET NULL,
  member_id INTEGER REFERENCES ${P}members(id) ON DELETE SET NULL,
  recurring_id INTEGER REFERENCES ${P}recurring(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS'),
  updated_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS ${P}budgets (
  id SERIAL PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES ${P}categories(id) ON DELETE CASCADE,
  amount DOUBLE PRECISION NOT NULL CHECK (amount > 0),
  month TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS'),
  UNIQUE (category_id, month)
);

CREATE TABLE IF NOT EXISTS ${P}goals (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  target_amount DOUBLE PRECISION NOT NULL CHECK (target_amount > 0),
  deadline TEXT,
  color TEXT NOT NULL DEFAULT '#22a672',
  icon TEXT NOT NULL DEFAULT 'target',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS'),
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS ${P}goal_contributions (
  id SERIAL PRIMARY KEY,
  goal_id INTEGER NOT NULL REFERENCES ${P}goals(id) ON DELETE CASCADE,
  amount DOUBLE PRECISION NOT NULL CHECK (amount > 0),
  date TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS ${P}settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_fb_txn_date ON ${P}transactions(date);
CREATE INDEX IF NOT EXISTS idx_fb_txn_account ON ${P}transactions(account_id);
CREATE INDEX IF NOT EXISTS idx_fb_txn_category ON ${P}transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_fb_txn_type ON ${P}transactions(type);
CREATE INDEX IF NOT EXISTS idx_fb_budget_month ON ${P}budgets(month);
CREATE INDEX IF NOT EXISTS idx_fb_goal_contrib ON ${P}goal_contributions(goal_id);
`;

/** Tables managed by this app (longest names first for safe prefixing). */
const TABLES = [
  "goal_contributions",
  "transactions",
  "categories",
  "members",
  "budgets",
  "goals",
  "recurring",
  "accounts",
  "settings",
];

async function getPool(): Promise<PgPool> {
  if (pool) return pool;
  if (!pgInit) {
    pgInit = (async () => {
      const { Pool } = await import("pg");
      const p = new Pool({ connectionString: PG_URL, max: 5 });
      await p.query("SELECT 1");
      await p.query(PG_SCHEMA);
      return p;
    })().catch((err) => {
      pgInit = null;
      throw err;
    });
  }
  return pgInit;
}

// Per-request transaction scoping (safe under concurrent server actions).
const txStore = new AsyncLocalStorage<PgPoolClient>();

async function pgQuery(text: string, params: unknown[]): Promise<{ rows: Array<Record<string, unknown>>; rowCount: number | null }> {
  const p = await getPool();
  const client = txStore.getStore() ?? p;
  const res = await client.query(text, params as never[]);
  return { rows: res.rows as Array<Record<string, unknown>>, rowCount: res.rowCount };
}

/** Rewrites dialect-specific SQL from the SQLite source into Postgres form. */
function translateSql(sql: string): string {
  if (!IS_PG) return sql;
  let out = sql.replace(/datetime\('now'\)/g, "to_char(now(), 'YYYY-MM-DD HH24:MI:SS')");
  for (const t of TABLES) {
    out = out.replace(new RegExp(`\\b${t}\\b`, "g"), `${P}${t}`);
  }
  let i = 0;
  out = out.replace(/\?/g, () => `$${++i}`);
  return out;
}

// ---------- row helpers ----------

/** Converts snake_case column keys to the camelCase keys used by domain types. */
function toCamelKey(key: string): string {
  return key.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

function plain<T>(row: Record<string, unknown> | undefined): T | undefined {
  if (!row) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) out[toCamelKey(k)] = v;
  return out as T;
}

function plainMany<T>(rows: Array<Record<string, unknown>>): T[] {
  return rows.map((r) => plain<T>(r)!) as T[];
}

type StmtParams = Parameters<StatementSync["all"]>;

export async function all<T>(sql: string, ...params: unknown[]): Promise<T[]> {
  if (IS_PG) {
    const res = await pgQuery(translateSql(sql), params);
    return plainMany<T>(res.rows);
  }
  const conn = await ensureSqlite();
  const stmt = conn.prepare(sql);
  return plainMany<T>(stmt.all(...(params as StmtParams)) as Array<Record<string, unknown>>);
}

export async function get<T>(sql: string, ...params: unknown[]): Promise<T | undefined> {
  if (IS_PG) {
    const res = await pgQuery(translateSql(sql), params);
    return plain<T>(res.rows[0]);
  }
  const conn = await ensureSqlite();
  const stmt = conn.prepare(sql);
  return plain<T>(stmt.get(...(params as StmtParams)) as Record<string, unknown> | undefined);
}

export async function run(sql: string, ...params: unknown[]): Promise<{ changes: number; lastInsertRowid: number }> {
  if (IS_PG) {
    const isInsert = /^\s*insert\s+into/i.test(sql);
    // `settings` has no id column; everything else can RETURN one.
    const needsId = isInsert && !/^\s*insert\s+into\s+settings\b/i.test(sql);
    const text = needsId ? `${translateSql(sql)}\nRETURNING id` : translateSql(sql);
    const res = await pgQuery(text, params);
    const rows = res.rows as Array<{ id?: number | string }>;
    const lastInsertRowid = needsId && rows.length ? Number(rows[rows.length - 1].id ?? 0) : 0;
    return { changes: res.rowCount ?? 0, lastInsertRowid };
  }
  const conn = await ensureSqlite();
  const stmt = conn.prepare(sql);
  const res = stmt.run(...(params as StmtParams));
  return {
    changes: Number(res.changes),
    lastInsertRowid: Number(res.lastInsertRowid),
  };
}

/** Run a set of statements inside a transaction. */
export async function transaction(fn: () => Promise<void> | void): Promise<void> {
  if (IS_PG) {
    const p = await getPool();
    const client = await p.connect();
    try {
      await client.query("BEGIN");
      await txStore.run(client, async () => {
        await fn();
      });
      await client.query("COMMIT");
    } catch (err) {
      try {
        await client.query("ROLLBACK");
      } catch {
        /* connection already broken */
      }
      throw err;
    } finally {
      client.release();
    }
  } else {
    const conn = await ensureSqlite();
    conn.exec("BEGIN");
    try {
      await fn();
      conn.exec("COMMIT");
    } catch (err) {
      conn.exec("ROLLBACK");
      throw err;
    }
  }
}

/** Deletes every app-managed row and resets identity counters. */
export async function resetTables(): Promise<void> {
  if (IS_PG) {
    const list = TABLES.map((t) => `${P}${t}`).join(", ");
    const p = await getPool();
    await p.query(`TRUNCATE ${list} RESTART IDENTITY`);
    return;
  }
  await transaction(async () => {
    for (const t of TABLES) {
      await run(`DELETE FROM ${t}`);
    }
    await run(
      `DELETE FROM sqlite_sequence WHERE name IN (${TABLES.map(() => "?").join(",")})`,
      ...TABLES
    );
  });
}

export function dbPath(): string {
  return DB_PATH;
}
