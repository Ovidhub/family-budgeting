import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DatabaseSync, StatementSync } from "node:sqlite";

// node:sqlite is a built-in that may need an experimental flag depending on the
// Node version, so it is loaded lazily — never at module-evaluation time (this
// keeps `next build` and edge-safe bundling happy).
let sqliteCtor: typeof DatabaseSync | null = null;

async function loadSqlite(): Promise<typeof DatabaseSync> {
  if (!sqliteCtor) {
    const mod = await import("node:sqlite");
    sqliteCtor = mod.DatabaseSync;
  }
  return sqliteCtor;
}

// On serverless platforms (e.g. Vercel) only /tmp is writable; elsewhere the
// database lives in the project's data/ directory (override with DATABASE_PATH).
const SERVERLESS = process.env.VERCEL === "1";
const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH =
  process.env.DATABASE_PATH || path.join(SERVERLESS ? os.tmpdir() : DATA_DIR, "budget.db");

let db: DatabaseSync | null = null;
let initPromise: Promise<DatabaseSync> | null = null;

const SCHEMA = `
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

async function createConnection(): Promise<DatabaseSync> {
  const DatabaseSync = await loadSqlite();
  try {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  } catch {
    // Some runtimes expose an existing writable dir without mkdir permissions.
    if (!fs.existsSync(path.dirname(DB_PATH))) throw new Error(`Cannot create data directory ${path.dirname(DB_PATH)}`);
  }
  const conn = new DatabaseSync(DB_PATH);
  conn.exec("PRAGMA journal_mode = WAL;");
  conn.exec("PRAGMA foreign_keys = ON;");
  conn.exec("PRAGMA busy_timeout = 5000;");
  conn.exec(SCHEMA);
  return conn;
}

export async function getDb(): Promise<DatabaseSync> {
  if (db) return db;
  if (!initPromise) {
    initPromise = (async () => {
      db = await createConnection();
      return db;
    })();
  }
  return initPromise;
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
  const conn = await getDb();
  const stmt = conn.prepare(sql);
  const rows = stmt.all(...(params as StmtParams));
  return plainMany<T>(rows as Array<Record<string, unknown>>);
}

export async function get<T>(sql: string, ...params: unknown[]): Promise<T | undefined> {
  const conn = await getDb();
  const stmt = conn.prepare(sql);
  const row = stmt.get(...(params as StmtParams));
  return plain<T>(row as Record<string, unknown> | undefined);
}

export async function run(sql: string, ...params: unknown[]): Promise<{ changes: number; lastInsertRowid: number }> {
  const conn = await getDb();
  const stmt = conn.prepare(sql);
  const res = stmt.run(...(params as StmtParams));
  return {
    changes: Number(res.changes),
    lastInsertRowid: Number(res.lastInsertRowid),
  };
}

/** Run a set of statements inside a transaction. */
export async function transaction(fn: () => Promise<void> | void): Promise<void> {
  const conn = await getDb();
  conn.exec("BEGIN");
  try {
    await fn();
    conn.exec("COMMIT");
  } catch (err) {
    conn.exec("ROLLBACK");
    throw err;
  }
}

export function dbPath(): string {
  return DB_PATH;
}
