import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

export const DB_PATH = process.env.SYSTEMFLOW_DB || path.join(dataDir, 'systemflow.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  accent: 'lime',
  density: 'comfortable',
  motion: 'full',
  backgroundFx: true,
  language: 'pt',
  currency: 'BRL',
  weekStart: 1,
  calendarDefaultView: 'month',
  workStart: 8,
  workEnd: 20,
  defaultFinanceTab: 'overview',
  defaultMarketingTab: 'pipeline',
  agencyName: 'SystemFlow Agency',
  agencyTagline: 'Fluxo criativo, gestão inteligente.',
  supportEmail: 'suporte@systemflow.agency',
  monthlyGoal: 85000,
  tourDone: false,
  modules: { tasks: true, calendar: true, finance: true, marketing: true },
  notifications: { tasks: true, events: true, finance: true, marketing: true },
};

export function createSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      login_email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      recovery_email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      avatar TEXT,
      status_label TEXT NOT NULL DEFAULT 'Disponível',
      status_icon TEXT NOT NULL DEFAULT 'Circle',
      status_color TEXT NOT NULL DEFAULT '#a8f06a',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      data TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT '',
      department TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      salary REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      hire_date TEXT,
      color TEXT NOT NULL DEFAULT '#a8f06a',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS boards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#a8f06a',
      position INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS board_columns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      is_done INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      column_id INTEGER NOT NULL REFERENCES board_columns(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'medium',
      due_date TEXT,
      assignee_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
      labels TEXT NOT NULL DEFAULT '[]',
      checklist TEXT NOT NULL DEFAULT '[]',
      position INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS event_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#a8f06a',
      position INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      start_at TEXT NOT NULL,
      end_at TEXT NOT NULL,
      all_day INTEGER NOT NULL DEFAULT 0,
      category_id INTEGER REFERENCES event_categories(id) ON DELETE SET NULL,
      location TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      objective TEXT NOT NULL DEFAULT '',
      channel TEXT NOT NULL DEFAULT 'Instagram',
      budget REAL NOT NULL DEFAULT 0,
      spent REAL NOT NULL DEFAULT 0,
      start_date TEXT,
      end_date TEXT,
      status TEXT NOT NULL DEFAULT 'planning',
      color TEXT NOT NULL DEFAULT '#a8f06a',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'Instagram',
      format TEXT NOT NULL DEFAULT 'Carrossel',
      status TEXT NOT NULL DEFAULT 'idea',
      scheduled_at TEXT NOT NULL,
      campaign_id INTEGER REFERENCES campaigns(id) ON DELETE SET NULL,
      assignee_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
      caption TEXT NOT NULL DEFAULT '',
      likes INTEGER NOT NULL DEFAULT 0,
      reach INTEGER NOT NULL DEFAULT 0,
      clicks INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      description TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      type TEXT NOT NULL DEFAULT 'expense',
      category TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      date TEXT NOT NULL,
      party TEXT NOT NULL DEFAULT '',
      method TEXT NOT NULL DEFAULT 'Pix',
      employee_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_columns_board ON board_columns(board_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_column ON tasks(column_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_board ON tasks(board_id);
    CREATE INDEX IF NOT EXISTS idx_events_start ON events(start_at);
    CREATE INDEX IF NOT EXISTS idx_posts_scheduled ON posts(scheduled_at);
    CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);

    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      segment TEXT NOT NULL DEFAULT '',
      monthly_fee REAL NOT NULL DEFAULT 0,
      budget REAL NOT NULL DEFAULT 0,
      services TEXT NOT NULL DEFAULT '[]',
      tools TEXT NOT NULL DEFAULT '[]',
      tags TEXT NOT NULL DEFAULT '[]',
      contract_start TEXT,
      contract_end TEXT,
      notes TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#a8f06a',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS crm_stages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#a8f06a',
      position INTEGER NOT NULL DEFAULT 0,
      is_won INTEGER NOT NULL DEFAULT 0,
      is_lost INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS crm_deals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
      stage_id INTEGER REFERENCES crm_stages(id) ON DELETE SET NULL,
      owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      value REAL NOT NULL DEFAULT 0,
      priority TEXT NOT NULL DEFAULT 'medium',
      due_date TEXT,
      notes TEXT NOT NULL DEFAULT '',
      position INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS crm_activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      deal_id INTEGER REFERENCES crm_deals(id) ON DELETE CASCADE,
      client_id INTEGER REFERENCES clients(id) ON DELETE CASCADE,
      kind TEXT NOT NULL DEFAULT 'note',
      title TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      happened_at TEXT NOT NULL,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL DEFAULT 'direct',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_members (
      room_id INTEGER NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      nickname TEXT NOT NULL DEFAULT '',
      label TEXT NOT NULL DEFAULT '',
      joined_at TEXT NOT NULL,
      PRIMARY KEY (room_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      body TEXT NOT NULL DEFAULT '',
      attachment TEXT,
      attachment_type TEXT NOT NULL DEFAULT '',
      attachment_name TEXT NOT NULL DEFAULT '',
      background TEXT NOT NULL DEFAULT '',
      edited_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_reads (
      room_id INTEGER NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      last_read_at TEXT NOT NULL,
      PRIMARY KEY (room_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_crm_deals_stage ON crm_deals(stage_id);
    CREATE INDEX IF NOT EXISTS idx_crm_activities_deal ON crm_activities(deal_id);
    CREATE INDEX IF NOT EXISTS idx_crm_activities_client ON crm_activities(client_id);
    CREATE INDEX IF NOT EXISTS idx_chat_messages_room ON chat_messages(room_id, id);
    CREATE INDEX IF NOT EXISTS idx_chat_members_user ON chat_members(user_id);
  `);

  ensureColumn('users', 'approved', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('users', 'is_admin', 'INTEGER NOT NULL DEFAULT 0');
  db.exec(`
    UPDATE users SET approved = 1 WHERE approved IS NULL;
    UPDATE users SET is_admin = 1 WHERE id = (SELECT MIN(id) FROM users)
      AND NOT EXISTS (SELECT 1 FROM users WHERE is_admin = 1);
  `);
}

function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function all(sql, ...params) {
  return db.prepare(sql).all(...params);
}

export function get(sql, ...params) {
  return db.prepare(sql).get(...params);
}

export function run(sql, ...params) {
  const info = db.prepare(sql).run(...params);
  return { changes: Number(info.changes), lastInsertRowid: Number(info.lastInsertRowid) };
}

export function deepMerge(base, patch) {
  const out = { ...base };
  for (const [key, value] of Object.entries(patch || {})) {
    if (value && typeof value === 'object' && !Array.isArray(value) && base[key] && typeof base[key] === 'object' && !Array.isArray(base[key])) {
      out[key] = deepMerge(base[key], value);
    } else if (value !== undefined) {
      out[key] = value;
    }
  }
  return out;
}

export function normalizeSettings(raw) {
  const merged = deepMerge(DEFAULT_SETTINGS, raw || {});
  // Guard values that could break the UI.
  const themes = ['dark', 'light', 'system'];
  const languages = ['pt', 'pt-PT', 'en', 'es'];
  const currencies = ['BRL', 'USD', 'EUR'];
  if (!themes.includes(merged.theme)) merged.theme = 'dark';
  merged.accent = 'lime';
  if (!languages.includes(merged.language)) merged.language = 'pt';
  if (!currencies.includes(merged.currency)) merged.currency = 'BRL';
  if (!['month', 'week'].includes(merged.calendarDefaultView)) merged.calendarDefaultView = 'month';
  if (!['overview', 'transactions', 'employees'].includes(merged.defaultFinanceTab)) merged.defaultFinanceTab = 'overview';
  if (!['pipeline', 'calendar', 'campaigns'].includes(merged.defaultMarketingTab)) merged.defaultMarketingTab = 'pipeline';
  merged.weekStart = Number(merged.weekStart) === 0 ? 0 : 1;
  merged.workStart = Math.min(12, Math.max(0, Number(merged.workStart) || 8));
  merged.workEnd = Math.min(24, Math.max(merged.workStart + 4, Number(merged.workEnd) || 20));
  merged.monthlyGoal = Math.max(0, Number(merged.monthlyGoal) || 0);
  if (!['comfortable', 'compact'].includes(merged.density)) merged.density = 'comfortable';
  if (!['full', 'reduced'].includes(merged.motion)) merged.motion = 'full';
  merged.backgroundFx = merged.backgroundFx !== false;
  for (const key of ['tasks', 'calendar', 'finance', 'marketing']) merged.modules[key] = merged.modules[key] !== false;
  for (const key of ['tasks', 'events', 'finance', 'marketing']) merged.notifications[key] = merged.notifications[key] !== false;
  return merged;
}

export function getSettings() {
  const row = get('SELECT data FROM settings WHERE id = 1');
  if (!row) return { ...DEFAULT_SETTINGS };
  try {
    return normalizeSettings(JSON.parse(row.data));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(patch) {
  const next = normalizeSettings(deepMerge(getSettings(), patch || {}));
  run(
    'INSERT INTO settings (id, data) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data',
    JSON.stringify(next),
  );
  return next;
}
