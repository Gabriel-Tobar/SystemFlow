import express from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, all, get, run, createSchema, getSettings, saveSettings, DEFAULT_SETTINGS } from './db.js';
import { seedIfEmpty } from './seed.js';
import { seedExtras } from './seed-extras.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 8787;
const SESSION_COOKIE = 'sf_session';
const SESSION_DAYS = 30;

createSchema();
seedIfEmpty();
seedExtras();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '8mb' }));
app.use(cookieParser());

// ─────────────────────────────────────────────── Helpers
const nowIso = () => new Date().toISOString();
const pad = (n) => String(n).padStart(2, '0');
const dateStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateAt = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return dateStr(d);
};
const localDT = (d = new Date()) => `${dateStr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const clean = (v) => (typeof v === 'string' ? v.trim() : '');
const safeJson = (v) => {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string') {
    try {
      const parsed = JSON.parse(v);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};
const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const numOrNull = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const bool = (v) => (v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0);
const fail = (res, status, message) => res.status(status).json({ error: message });

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    loginEmail: row.login_email,
    recoveryEmail: row.recovery_email,
    role: row.role,
    bio: row.bio,
    phone: row.phone,
    location: row.location,
    avatar: row.avatar || null,
    statusLabel: row.status_label,
    statusIcon: row.status_icon,
    statusColor: row.status_color,
    approved: Boolean(row.approved),
    isAdmin: Boolean(row.is_admin),
    createdAt: row.created_at,
  };
}

function mapEmployee(row) {
  return row ? { ...row } : null;
}

function getEmployees() {
  return all('SELECT id, name, role, department, email, phone, salary, status, hire_date AS hireDate, color, created_at AS createdAt FROM employees ORDER BY id');
}

function getTransactions() {
  return all('SELECT id, description, amount, type, category, status, date, party, method, employee_id AS employeeId, created_at AS createdAt FROM transactions ORDER BY date DESC, id DESC');
}

function mapTransaction(row) {
  return { ...row, amount: Number(row.amount) };
}

function mapTaskRow(row) {
  return {
    ...row,
    labels: safeJson(row.labels),
    checklist: safeJson(row.checklist).map((item, i) => ({
      id: typeof item?.id === 'string' ? item.id : `c${i + 1}`,
      text: typeof item?.text === 'string' ? item.text : String(item ?? ''),
      done: Boolean(item?.done),
    })),
  };
}

function getBoards() {
  const boards = all('SELECT id, name, description, color, position, created_at AS createdAt FROM boards ORDER BY position, id');
  const columns = all('SELECT id, board_id AS boardId, title, position, is_done AS isDone, created_at AS createdAt FROM board_columns ORDER BY position, id');
  const tasks = all(`
    SELECT t.id, t.board_id AS boardId, t.column_id AS columnId, t.title, t.description, t.priority,
           t.due_date AS dueDate, t.assignee_id AS assigneeId, t.labels, t.checklist, t.position, t.created_at AS createdAt,
           e.name AS assigneeName, e.color AS assigneeColor
    FROM tasks t LEFT JOIN employees e ON e.id = t.assignee_id
    ORDER BY t.position, t.id
  `).map(mapTaskRow);

  return boards.map((b) => ({
    ...b,
    columns: columns
      .filter((c) => c.boardId === b.id)
      .map((c) => ({ ...c, isDone: Boolean(c.isDone), tasks: tasks.filter((t) => t.columnId === c.id) })),
  }));
}

function reindexColumn(columnId) {
  const rows = all('SELECT id FROM tasks WHERE column_id = ? ORDER BY position, id', columnId);
  rows.forEach((row, index) => run('UPDATE tasks SET position = ? WHERE id = ?', index, row.id));
}

function getCalendar() {
  const categories = all('SELECT id, name, color, position FROM event_categories ORDER BY position, id');
  const events = all(`
    SELECT id, title, description, start_at AS startAt, end_at AS endAt, all_day AS allDay,
           category_id AS categoryId, location, created_at AS createdAt
    FROM events ORDER BY start_at, id
  `).map((e) => ({ ...e, allDay: Boolean(e.allDay) }));
  return { categories, events };
}

function getMarketing() {
  const posts = all(`
    SELECT p.id, p.title, p.channel, p.format, p.status, p.scheduled_at AS scheduledAt,
           p.campaign_id AS campaignId, c.name AS campaignName, p.assignee_id AS assigneeId,
           e.name AS assigneeName, e.color AS assigneeColor, p.caption, p.likes, p.reach, p.clicks,
           p.created_at AS createdAt
    FROM posts p
    LEFT JOIN campaigns c ON c.id = p.campaign_id
    LEFT JOIN employees e ON e.id = p.assignee_id
    ORDER BY p.scheduled_at, p.id
  `);
  const campaigns = all(`
    SELECT id, name, objective, channel, budget, spent, start_date AS startDate, end_date AS endDate,
           status, color, created_at AS createdAt
    FROM campaigns ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'planning' THEN 1 WHEN 'paused' THEN 2 ELSE 3 END, id
  `);
  return { posts, campaigns, employees: getEmployees() };
}

function getFinance() {
  return { employees: getEmployees(), transactions: getTransactions().map(mapTransaction) };
}

// ─────────────────────────────────────────────── Auth
function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const created = new Date();
  const expires = new Date(created.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  run('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', token, userId, created.toISOString(), expires.toISOString());
  run('DELETE FROM sessions WHERE expires_at < ?', created.toISOString());
  return { token, expires };
}

function setSessionCookie(res, token, expires) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    expires,
    path: '/',
  });
}

function requireSession(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) return fail(res, 401, 'Não autenticado.');
  const session = get('SELECT * FROM sessions WHERE token = ?', token);
  if (!session || new Date(session.expires_at).getTime() < Date.now()) {
    if (session) run('DELETE FROM sessions WHERE token = ?', token);
    return fail(res, 401, 'Sessão expirada. Faça login novamente.');
  }
  const user = get('SELECT * FROM users WHERE id = ?', session.user_id);
  if (!user) return fail(res, 401, 'Conta não encontrada.');
  req.user = user;
  req.sessionToken = token;
  next();
}

function requireAuth(req, res, next) {
  requireSession(req, res, () => {
    if (!req.user.approved) return fail(res, 403, 'O teu acesso aguarda autorização de um administrador.');
    next();
  });
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (!req.user.is_admin) return fail(res, 403, 'Ação restrita a administradores.');
    next();
  });
}

app.get('/api/health', (_req, res) => res.json({ ok: true, name: 'SystemFlow', time: nowIso() }));

app.post('/api/auth/login', (req, res) => {
  const email = clean(req.body?.email).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) return fail(res, 400, 'Informe e-mail e senha.');

  const user = get(
    'SELECT * FROM users WHERE login_email = ? COLLATE NOCASE OR recovery_email = ? COLLATE NOCASE LIMIT 1',
    email,
    email,
  );
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return fail(res, 401, 'E-mail ou senha incorretos.');
  }
  const { token, expires } = createSession(user.id);
  setSessionCookie(res, token, expires);
  if (!user.approved) {
    return res.json({ pending: true, user: publicUser(user), settings: getSettings() });
  }
  res.json({ user: publicUser(user), settings: getSettings() });
});

app.post('/api/auth/register', (req, res) => {
  const name = clean(req.body?.name);
  const email = clean(req.body?.email).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (name.length < 2) return fail(res, 400, 'Informe o teu nome completo.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(res, 400, 'Informe um e-mail válido.');
  if (password.length < 6) return fail(res, 400, 'A senha precisa ter pelo menos 6 caracteres.');
  const existing = get('SELECT id FROM users WHERE login_email = ? COLLATE NOCASE OR recovery_email = ? COLLATE NOCASE', email, email);
  if (existing) return fail(res, 409, 'Já existe uma conta com este e-mail.');
  try {
    const hash = bcrypt.hashSync(password, 10);
    const id = run(
      `INSERT INTO users (name, login_email, recovery_email, password_hash, role, bio, phone, location, avatar,
        status_label, status_icon, status_color, approved, is_admin, created_at)
       VALUES (?, ?, ?, ?, '', '', '', '', NULL, 'Disponível', 'Circle', '#a8f06a', 0, 0, ?)`,
      name.slice(0, 120), email, email, hash, nowIso(),
    ).lastInsertRowid;
    const user = get('SELECT * FROM users WHERE id = ?', id);
    const { token, expires } = createSession(id);
    setSessionCookie(res, token, expires);
    res.status(201).json({ pending: true, user: publicUser(user), settings: getSettings() });
  } catch (error) {
    if (String(error?.message || '').includes('UNIQUE')) return fail(res, 409, 'Já existe uma conta com este e-mail.');
    throw error;
  }
});

app.get('/api/auth/status', requireSession, (req, res) => {
  res.json({ approved: Boolean(req.user.approved), user: publicUser(req.user) });
});

app.post('/api/auth/logout', (req, res) => {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) run('DELETE FROM sessions WHERE token = ?', token);
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.json({ ok: true });
});

app.get('/api/auth/me', requireSession, (req, res) => {
  if (!req.user.approved) return res.json({ pending: true, user: publicUser(req.user), settings: getSettings() });
  res.json({ user: publicUser(req.user), settings: getSettings() });
});

// ─────────────────────────────────────────────── Profile
app.put('/api/profile', requireAuth, (req, res) => {
  const user = req.user;
  const name = clean(req.body?.name);
  if (!name) return fail(res, 400, 'O nome não pode ficar vazio.');

  const loginEmail = clean(req.body?.loginEmail ?? user.login_email).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail)) return fail(res, 400, 'Informe um e-mail válido.');

  let recoveryEmail = user.recovery_email;
  if (loginEmail === user.recovery_email.toLowerCase() && loginEmail !== user.login_email.toLowerCase()) {
    // The original access e-mail is always kept working: swap the two identifiers.
    recoveryEmail = user.login_email;
  }

  const avatar = req.body?.avatar === null ? null : typeof req.body?.avatar === 'string' ? req.body.avatar : user.avatar;
  if (avatar && !avatar.startsWith('data:image/') && !avatar.startsWith('http')) {
    return fail(res, 400, 'Formato de imagem inválido.');
  }
  if (avatar && avatar.length > 5_500_000) return fail(res, 400, 'A imagem é muito grande. Use uma foto de até 4 MB.');

  const statusLabel = clean(req.body?.statusLabel) || 'Disponível';
  const statusIcon = clean(req.body?.statusIcon) || 'Circle';
  const statusColor = '#a8f06a';

  try {
    run(
      `UPDATE users SET name = ?, login_email = ?, recovery_email = ?, role = ?, bio = ?, phone = ?, location = ?,
       avatar = ?, status_label = ?, status_icon = ?, status_color = ? WHERE id = ?`,
      name,
      loginEmail,
      recoveryEmail,
      clean(req.body?.role).slice(0, 120),
      clean(req.body?.bio).slice(0, 600),
      clean(req.body?.phone).slice(0, 60),
      clean(req.body?.location).slice(0, 120),
      avatar,
      statusLabel.slice(0, 48),
      statusIcon.slice(0, 40),
      statusColor,
      user.id,
    );
  } catch (error) {
    if (String(error?.message || '').includes('UNIQUE')) return fail(res, 409, 'Este e-mail não está disponível.');
    throw error;
  }
  const updated = get('SELECT * FROM users WHERE id = ?', user.id);
  res.json({ user: publicUser(updated) });
});

app.post('/api/profile/password', requireAuth, (req, res) => {
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (!bcrypt.compareSync(currentPassword, req.user.password_hash)) return fail(res, 400, 'A senha atual está incorreta.');
  if (newPassword.length < 6) return fail(res, 400, 'A nova senha precisa ter pelo menos 6 caracteres.');
  if (newPassword === currentPassword) return fail(res, 400, 'A nova senha deve ser diferente da atual.');
  const hash = bcrypt.hashSync(newPassword, 10);
  run('UPDATE users SET password_hash = ? WHERE id = ?', hash, req.user.id);
  run('DELETE FROM sessions WHERE user_id = ? AND token <> ?', req.user.id, req.sessionToken);
  res.json({ ok: true });
});

// ─────────────────────────────────────────────── Settings
app.get('/api/settings', requireAuth, (_req, res) => res.json({ settings: getSettings() }));

app.put('/api/settings', requireAuth, (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) return fail(res, 400, 'Configurações inválidas.');
  const allowed = Object.keys(DEFAULT_SETTINGS);
  const patch = {};
  for (const key of allowed) if (key in req.body) patch[key] = req.body[key];
  if (patch.supportEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(patch.supportEmail))) {
    return fail(res, 400, 'Informe um e-mail de suporte válido.');
  }
  res.json({ settings: saveSettings(patch) });
});

// ─────────────────────────────────────────────── Boards / tasks
app.get('/api/boards', requireAuth, (_req, res) => res.json({ boards: getBoards() }));

app.post('/api/boards', requireAuth, (req, res) => {
  const name = clean(req.body?.name);
  if (!name) return fail(res, 400, 'Dê um nome ao quadro.');
  const nextPos = (get('SELECT COALESCE(MAX(position), -1) AS m FROM boards').m || 0) + 1;
  const color = /^#[0-9a-fA-F]{6}$/.test(req.body?.color || '') ? req.body.color : '#a8f06a';
  const created = nowIso();
  const boardId = run('INSERT INTO boards (name, description, color, position, created_at) VALUES (?, ?, ?, ?, ?)', name, clean(req.body?.description), color, nextPos, created).lastInsertRowid;
  [['A fazer', 0], ['Em andamento', 0], ['Concluído', 1]].forEach(([title, isDone], i) => {
    run('INSERT INTO board_columns (board_id, title, position, is_done, created_at) VALUES (?, ?, ?, ?, ?)', boardId, title, i, isDone, created);
  });
  res.status(201).json({ boards: getBoards() });
});

app.put('/api/boards/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const board = get('SELECT * FROM boards WHERE id = ?', id);
  if (!board) return fail(res, 404, 'Quadro não encontrado.');
  const name = clean(req.body?.name ?? board.name);
  if (!name) return fail(res, 400, 'Dê um nome ao quadro.');
  const color = /^#[0-9a-fA-F]{6}$/.test(req.body?.color || '') ? req.body.color : board.color;
  run('UPDATE boards SET name = ?, description = ?, color = ? WHERE id = ?', name, clean(req.body?.description ?? board.description), color, id);
  res.json({ boards: getBoards() });
});

app.delete('/api/boards/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!get('SELECT id FROM boards WHERE id = ?', id)) return fail(res, 404, 'Quadro não encontrado.');
  run('DELETE FROM boards WHERE id = ?', id);
  const remaining = all('SELECT id FROM boards ORDER BY position, id');
  remaining.forEach((b, i) => run('UPDATE boards SET position = ? WHERE id = ?', i, b.id));
  res.json({ boards: getBoards() });
});

app.post('/api/boards/:id/columns', requireAuth, (req, res) => {
  const boardId = Number(req.params.id);
  if (!get('SELECT id FROM boards WHERE id = ?', boardId)) return fail(res, 404, 'Quadro não encontrado.');
  const title = clean(req.body?.title);
  if (!title) return fail(res, 400, 'Dê um nome à coluna.');
  const nextPos = (get('SELECT COALESCE(MAX(position), -1) AS m FROM board_columns WHERE board_id = ?', boardId).m || 0) + 1;
  run('INSERT INTO board_columns (board_id, title, position, is_done, created_at) VALUES (?, ?, ?, ?, ?)', boardId, title, nextPos, bool(req.body?.isDone), nowIso());
  res.status(201).json({ boards: getBoards() });
});

app.put('/api/columns/reorder', requireAuth, (req, res) => {
  const boardId = Number(req.body?.boardId);
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
  const existing = all('SELECT id FROM board_columns WHERE board_id = ?', boardId).map((c) => c.id);
  if (ids.length !== existing.length || !ids.every((id) => existing.includes(id))) return fail(res, 400, 'Ordem de colunas inválida.');
  ids.forEach((id, i) => run('UPDATE board_columns SET position = ? WHERE id = ? AND board_id = ?', i, id, boardId));
  res.json({ boards: getBoards() });
});

app.put('/api/columns/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const column = get('SELECT * FROM board_columns WHERE id = ?', id);
  if (!column) return fail(res, 404, 'Coluna não encontrada.');
  const title = clean(req.body?.title ?? column.title);
  if (!title) return fail(res, 400, 'Dê um nome à coluna.');
  run('UPDATE board_columns SET title = ?, is_done = ? WHERE id = ?', title, 'isDone' in req.body ? bool(req.body.isDone) : column.is_done, id);
  res.json({ boards: getBoards() });
});

app.delete('/api/columns/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const column = get('SELECT * FROM board_columns WHERE id = ?', id);
  if (!column) return fail(res, 404, 'Coluna não encontrada.');
  run('DELETE FROM board_columns WHERE id = ?', id);
  const remaining = all('SELECT id FROM board_columns WHERE board_id = ? ORDER BY position, id', column.board_id);
  remaining.forEach((c, i) => run('UPDATE board_columns SET position = ? WHERE id = ?', i, c.id));
  res.json({ boards: getBoards() });
});

function normalizeLabels(value) {
  return safeJson(value).map((l) => clean(String(l))).filter(Boolean).slice(0, 8);
}
function normalizeChecklist(value) {
  return safeJson(value)
    .map((item, i) => ({
      id: typeof item?.id === 'string' && item.id ? item.id : `c${i + 1}`,
      text: clean(item?.text || '').slice(0, 160),
      done: Boolean(item?.done),
    }))
    .filter((item) => item.text);
}
const priorities = ['low', 'medium', 'high', 'urgent'];

app.post('/api/tasks', requireAuth, (req, res) => {
  const columnId = Number(req.body?.columnId);
  const column = get('SELECT * FROM board_columns WHERE id = ?', columnId);
  if (!column) return fail(res, 400, 'Selecione uma coluna válida.');
  const title = clean(req.body?.title);
  if (!title) return fail(res, 400, 'Dê um título à tarefa.');
  const priority = priorities.includes(req.body?.priority) ? req.body.priority : 'medium';
  const assigneeId = numOrNull(req.body?.assigneeId);
  if (assigneeId && !get('SELECT id FROM employees WHERE id = ?', assigneeId)) return fail(res, 400, 'Responsável inválido.');
  const nextPos = (get('SELECT COALESCE(MAX(position), -1) AS m FROM tasks WHERE column_id = ?', columnId).m || 0) + 1;
  const id = run(
    `INSERT INTO tasks (board_id, column_id, title, description, priority, due_date, assignee_id, labels, checklist, position, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    column.board_id,
    columnId,
    title,
    clean(req.body?.description),
    priority,
    clean(req.body?.dueDate) || null,
    assigneeId,
    JSON.stringify(normalizeLabels(req.body?.labels)),
    JSON.stringify(normalizeChecklist(req.body?.checklist)),
    nextPos,
    nowIso(),
  ).lastInsertRowid;
  res.status(201).json({ boards: getBoards(), taskId: id });
});

app.put('/api/tasks/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const task = get('SELECT * FROM tasks WHERE id = ?', id);
  if (!task) return fail(res, 404, 'Tarefa não encontrada.');
  const title = clean(req.body?.title ?? task.title);
  if (!title) return fail(res, 400, 'Dê um título à tarefa.');
  const priority = priorities.includes(req.body?.priority) ? req.body.priority : task.priority;
  const assigneeId = 'assigneeId' in req.body ? numOrNull(req.body.assigneeId) : task.assignee_id;
  if (assigneeId && !get('SELECT id FROM employees WHERE id = ?', assigneeId)) return fail(res, 400, 'Responsável inválido.');
  const targetColumnId = Number(req.body?.columnId ?? task.column_id);
  const targetColumn = get('SELECT * FROM board_columns WHERE id = ?', targetColumnId);
  if (!targetColumn) return fail(res, 400, 'Coluna inválida.');
  const labels = 'labels' in req.body ? req.body.labels : task.labels;
  const checklist = 'checklist' in req.body ? req.body.checklist : task.checklist;
  const dueDate = 'dueDate' in req.body ? clean(req.body.dueDate) || null : task.due_date;
  const description = 'description' in req.body ? clean(req.body.description) : task.description;

  db.exec('BEGIN');
  try {
    if (targetColumnId !== task.column_id) {
      const nextPos = (get('SELECT COALESCE(MAX(position), -1) AS m FROM tasks WHERE column_id = ?', targetColumnId).m || 0) + 1;
      run('UPDATE tasks SET column_id = ?, position = ? WHERE id = ?', targetColumnId, nextPos, id);
    }
    run(
      'UPDATE tasks SET board_id = ?, title = ?, description = ?, priority = ?, due_date = ?, assignee_id = ?, labels = ?, checklist = ? WHERE id = ?',
      targetColumn.board_id,
      title,
      description,
      priority,
      dueDate,
      assigneeId,
      JSON.stringify(normalizeLabels(labels)),
      JSON.stringify(normalizeChecklist(checklist)),
      id,
    );
    if (targetColumnId !== task.column_id) reindexColumn(task.column_id);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  res.json({ boards: getBoards() });
});

app.put('/api/tasks/:id/move', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const task = get('SELECT * FROM tasks WHERE id = ?', id);
  if (!task) return fail(res, 404, 'Tarefa não encontrada.');
  const targetColumnId = Number(req.body?.columnId);
  const targetColumn = get('SELECT * FROM board_columns WHERE id = ?', targetColumnId);
  if (!targetColumn) return fail(res, 400, 'Coluna inválida.');
  const beforeTaskId = numOrNull(req.body?.beforeTaskId);

  db.exec('BEGIN');
  try {
    const targetTasks = all('SELECT id FROM tasks WHERE column_id = ? AND id <> ? ORDER BY position, id', targetColumnId, id).map((t) => t.id);
    let index = beforeTaskId ? targetTasks.indexOf(beforeTaskId) : -1;
    if (index < 0) index = targetTasks.length;
    targetTasks.splice(index, 0, id);
    run('UPDATE tasks SET column_id = ?, board_id = ? WHERE id = ?', targetColumnId, targetColumn.board_id, id);
    targetTasks.forEach((taskId, i) => run('UPDATE tasks SET position = ? WHERE id = ?', i, taskId));
    if (task.column_id !== targetColumnId) reindexColumn(task.column_id);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  res.json({ boards: getBoards() });
});

app.delete('/api/tasks/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const task = get('SELECT id, column_id FROM tasks WHERE id = ?', id);
  if (!task) return fail(res, 404, 'Tarefa não encontrada.');
  run('DELETE FROM tasks WHERE id = ?', id);
  reindexColumn(task.column_id);
  res.json({ boards: getBoards() });
});

// ─────────────────────────────────────────────── Calendar
app.get('/api/calendar', requireAuth, (_req, res) => res.json(getCalendar()));

function normalizeEventBody(body, existing) {
  const title = clean(body?.title ?? existing?.title);
  const allDay = 'allDay' in (body || {}) ? Boolean(body.allDay) : Boolean(existing?.allDay);
  let startAt = clean(body?.startAt ?? existing?.startAt);
  let endAt = clean(body?.endAt ?? existing?.endAt);
  if (!title) return { error: 'Dê um título ao evento.' };
  if (!startAt || !endAt) return { error: 'Informe data e hora de início e fim.' };
  if (allDay) {
    const startDate = startAt.slice(0, 10);
    const endDate = endAt.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return { error: 'Datas inválidas.' };
    if (endDate < startDate) return { error: 'A data de término deve ser igual ou posterior à de início.' };
    startAt = `${startDate}T00:00`;
    endAt = `${endDate}T23:59`;
  } else if (endAt <= startAt) {
    return { error: 'O horário de término deve ser posterior ao de início.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(startAt) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(endAt)) {
    return { error: 'Formato de data e hora inválido.' };
  }
  const categoryId = 'categoryId' in (body || {}) ? numOrNull(body.categoryId) : existing?.category_id ?? existing?.categoryId ?? null;
  if (categoryId && !get('SELECT id FROM event_categories WHERE id = ?', categoryId)) return { error: 'Categoria inválida.' };
  return {
    data: {
      title: title.slice(0, 160),
      description: clean(body?.description ?? existing?.description).slice(0, 1200),
      startAt,
      endAt,
      allDay,
      categoryId,
      location: clean(body?.location ?? existing?.location).slice(0, 160),
    },
  };
}

app.post('/api/events', requireAuth, (req, res) => {
  const parsed = normalizeEventBody(req.body, null);
  if (parsed.error) return fail(res, 400, parsed.error);
  const e = parsed.data;
  run(
    'INSERT INTO events (title, description, start_at, end_at, all_day, category_id, location, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    e.title, e.description, e.startAt, e.endAt, bool(e.allDay), e.categoryId, e.location, nowIso(),
  );
  res.status(201).json(getCalendar());
});

app.put('/api/events/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = get('SELECT * FROM events WHERE id = ?', id);
  if (!existing) return fail(res, 404, 'Evento não encontrado.');
  const base = {
    title: existing.title, description: existing.description, startAt: existing.start_at, endAt: existing.end_at,
    allDay: Boolean(existing.all_day), categoryId: existing.category_id, location: existing.location,
  };
  const parsed = normalizeEventBody(req.body, base);
  if (parsed.error) return fail(res, 400, parsed.error);
  const e = parsed.data;
  run(
    'UPDATE events SET title = ?, description = ?, start_at = ?, end_at = ?, all_day = ?, category_id = ?, location = ? WHERE id = ?',
    e.title, e.description, e.startAt, e.endAt, bool(e.allDay), e.categoryId, e.location, id,
  );
  res.json(getCalendar());
});

app.delete('/api/events/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!get('SELECT id FROM events WHERE id = ?', id)) return fail(res, 404, 'Evento não encontrado.');
  run('DELETE FROM events WHERE id = ?', id);
  res.json(getCalendar());
});

app.post('/api/event-categories', requireAuth, (req, res) => {
  const name = clean(req.body?.name);
  if (!name) return fail(res, 400, 'Dê um nome à categoria.');
  const color = /^#[0-9a-fA-F]{6}$/.test(req.body?.color || '') ? req.body.color : '#a8f06a';
  const nextPos = (get('SELECT COALESCE(MAX(position), -1) AS m FROM event_categories').m || 0) + 1;
  run('INSERT INTO event_categories (name, color, position) VALUES (?, ?, ?)', name.slice(0, 40), color, nextPos);
  res.status(201).json(getCalendar());
});

app.put('/api/event-categories/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const cat = get('SELECT * FROM event_categories WHERE id = ?', id);
  if (!cat) return fail(res, 404, 'Categoria não encontrada.');
  const name = clean(req.body?.name ?? cat.name) || cat.name;
  const color = /^#[0-9a-fA-F]{6}$/.test(req.body?.color || '') ? req.body.color : cat.color;
  run('UPDATE event_categories SET name = ?, color = ? WHERE id = ?', name.slice(0, 40), color, id);
  res.json(getCalendar());
});

app.delete('/api/event-categories/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!get('SELECT id FROM event_categories WHERE id = ?', id)) return fail(res, 404, 'Categoria não encontrada.');
  run('DELETE FROM event_categories WHERE id = ?', id);
  res.json(getCalendar());
});

// ─────────────────────────────────────────────── Finance
app.get('/api/finance', requireAuth, (_req, res) => res.json(getFinance()));

const employeeStatuses = ['active', 'vacation', 'inactive'];
function employeeData(body, existing) {
  const name = clean(body?.name ?? existing?.name);
  if (!name) return { error: 'Informe o nome do funcionário.' };
  const status = employeeStatuses.includes(body?.status) ? body.status : existing?.status || 'active';
  return {
    data: {
      name: name.slice(0, 120),
      role: clean(body?.role ?? existing?.role).slice(0, 120),
      department: clean(body?.department ?? existing?.department).slice(0, 80),
      email: clean(body?.email ?? existing?.email).slice(0, 160),
      phone: clean(body?.phone ?? existing?.phone).slice(0, 60),
      salary: Math.max(0, num(body?.salary ?? existing?.salary, 0)),
      status,
      hireDate: clean(body?.hireDate ?? existing?.hireDate ?? existing?.hire_date) || null,
      color: /^#[0-9a-fA-F]{6}$/.test(body?.color || '') ? body.color : existing?.color || '#a8f06a',
    },
  };
}

app.post('/api/employees', requireAuth, (req, res) => {
  const parsed = employeeData(req.body, null);
  if (parsed.error) return fail(res, 400, parsed.error);
  const e = parsed.data;
  run(
    'INSERT INTO employees (name, role, department, email, phone, salary, status, hire_date, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    e.name, e.role, e.department, e.email, e.phone, e.salary, e.status, e.hireDate, e.color, nowIso(),
  );
  res.status(201).json(getFinance());
});

app.put('/api/employees/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = get('SELECT * FROM employees WHERE id = ?', id);
  if (!existing) return fail(res, 404, 'Funcionário não encontrado.');
  const normalizedExisting = {
    ...existing, hireDate: existing.hire_date,
  };
  const parsed = employeeData(req.body, normalizedExisting);
  if (parsed.error) return fail(res, 400, parsed.error);
  const e = parsed.data;
  run(
    'UPDATE employees SET name = ?, role = ?, department = ?, email = ?, phone = ?, salary = ?, status = ?, hire_date = ?, color = ? WHERE id = ?',
    e.name, e.role, e.department, e.email, e.phone, e.salary, e.status, e.hireDate, e.color, id,
  );
  res.json(getFinance());
});

app.delete('/api/employees/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!get('SELECT id FROM employees WHERE id = ?', id)) return fail(res, 404, 'Funcionário não encontrado.');
  run('DELETE FROM employees WHERE id = ?', id);
  res.json(getFinance());
});

const txTypes = ['income', 'expense'];
const txStatuses = ['paid', 'pending', 'overdue'];

function transactionData(body, existing) {
  const description = clean(body?.description ?? existing?.description);
  if (!description) return { error: 'Informe uma descrição.' };
  const type = txTypes.includes(body?.type) ? body.type : existing?.type || 'expense';
  const amount = num(body?.amount ?? existing?.amount, 0);
  if (amount <= 0) return { error: 'O valor deve ser maior que zero.' };
  const status = txStatuses.includes(body?.status) ? body.status : existing?.status || 'pending';
  const date = clean(body?.date ?? existing?.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'Informe uma data válida.' };
  const employeeId = 'employeeId' in (body || {}) ? numOrNull(body.employeeId) : existing?.employee_id ?? existing?.employeeId ?? null;
  if (employeeId && !get('SELECT id FROM employees WHERE id = ?', employeeId)) return { error: 'Funcionário inválido.' };
  return {
    data: {
      description: description.slice(0, 180),
      amount: Math.round(amount * 100) / 100,
      type,
      category: clean(body?.category ?? existing?.category).slice(0, 80) || (type === 'income' ? 'Receita' : 'Geral'),
      status,
      date,
      party: clean(body?.party ?? existing?.party).slice(0, 140),
      method: clean(body?.method ?? existing?.method).slice(0, 60) || 'Pix',
      employeeId,
    },
  };
}

app.post('/api/transactions', requireAuth, (req, res) => {
  const parsed = transactionData(req.body, null);
  if (parsed.error) return fail(res, 400, parsed.error);
  const t = parsed.data;
  run(
    'INSERT INTO transactions (description, amount, type, category, status, date, party, method, employee_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    t.description, t.amount, t.type, t.category, t.status, t.date, t.party, t.method, t.employeeId, nowIso(),
  );
  res.status(201).json(getFinance());
});

app.put('/api/transactions/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = get('SELECT * FROM transactions WHERE id = ?', id);
  if (!existing) return fail(res, 404, 'Transação não encontrada.');
  const parsed = transactionData(req.body, existing);
  if (parsed.error) return fail(res, 400, parsed.error);
  const t = parsed.data;
  run(
    'UPDATE transactions SET description = ?, amount = ?, type = ?, category = ?, status = ?, date = ?, party = ?, method = ?, employee_id = ? WHERE id = ?',
    t.description, t.amount, t.type, t.category, t.status, t.date, t.party, t.method, t.employeeId, id,
  );
  res.json(getFinance());
});

app.delete('/api/transactions/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!get('SELECT id FROM transactions WHERE id = ?', id)) return fail(res, 404, 'Transação não encontrada.');
  run('DELETE FROM transactions WHERE id = ?', id);
  res.json(getFinance());
});

// ─────────────────────────────────────────────── Marketing
app.get('/api/marketing', requireAuth, (_req, res) => res.json(getMarketing()));

const postStatuses = ['idea', 'draft', 'scheduled', 'published'];

function postData(body, existing) {
  const title = clean(body?.title ?? existing?.title);
  if (!title) return { error: 'Dê um título ao post.' };
  const status = postStatuses.includes(body?.status) ? body.status : existing?.status || 'idea';
  let scheduledAt = clean(body?.scheduledAt ?? existing?.scheduledAt ?? existing?.scheduled_at);
  if (!scheduledAt) scheduledAt = localDT(new Date(Date.now() + 24 * 60 * 60 * 1000));
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(scheduledAt)) return { error: 'Informe uma data válida para o post.' };
  scheduledAt = scheduledAt.slice(0, 16);
  const campaignId = 'campaignId' in (body || {}) ? numOrNull(body.campaignId) : existing?.campaignId ?? existing?.campaign_id ?? null;
  if (campaignId && !get('SELECT id FROM campaigns WHERE id = ?', campaignId)) return { error: 'Campanha inválida.' };
  const assigneeId = 'assigneeId' in (body || {}) ? numOrNull(body.assigneeId) : existing?.assigneeId ?? existing?.assignee_id ?? null;
  if (assigneeId && !get('SELECT id FROM employees WHERE id = ?', assigneeId)) return { error: 'Responsável inválido.' };
  return {
    data: {
      title: title.slice(0, 180),
      channel: clean(body?.channel ?? existing?.channel).slice(0, 40) || 'Instagram',
      format: clean(body?.format ?? existing?.format).slice(0, 60) || 'Carrossel',
      status,
      scheduledAt,
      campaignId,
      assigneeId,
      caption: clean(body?.caption ?? existing?.caption).slice(0, 2200),
      likes: Math.max(0, Math.round(num(body?.likes ?? existing?.likes, 0))),
      reach: Math.max(0, Math.round(num(body?.reach ?? existing?.reach, 0))),
      clicks: Math.max(0, Math.round(num(body?.clicks ?? existing?.clicks, 0))),
    },
  };
}

app.post('/api/posts', requireAuth, (req, res) => {
  const parsed = postData(req.body, null);
  if (parsed.error) return fail(res, 400, parsed.error);
  const p = parsed.data;
  run(
    'INSERT INTO posts (title, channel, format, status, scheduled_at, campaign_id, assignee_id, caption, likes, reach, clicks, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    p.title, p.channel, p.format, p.status, p.scheduledAt, p.campaignId, p.assigneeId, p.caption, p.likes, p.reach, p.clicks, nowIso(),
  );
  res.status(201).json(getMarketing());
});

app.put('/api/posts/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = get('SELECT * FROM posts WHERE id = ?', id);
  if (!existing) return fail(res, 404, 'Post não encontrado.');
  const parsed = postData(req.body, existing);
  if (parsed.error) return fail(res, 400, parsed.error);
  const p = parsed.data;
  run(
    'UPDATE posts SET title = ?, channel = ?, format = ?, status = ?, scheduled_at = ?, campaign_id = ?, assignee_id = ?, caption = ?, likes = ?, reach = ?, clicks = ? WHERE id = ?',
    p.title, p.channel, p.format, p.status, p.scheduledAt, p.campaignId, p.assigneeId, p.caption, p.likes, p.reach, p.clicks, id,
  );
  res.json(getMarketing());
});

app.delete('/api/posts/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!get('SELECT id FROM posts WHERE id = ?', id)) return fail(res, 404, 'Post não encontrado.');
  run('DELETE FROM posts WHERE id = ?', id);
  res.json(getMarketing());
});

const campaignStatuses = ['planning', 'active', 'paused', 'completed'];

function campaignData(body, existing) {
  const name = clean(body?.name ?? existing?.name);
  if (!name) return { error: 'Dê um nome à campanha.' };
  const startDate = clean(body?.startDate ?? existing?.startDate ?? existing?.start_date) || null;
  const endDate = clean(body?.endDate ?? existing?.endDate ?? existing?.end_date) || null;
  if (startDate && endDate && endDate < startDate) return { error: 'A data de término deve ser posterior à de início.' };
  return {
    data: {
      name: name.slice(0, 160),
      objective: clean(body?.objective ?? existing?.objective).slice(0, 400),
      channel: clean(body?.channel ?? existing?.channel).slice(0, 40) || 'Instagram',
      budget: Math.max(0, num(body?.budget ?? existing?.budget, 0)),
      spent: Math.max(0, num(body?.spent ?? existing?.spent, 0)),
      startDate,
      endDate,
      status: campaignStatuses.includes(body?.status) ? body.status : existing?.status || 'planning',
      color: /^#[0-9a-fA-F]{6}$/.test(body?.color || '') ? body.color : existing?.color || '#a8f06a',
    },
  };
}

app.post('/api/campaigns', requireAuth, (req, res) => {
  const parsed = campaignData(req.body, null);
  if (parsed.error) return fail(res, 400, parsed.error);
  const c = parsed.data;
  run(
    'INSERT INTO campaigns (name, objective, channel, budget, spent, start_date, end_date, status, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    c.name, c.objective, c.channel, c.budget, c.spent, c.startDate, c.endDate, c.status, c.color, nowIso(),
  );
  res.status(201).json(getMarketing());
});

app.put('/api/campaigns/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = get('SELECT * FROM campaigns WHERE id = ?', id);
  if (!existing) return fail(res, 404, 'Campanha não encontrada.');
  const parsed = campaignData(req.body, existing);
  if (parsed.error) return fail(res, 400, parsed.error);
  const c = parsed.data;
  run(
    'UPDATE campaigns SET name = ?, objective = ?, channel = ?, budget = ?, spent = ?, start_date = ?, end_date = ?, status = ?, color = ? WHERE id = ?',
    c.name, c.objective, c.channel, c.budget, c.spent, c.startDate, c.endDate, c.status, c.color, id,
  );
  res.json(getMarketing());
});

app.delete('/api/campaigns/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!get('SELECT id FROM campaigns WHERE id = ?', id)) return fail(res, 404, 'Campanha não encontrada.');
  run('DELETE FROM campaigns WHERE id = ?', id);
  res.json(getMarketing());
});

// ─────────────────────────────────────────────── Dashboard & notifications
app.get('/api/dashboard', requireAuth, (_req, res) => {
  const today = dateStr();
  const settings = getSettings();
  const boards = getBoards();
  const transactions = getTransactions().map(mapTransaction);
  const calendar = getCalendar();
  const marketing = getMarketing();
  const employees = marketing.employees;
  const nowDT = localDT(new Date());
  const currentKey = today.slice(0, 7);

  // Last 6 months
  const months = [];
  for (let m = -5; m <= 0; m++) {
    const d = new Date(new Date().getFullYear(), new Date().getMonth() + m, 1);
    months.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  }
  const monthly = months.map((key) => {
    const rows = transactions.filter((t) => t.date.slice(0, 7) === key);
    return {
      key,
      income: rows.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
      expense: rows.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
    };
  });
  const prevMonth = months[months.length - 2];
  const currentMonthRows = transactions.filter((t) => t.date.slice(0, 7) === currentKey);
  const monthIncome = currentMonthRows.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const monthExpense = currentMonthRows.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const prevMonthIncome = transactions.filter((t) => t.type === 'income' && t.date.slice(0, 7) === prevMonth).reduce((s, t) => s + t.amount, 0);

  const catById = Object.fromEntries(calendar.categories.map((c) => [c.id, c]));
  const allTasks = boards.flatMap((b) => b.columns.flatMap((c) => c.tasks.map((t) => ({ ...t, columnTitle: c.title, isDone: c.isDone, boardName: b.name, boardColor: b.color }))));
  const doneTasks = allTasks.filter((t) => t.isDone);
  const openTasks = allTasks.filter((t) => !t.isDone);
  const priorityRank = { urgent: 0, high: 1, medium: 2, low: 3 };
  const focusTasks = [...openTasks]
    .sort((a, b) => (priorityRank[a.priority] ?? 9) - (priorityRank[b.priority] ?? 9) || String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')))
    .slice(0, 5);

  const nowDateObj = new Date();
  const weekAhead = new Date(nowDateObj.getFullYear(), nowDateObj.getMonth(), nowDateObj.getDate() + 7, 23, 59);
  const weekAheadStr = dateStr(weekAhead);
  const tasksDueWeek = openTasks.filter((t) => t.dueDate && t.dueDate >= today && t.dueDate <= weekAheadStr).length;
  const tasksOverdue = openTasks.filter((t) => t.dueDate && t.dueDate < today).length;

  const eventEnd = (e) => (e.allDay ? `${e.endAt.slice(0, 10)}T23:59` : e.endAt);
  const upcomingEvents = calendar.events
    .filter((e) => eventEnd(e) >= nowDT)
    .sort((a, b) => a.startAt.localeCompare(b.startAt))
    .slice(0, 4)
    .map((e) => ({ ...e, categoryName: catById[e.categoryId]?.name || '', categoryColor: catById[e.categoryId]?.color || '#9aa39c' }));

  const upcomingPosts = marketing.posts
    .filter((p) => p.status === 'scheduled')
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
    .slice(0, 4);
  const scheduledPosts = marketing.posts.filter((p) => p.status === 'scheduled').length;
  const publishedMonthPosts = marketing.posts.filter((p) => p.status === 'published' && p.scheduledAt.slice(0, 7) === currentKey);
  const reachMonth = publishedMonthPosts.reduce((s, p) => s + p.reach, 0);

  const activeEmployees = employees.filter((e) => e.status === 'active');
  const payroll = activeEmployees.reduce((s, e) => s + Number(e.salary), 0);
  const pendingReceivable = transactions.filter((t) => t.type === 'income' && t.status !== 'paid').reduce((s, t) => s + t.amount, 0);
  const pendingPayable = transactions.filter((t) => t.type === 'expense' && t.status !== 'paid').reduce((s, t) => s + t.amount, 0);
  const overduePayable = transactions.filter((t) => t.type === 'expense' && t.status === 'overdue').reduce((s, t) => s + t.amount, 0);

  const expenseByCategory = Object.entries(
    currentMonthRows.filter((t) => t.type === 'expense').reduce((acc, t) => {
      acc[t.category || 'Geral'] = (acc[t.category || 'Geral'] || 0) + t.amount;
      return acc;
    }, {}),
  ).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

  const boardProgress = boards.map((b) => {
    const tasks = b.columns.flatMap((c) => c.tasks.map((t) => ({ ...t, isDone: c.isDone })));
    return { id: b.id, name: b.name, color: b.color, total: tasks.length, done: tasks.filter((t) => t.isDone).length };
  });

  res.json({
    today,
    kpis: {
      monthIncome, monthExpense, monthProfit: monthIncome - monthExpense, prevMonthIncome,
      monthGoal: settings.monthlyGoal, totalTasks: allTasks.length, doneTasks: doneTasks.length,
      tasksDueWeek, tasksOverdue, scheduledPosts, publishedMonth: publishedMonthPosts.length, reachMonth,
      activeEmployees: activeEmployees.length, payroll, pendingReceivable, pendingPayable, overduePayable,
      activeCampaigns: marketing.campaigns.filter((c) => c.status === 'active').length,
    },
    monthly,
    upcomingEvents,
    focusTasks,
    recentTransactions: transactions.slice(0, 5),
    upcomingPosts,
    team: employees,
    boardProgress,
    expenseByCategory,
    campaigns: marketing.campaigns.map((c) => ({ id: c.id, name: c.name, color: c.color, status: c.status, budget: c.budget, spent: c.spent })),
  });
});

app.get('/api/notifications', requireAuth, (_req, res) => {
  const settings = getSettings();
  const flags = settings.notifications;
  const now = new Date();
  const nowDT = localDT(now);
  const today = dateStr(now);
  const in3 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 4);
  const limitDate = dateStr(in3);
  const items = [];

  if (flags.tasks) {
    const boards = getBoards();
    for (const b of boards) {
      for (const c of b.columns) {
        if (c.isDone) continue;
        for (const t of c.tasks) {
          if (!t.dueDate) continue;
          if (t.dueDate <= limitDate) {
            items.push({
              id: `task-${t.id}`, kind: 'task', title: t.title, date: t.dueDate, priority: t.priority,
              meta: { column: c.title, board: b.name, assignee: t.assigneeName || null, overdue: t.dueDate < today, today: t.dueDate === today },
            });
          }
        }
      }
    }
  }
  if (flags.events) {
    const cal = getCalendar();
    const catById = Object.fromEntries(cal.categories.map((c) => [c.id, c]));
    for (const e of cal.events) {
      const end = e.allDay ? `${e.endAt.slice(0, 10)}T23:59` : e.endAt;
      if (end >= nowDT && e.startAt.slice(0, 10) <= limitDate) {
        items.push({
          id: `event-${e.id}`, kind: 'event', title: e.title, date: e.allDay ? `${e.startAt.slice(0, 10)}T00:00` : e.startAt,
          meta: { allDay: e.allDay, location: e.location, category: catById[e.categoryId]?.name || '', color: catById[e.categoryId]?.color || '#9aa39c' },
        });
      }
    }
  }
  if (flags.finance) {
    const txs = getTransactions().map(mapTransaction);
    for (const t of txs) {
      if (t.status !== 'paid' && t.date <= limitDate) {
        items.push({
          id: `finance-${t.id}`, kind: 'finance', title: t.description, date: t.date,
          meta: { type: t.type, amount: t.amount, status: t.status, party: t.party },
        });
      }
    }
  }
  if (flags.marketing) {
    const crm = getCrm();
    const stageById = Object.fromEntries(crm.stages.map((s) => [s.id, s]));
    for (const d of crm.deals) {
      const stage = stageById[d.stageId];
      if (!d.dueDate || (stage && (stage.isWon || stage.isLost))) continue;
      if (d.dueDate <= limitDate) {
        items.push({
          id: `marketing-${d.id}`, kind: 'marketing', title: d.title, date: d.dueDate,
          meta: { channel: stage?.name || 'CRM', format: d.clientCompany || '', assignee: d.ownerName || null, scheduledAt: `${d.dueDate}T12:00` },
        });
      }
    }
  }
  items.sort((a, b) => a.date.localeCompare(b.date));
  res.json({ items: items.slice(0, 14), total: items.length });
});

// ─────────────────────────────────────────────── Export
app.get('/api/export', requireAuth, (req, res) => {
  const payload = {
    exportedAt: nowIso(),
    application: 'SystemFlow',
    profile: publicUser(req.user),
    settings: getSettings(),
    boards: getBoards(),
    calendar: getCalendar(),
    finance: getFinance(),
    marketing: getMarketing(),
  };
  res.setHeader('Content-Disposition', `attachment; filename="systemflow-backup-${dateStr()}.json"`);
  res.json(payload);
});

// ─────────────────────────────────────────────── Users & access control
function listUsers() {
  return all(`
    SELECT id, name, login_email AS loginEmail, recovery_email AS recoveryEmail, role, bio, phone, location,
           avatar, status_label AS statusLabel, status_icon AS statusIcon, status_color AS statusColor,
           approved, is_admin AS isAdmin, created_at AS createdAt
    FROM users
    ORDER BY is_admin DESC, approved ASC, name COLLATE NOCASE
  `).map((u) => ({ ...u, avatar: u.avatar || null, approved: Boolean(u.approved), isAdmin: Boolean(u.isAdmin) }));
}

function listUsersBasic() {
  return all('SELECT id, name, avatar, role, status_color AS statusColor FROM users ORDER BY name COLLATE NOCASE');
}

app.get('/api/users', requireAuth, (req, res) => {
  const users = listUsers();
  res.json({
    users,
    pending: users.filter((u) => !u.approved).length,
    canManage: Boolean(req.user.is_admin),
    currentUserId: req.user.id,
  });
});

app.post('/api/users', requireAdmin, (req, res) => {
  const name = clean(req.body?.name);
  const loginEmail = (clean(req.body?.loginEmail) || clean(req.body?.email)).toLowerCase();
  const recoveryEmail = (clean(req.body?.recoveryEmail) || loginEmail).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (name.length < 2) return fail(res, 400, 'Informe o nome do usuário.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail)) return fail(res, 400, 'Informe um e-mail de acesso válido.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recoveryEmail)) return fail(res, 400, 'Informe um e-mail de recuperação válido.');
  if (password.length < 6) return fail(res, 400, 'A senha precisa ter pelo menos 6 caracteres.');
  try {
    run(
      `INSERT INTO users (name, login_email, recovery_email, password_hash, role, bio, phone, location, avatar,
        status_label, status_icon, status_color, approved, is_admin, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 'Circle', '#a8f06a', ?, ?, ?)`,
      name.slice(0, 120),
      loginEmail,
      recoveryEmail,
      bcrypt.hashSync(password, 10),
      clean(req.body?.role).slice(0, 120),
      clean(req.body?.bio).slice(0, 600),
      clean(req.body?.phone).slice(0, 60),
      clean(req.body?.location).slice(0, 120),
      clean(req.body?.statusLabel).slice(0, 48) || 'Disponível',
      'approved' in (req.body || {}) ? bool(req.body.approved) : 1,
      bool(req.body?.isAdmin),
      nowIso(),
    );
  } catch (error) {
    if (String(error?.message || '').includes('UNIQUE')) return fail(res, 409, 'Este e-mail já está em uso por outra conta.');
    throw error;
  }
  res.status(201).json({ users: listUsers() });
});

app.put('/api/users/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const target = get('SELECT * FROM users WHERE id = ?', id);
  if (!target) return fail(res, 404, 'Usuário não encontrado.');
  const isSelf = id === req.user.id;
  const name = clean(req.body?.name ?? target.name);
  if (name.length < 2) return fail(res, 400, 'Informe o nome do usuário.');
  const loginEmail = (clean(req.body?.loginEmail ?? target.login_email)).toLowerCase();
  const recoveryEmail = (clean(req.body?.recoveryEmail ?? target.recovery_email)).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recoveryEmail)) {
    return fail(res, 400, 'Informe e-mails válidos.');
  }
  let nextAdmin = 'isAdmin' in (req.body || {}) ? bool(req.body.isAdmin) : Boolean(target.is_admin);
  let nextApproved = 'approved' in (req.body || {}) ? bool(req.body.approved) : Boolean(target.approved);
  const adminCount = get('SELECT COUNT(*) AS c FROM users WHERE is_admin = 1').c;
  if (isSelf && !nextAdmin) return fail(res, 400, 'Não podes remover o teu próprio acesso de administrador.');
  if (isSelf && !nextApproved) return fail(res, 400, 'Não podes remover a tua própria autorização.');
  if (target.is_admin && !nextAdmin && adminCount <= 1) return fail(res, 400, 'O sistema precisa de pelo menos um administrador.');
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (password && password.length < 6) return fail(res, 400, 'A senha precisa ter pelo menos 6 caracteres.');
  try {
    run(
      `UPDATE users SET name = ?, login_email = ?, recovery_email = ?, role = ?, bio = ?, phone = ?, location = ?,
        status_label = ?, status_color = '#a8f06a', approved = ?, is_admin = ? WHERE id = ?`,
      name.slice(0, 120), loginEmail, recoveryEmail,
      clean(req.body?.role ?? target.role).slice(0, 120),
      clean(req.body?.bio ?? target.bio).slice(0, 600),
      clean(req.body?.phone ?? target.phone).slice(0, 60),
      clean(req.body?.location ?? target.location).slice(0, 120),
      clean(req.body?.statusLabel ?? target.status_label).slice(0, 48) || 'Disponível',
      nextApproved ? 1 : 0, nextAdmin ? 1 : 0, id,
    );
    if (password) run('UPDATE users SET password_hash = ? WHERE id = ?', bcrypt.hashSync(password, 10), id);
  } catch (error) {
    if (String(error?.message || '').includes('UNIQUE')) return fail(res, 409, 'Este e-mail já está em uso por outra conta.');
    throw error;
  }
  if (target.approved && !nextApproved) run('DELETE FROM sessions WHERE user_id = ?', id);
  res.json({ users: listUsers() });
});

app.post('/api/users/:id/approve', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!get('SELECT id FROM users WHERE id = ?', id)) return fail(res, 404, 'Usuário não encontrado.');
  run('UPDATE users SET approved = 1 WHERE id = ?', id);
  res.json({ users: listUsers() });
});

app.post('/api/users/:id/kick', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return fail(res, 400, 'Não podes expulsar a tua própria conta.');
  const target = get('SELECT * FROM users WHERE id = ?', id);
  if (!target) return fail(res, 404, 'Usuário não encontrado.');
  if (target.is_admin && get('SELECT COUNT(*) AS c FROM users WHERE is_admin = 1').c <= 1) {
    return fail(res, 400, 'O sistema precisa de pelo menos um administrador.');
  }
  run('UPDATE users SET approved = 0 WHERE id = ?', id);
  run('DELETE FROM sessions WHERE user_id = ?', id);
  res.json({ users: listUsers() });
});

app.delete('/api/users/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return fail(res, 400, 'Não podes excluir a tua própria conta.');
  const target = get('SELECT * FROM users WHERE id = ?', id);
  if (!target) return fail(res, 404, 'Usuário não encontrado.');
  if (target.is_admin && get('SELECT COUNT(*) AS c FROM users WHERE is_admin = 1').c <= 1) {
    return fail(res, 400, 'O sistema precisa de pelo menos um administrador.');
  }
  run('DELETE FROM sessions WHERE user_id = ?', id);
  run('DELETE FROM users WHERE id = ?', id);
  res.json({ users: listUsers() });
});

// ─────────────────────────────────────────────── Clients
const CLIENT_STATUSES = ['active', 'onboarding', 'paused', 'churned'];

function parseListField(value) {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,;\n]/) : [];
  return list.map((v) => clean(String(v))).filter(Boolean).map((v) => v.slice(0, 80)).slice(0, 24);
}

function mapClient(row) {
  if (!row) return null;
  return {
    ...row,
    monthlyFee: Number(row.monthlyFee) || 0,
    budget: Number(row.budget) || 0,
    services: safeJson(row.services),
    tools: safeJson(row.tools),
    tags: safeJson(row.tags),
  };
}

function listClients() {
  return all(`
    SELECT id, company, name, email, phone, status, segment, monthly_fee AS monthlyFee, budget,
           services, tools, tags, contract_start AS contractStart, contract_end AS contractEnd,
           notes, color, created_at AS createdAt
    FROM clients ORDER BY company COLLATE NOCASE
  `).map(mapClient);
}

function clientData(body, existing) {
  const company = clean(body?.company ?? existing?.company);
  if (!company) return { error: 'Informe o nome da empresa.' };
  const status = CLIENT_STATUSES.includes(body?.status) ? body.status : existing?.status || 'active';
  const color = /^#[0-9a-fA-F]{6}$/.test(body?.color || '') ? body.color : existing?.color || '#a8f06a';
  return {
    data: {
      company: company.slice(0, 140),
      name: clean(body?.name ?? existing?.name).slice(0, 140),
      email: clean(body?.email ?? existing?.email).slice(0, 160),
      phone: clean(body?.phone ?? existing?.phone).slice(0, 60),
      status,
      segment: clean(body?.segment ?? existing?.segment).slice(0, 100),
      monthlyFee: Math.max(0, num(body?.monthlyFee ?? existing?.monthlyFee, 0)),
      budget: Math.max(0, num(body?.budget ?? existing?.budget, 0)),
      services: JSON.stringify('services' in (body || {}) ? parseListField(body.services) : existing?.services ? safeJson(existing.services) : []),
      tools: JSON.stringify('tools' in (body || {}) ? parseListField(body.tools) : existing?.tools ? safeJson(existing.tools) : []),
      tags: JSON.stringify('tags' in (body || {}) ? parseListField(body.tags) : existing?.tags ? safeJson(existing.tags) : []),
      contractStart: clean(body?.contractStart ?? existing?.contractStart ?? existing?.contract_start) || null,
      contractEnd: clean(body?.contractEnd ?? existing?.contractEnd ?? existing?.contract_end) || null,
      notes: clean(body?.notes ?? existing?.notes).slice(0, 1600),
      color,
    },
  };
}

app.get('/api/clients', requireAuth, (_req, res) => res.json({ clients: listClients() }));

app.post('/api/clients', requireAuth, (req, res) => {
  const parsed = clientData(req.body, null);
  if (parsed.error) return fail(res, 400, parsed.error);
  const c = parsed.data;
  run(
    `INSERT INTO clients (company, name, email, phone, status, segment, monthly_fee, budget, services, tools, tags,
      contract_start, contract_end, notes, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    c.company, c.name, c.email, c.phone, c.status, c.segment, c.monthlyFee, c.budget, c.services, c.tools, c.tags,
    c.contractStart, c.contractEnd, c.notes, c.color, nowIso(),
  );
  res.status(201).json({ clients: listClients() });
});

app.put('/api/clients/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = get(
    `SELECT id, company, name, email, phone, status, segment, monthly_fee AS monthlyFee, budget,
      services, tools, tags, contract_start AS contractStart, contract_end AS contractEnd, notes, color FROM clients WHERE id = ?`,
    id,
  );
  if (!existing) return fail(res, 404, 'Cliente não encontrado.');
  const parsed = clientData(req.body, existing);
  if (parsed.error) return fail(res, 400, parsed.error);
  const c = parsed.data;
  run(
    `UPDATE clients SET company = ?, name = ?, email = ?, phone = ?, status = ?, segment = ?, monthly_fee = ?, budget = ?,
      services = ?, tools = ?, tags = ?, contract_start = ?, contract_end = ?, notes = ?, color = ? WHERE id = ?`,
    c.company, c.name, c.email, c.phone, c.status, c.segment, c.monthlyFee, c.budget, c.services, c.tools, c.tags,
    c.contractStart, c.contractEnd, c.notes, c.color, id,
  );
  res.json({ clients: listClients() });
});

app.delete('/api/clients/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!get('SELECT id FROM clients WHERE id = ?', id)) return fail(res, 404, 'Cliente não encontrado.');
  run('DELETE FROM clients WHERE id = ?', id);
  res.json({ clients: listClients() });
});

// ─────────────────────────────────────────────── CRM
const DEAL_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const ACTIVITY_KINDS = ['note', 'call', 'meeting', 'email', 'whatsapp', 'proposal', 'task'];

function getCrm() {
  const stages = all('SELECT id, name, color, position, is_won AS isWon, is_lost AS isLost FROM crm_stages ORDER BY position, id')
    .map((s) => ({ ...s, isWon: Boolean(s.isWon), isLost: Boolean(s.isLost) }));
  const deals = all(`
    SELECT d.id, d.title, d.client_id AS clientId, d.stage_id AS stageId, d.owner_id AS ownerId, d.value,
           d.priority, d.due_date AS dueDate, d.notes, d.position, d.created_at AS createdAt,
           c.company AS clientCompany, c.name AS clientName, c.color AS clientColor, c.monthly_fee AS clientFee,
           u.name AS ownerName, u.avatar AS ownerAvatar
    FROM crm_deals d
    LEFT JOIN clients c ON c.id = d.client_id
    LEFT JOIN users u ON u.id = d.owner_id
    ORDER BY d.position, d.id
  `).map((d) => ({ ...d, value: Number(d.value) || 0 }));
  const activities = all(`
    SELECT a.id, a.deal_id AS dealId, a.client_id AS clientId, a.kind, a.title, a.note,
           a.happened_at AS happenedAt, a.created_by AS createdBy, a.created_at AS createdAt,
           u.name AS authorName, d.title AS dealTitle, c.company AS clientCompany
    FROM crm_activities a
    LEFT JOIN users u ON u.id = a.created_by
    LEFT JOIN crm_deals d ON d.id = a.deal_id
    LEFT JOIN clients c ON c.id = a.client_id
    ORDER BY a.happened_at DESC, a.id DESC
  `);
  return { stages, deals, activities, clients: listClients(), users: listUsersBasic() };
}

app.get('/api/crm', requireAuth, (_req, res) => res.json(getCrm()));

app.put('/api/crm/stages/reorder', requireAuth, (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
  const existing = all('SELECT id FROM crm_stages').map((s) => s.id);
  if (ids.length !== existing.length || !ids.every((id) => existing.includes(id))) {
    return fail(res, 400, 'Ordem de colunas inválida.');
  }
  ids.forEach((id, i) => run('UPDATE crm_stages SET position = ? WHERE id = ?', i, id));
  res.json(getCrm());
});

app.post('/api/crm/stages', requireAuth, (req, res) => {
  const name = clean(req.body?.name);
  if (!name) return fail(res, 400, 'Dê um nome à coluna.');
  const nextPos = (get('SELECT COALESCE(MAX(position), -1) AS m FROM crm_stages').m || 0) + 1;
  const color = /^#[0-9a-fA-F]{6}$/.test(req.body?.color || '') ? req.body.color : '#a8f06a';
  const isLost = bool(req.body?.isLost);
  const isWon = isLost ? 0 : bool(req.body?.isWon);
  run('INSERT INTO crm_stages (name, color, position, is_won, is_lost) VALUES (?, ?, ?, ?, ?)', name.slice(0, 80), color, nextPos, isWon, isLost);
  res.status(201).json(getCrm());
});

app.put('/api/crm/stages/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const stage = get('SELECT * FROM crm_stages WHERE id = ?', id);
  if (!stage) return fail(res, 404, 'Coluna não encontrada.');
  const name = clean(req.body?.name ?? stage.name);
  if (!name) return fail(res, 400, 'Dê um nome à coluna.');
  const color = /^#[0-9a-fA-F]{6}$/.test(req.body?.color || '') ? req.body.color : stage.color;
  const isLost = 'isLost' in (req.body || {}) ? bool(req.body.isLost) : Boolean(stage.is_lost);
  const isWon = isLost ? 0 : 'isWon' in (req.body || {}) ? bool(req.body.isWon) : Boolean(stage.is_won);
  run('UPDATE crm_stages SET name = ?, color = ?, is_won = ?, is_lost = ? WHERE id = ?', name.slice(0, 80), color, isWon, isLost, id);
  res.json(getCrm());
});

app.delete('/api/crm/stages/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const stage = get('SELECT * FROM crm_stages WHERE id = ?', id);
  if (!stage) return fail(res, 404, 'Coluna não encontrada.');
  const others = all('SELECT id FROM crm_stages WHERE id <> ? ORDER BY position, id', id);
  if (!others.length) return fail(res, 400, 'O CRM precisa de pelo menos uma coluna.');
  run('UPDATE crm_deals SET stage_id = ? WHERE stage_id = ?', others[0].id, id);
  run('DELETE FROM crm_stages WHERE id = ?', id);
  all('SELECT id FROM crm_stages ORDER BY position, id').forEach((s, i) => run('UPDATE crm_stages SET position = ? WHERE id = ?', i, s.id));
  res.json(getCrm());
});

function dealData(body, existing) {
  const title = clean(body?.title ?? existing?.title);
  if (!title) return { error: 'Dê um título à oportunidade.' };
  const stages = all('SELECT id FROM crm_stages ORDER BY position, id');
  if (!stages.length) return { error: 'Crie pelo menos uma coluna no CRM.' };
  const stageId = 'stageId' in (body || {}) ? numOrNull(body.stageId) : existing?.stageId ?? existing?.stage_id ?? stages[0].id;
  if (!stageId || !stages.some((s) => s.id === stageId)) return { error: 'Selecione uma coluna válida.' };
  const clientId = 'clientId' in (body || {}) ? numOrNull(body.clientId) : existing?.clientId ?? existing?.client_id ?? null;
  if (clientId && !get('SELECT id FROM clients WHERE id = ?', clientId)) return { error: 'Cliente inválido.' };
  const ownerId = 'ownerId' in (body || {}) ? numOrNull(body.ownerId) : existing?.ownerId ?? existing?.owner_id ?? null;
  if (ownerId && !get('SELECT id FROM users WHERE id = ?', ownerId)) return { error: 'Responsável inválido.' };
  return {
    data: {
      title: title.slice(0, 160),
      stageId,
      clientId,
      ownerId,
      value: Math.max(0, num(body?.value ?? existing?.value, 0)),
      priority: DEAL_PRIORITIES.includes(body?.priority) ? body.priority : existing?.priority || 'medium',
      dueDate: clean(body?.dueDate ?? existing?.dueDate ?? existing?.due_date) || null,
      notes: clean(body?.notes ?? existing?.notes).slice(0, 2000),
    },
  };
}

app.post('/api/crm/deals', requireAuth, (req, res) => {
  const parsed = dealData(req.body, null);
  if (parsed.error) return fail(res, 400, parsed.error);
  const d = parsed.data;
  const nextPos = (get('SELECT COALESCE(MAX(position), -1) AS m FROM crm_deals WHERE stage_id = ?', d.stageId).m || 0) + 1;
  run(
    `INSERT INTO crm_deals (title, client_id, stage_id, owner_id, value, priority, due_date, notes, position, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    d.title, d.clientId, d.stageId, d.ownerId, d.value, d.priority, d.dueDate, d.notes, nextPos, nowIso(),
  );
  res.status(201).json(getCrm());
});

app.put('/api/crm/deals/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = get('SELECT * FROM crm_deals WHERE id = ?', id);
  if (!existing) return fail(res, 404, 'Oportunidade não encontrada.');
  const parsed = dealData(req.body, existing);
  if (parsed.error) return fail(res, 400, parsed.error);
  const d = parsed.data;
  run(
    `UPDATE crm_deals SET title = ?, client_id = ?, stage_id = ?, owner_id = ?, value = ?, priority = ?, due_date = ?, notes = ? WHERE id = ?`,
    d.title, d.clientId, d.stageId, d.ownerId, d.value, d.priority, d.dueDate, d.notes, id,
  );
  res.json(getCrm());
});

app.delete('/api/crm/deals/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!get('SELECT id FROM crm_deals WHERE id = ?', id)) return fail(res, 404, 'Oportunidade não encontrada.');
  run('DELETE FROM crm_deals WHERE id = ?', id);
  res.json(getCrm());
});

app.post('/api/crm/activities', requireAuth, (req, res) => {
  const title = clean(req.body?.title);
  if (!title) return fail(res, 400, 'Dê um título à atividade.');
  const dealId = numOrNull(req.body?.dealId);
  let clientId = numOrNull(req.body?.clientId);
  const deal = dealId ? get('SELECT * FROM crm_deals WHERE id = ?', dealId) : null;
  if (dealId && !deal) return fail(res, 400, 'Oportunidade inválida.');
  if (!clientId && deal) clientId = deal.client_id;
  if (!dealId && !clientId) return fail(res, 400, 'Associe a atividade a um cliente ou oportunidade.');
  if (clientId && !get('SELECT id FROM clients WHERE id = ?', clientId)) return fail(res, 400, 'Cliente inválido.');
  const kind = ACTIVITY_KINDS.includes(req.body?.kind) ? req.body.kind : 'note';
  run(
    `INSERT INTO crm_activities (deal_id, client_id, kind, title, note, happened_at, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    dealId, clientId, kind, title.slice(0, 160), clean(req.body?.note).slice(0, 1600),
    clean(req.body?.happenedAt) || dateStr(), req.user.id, nowIso(),
  );
  res.status(201).json(getCrm());
});

app.delete('/api/crm/activities/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!get('SELECT id FROM crm_activities WHERE id = ?', id)) return fail(res, 404, 'Atividade não encontrada.');
  run('DELETE FROM crm_activities WHERE id = ?', id);
  res.json(getCrm());
});

// ─────────────────────────────────────────────── Chat
function chatMember(roomId, userId) {
  return get('SELECT * FROM chat_members WHERE room_id = ? AND user_id = ?', roomId, userId);
}

function chatMembers(roomId) {
  return all(`
    SELECT m.user_id AS userId, m.nickname, m.label, m.joined_at AS joinedAt, u.name, u.avatar, u.role,
           u.status_color AS statusColor
    FROM chat_members m JOIN users u ON u.id = m.user_id
    WHERE m.room_id = ? ORDER BY m.joined_at, u.name COLLATE NOCASE
  `, roomId);
}

function chatMessages(roomId) {
  return all(`
    SELECT m.id, m.room_id AS roomId, m.user_id AS userId, m.body, m.attachment,
           m.attachment_type AS attachmentType, m.attachment_name AS attachmentName, m.background,
           m.edited_at AS editedAt, m.created_at AS createdAt,
           u.name AS senderName, u.avatar AS senderAvatar, u.status_color AS senderColor
    FROM chat_messages m LEFT JOIN users u ON u.id = m.user_id
    WHERE m.room_id = ? ORDER BY m.id
  `, roomId).map((m) => ({ ...m, senderName: m.senderName || 'Conta removida' }));
}

function mapChatMessage(row) {
  return {
    id: row.id, roomId: row.room_id, userId: row.user_id, body: row.body, attachment: row.attachment,
    attachmentType: row.attachment_type, attachmentName: row.attachment_name, background: row.background,
    editedAt: row.edited_at, createdAt: row.created_at,
  };
}

function listChatRooms(userId) {
  const rooms = all(`
    SELECT r.id, r.name, r.kind, r.created_by AS createdBy, r.created_at AS createdAt
    FROM chat_rooms r JOIN chat_members cm ON cm.room_id = r.id AND cm.user_id = ?
  `, userId);
  return rooms.map((r) => {
    const members = chatMembers(r.id);
    const last = get(`
      SELECT m.id, m.body, m.attachment_type AS attachmentType, m.attachment_name AS attachmentName,
             m.created_at AS createdAt, m.user_id AS userId, u.name AS senderName
      FROM chat_messages m LEFT JOIN users u ON u.id = m.user_id
      WHERE m.room_id = ? ORDER BY m.id DESC LIMIT 1
    `, r.id);
    const unread = Number(get(`
      SELECT COUNT(*) AS c FROM chat_messages m
      WHERE m.room_id = ? AND COALESCE(m.user_id, 0) <> ?
        AND m.created_at > COALESCE((SELECT last_read_at FROM chat_reads WHERE room_id = ? AND user_id = ?), '')
    `, r.id, userId, r.id, userId).c) || 0;
    const other = r.kind === 'direct' ? members.find((m) => m.userId !== userId) : null;
    const mine = members.find((m) => m.userId === userId);
    return {
      ...r,
      members,
      lastMessage: last || null,
      unread,
      displayName: r.kind === 'direct' ? other?.nickname || other?.name || 'Conversa' : r.name || 'Novo grupo',
      displayColor: other?.statusColor || '#a8f06a',
      myNickname: mine?.nickname || '',
      myLabel: mine?.label || '',
    };
  }).sort((a, b) => String(b.lastMessage?.createdAt || b.createdAt).localeCompare(String(a.lastMessage?.createdAt || a.createdAt)));
}

app.get('/api/chat/rooms', requireAuth, (req, res) => res.json({ rooms: listChatRooms(req.user.id) }));

app.get('/api/chat/summary', requireAuth, (req, res) => {
  const rooms = listChatRooms(req.user.id);
  res.json({ unread: rooms.reduce((s, r) => s + r.unread, 0), rooms: rooms.length });
});

app.post('/api/chat/rooms', requireAuth, (req, res) => {
  const kind = req.body?.kind === 'group' ? 'group' : 'direct';
  let memberIds = Array.isArray(req.body?.memberIds) ? req.body.memberIds.map(Number).filter((n) => Number.isFinite(n) && n > 0) : [];
  memberIds = [...new Set(memberIds.filter((id) => id !== req.user.id))];
  if (kind === 'direct') {
    if (memberIds.length !== 1) return fail(res, 400, 'Escolha uma pessoa para iniciar a conversa.');
    const other = memberIds[0];
    if (!get('SELECT id FROM users WHERE id = ?', other)) return fail(res, 400, 'Usuário inválido.');
    const existing = get(`
      SELECT r.id FROM chat_rooms r
      JOIN chat_members a ON a.room_id = r.id AND a.user_id = ?
      JOIN chat_members b ON b.room_id = r.id AND b.user_id = ?
      WHERE r.kind = 'direct' LIMIT 1
    `, req.user.id, other);
    if (existing) return res.json({ rooms: listChatRooms(req.user.id), roomId: existing.id });
    const created = nowIso();
    const roomId = run('INSERT INTO chat_rooms (name, kind, created_by, created_at) VALUES (?, ?, ?, ?)', '', 'direct', req.user.id, created).lastInsertRowid;
    run('INSERT INTO chat_members (room_id, user_id, nickname, label, joined_at) VALUES (?, ?, ?, ?, ?)', roomId, req.user.id, '', '', created);
    run('INSERT INTO chat_members (room_id, user_id, nickname, label, joined_at) VALUES (?, ?, ?, ?, ?)', roomId, other, '', '', created);
    return res.status(201).json({ rooms: listChatRooms(req.user.id), roomId });
  }
  const name = clean(req.body?.name).slice(0, 80) || 'Novo grupo';
  if (!memberIds.length) return fail(res, 400, 'Escolha pelo menos uma pessoa para o grupo.');
  for (const id of memberIds) if (!get('SELECT id FROM users WHERE id = ?', id)) return fail(res, 400, 'Um dos membros é inválido.');
  const created = nowIso();
  const roomId = run('INSERT INTO chat_rooms (name, kind, created_by, created_at) VALUES (?, ?, ?, ?)', name, 'group', req.user.id, created).lastInsertRowid;
  run('INSERT INTO chat_members (room_id, user_id, nickname, label, joined_at) VALUES (?, ?, ?, ?, ?)', roomId, req.user.id, '', '', created);
  memberIds.forEach((id) => run('INSERT INTO chat_members (room_id, user_id, nickname, label, joined_at) VALUES (?, ?, ?, ?, ?)', roomId, id, '', '', created));
  res.status(201).json({ rooms: listChatRooms(req.user.id), roomId });
});

app.put('/api/chat/rooms/:id', requireAuth, (req, res) => {
  const roomId = Number(req.params.id);
  const room = get('SELECT * FROM chat_rooms WHERE id = ?', roomId);
  if (!room) return fail(res, 404, 'Conversa não encontrada.');
  if (!chatMember(roomId, req.user.id)) return fail(res, 403, 'Não participas desta conversa.');
  const canManage = Boolean(req.user.is_admin) || room.created_by === req.user.id;

  if (req.body?.name !== undefined && room.kind === 'group') {
    if (!canManage) return fail(res, 403, 'Só quem criou o grupo pode mudar o nome.');
    const name = clean(req.body.name).slice(0, 80);
    if (!name) return fail(res, 400, 'O grupo precisa de um nome.');
    run('UPDATE chat_rooms SET name = ? WHERE id = ?', name, roomId);
  }
  if (Array.isArray(req.body?.members)) {
    for (const entry of req.body.members) {
      const userId = Number(entry?.userId);
      if (!chatMember(roomId, userId)) continue;
      if (!canManage && userId !== req.user.id) continue;
      if ('nickname' in (entry || {})) {
        run('UPDATE chat_members SET nickname = ? WHERE room_id = ? AND user_id = ?', clean(entry.nickname).slice(0, 40), roomId, userId);
      }
      if ('label' in (entry || {})) {
        run('UPDATE chat_members SET label = ? WHERE room_id = ? AND user_id = ?', clean(entry.label).slice(0, 30), roomId, userId);
      }
    }
  }
  if (Array.isArray(req.body?.addMemberIds)) {
    if (!canManage) return fail(res, 403, 'Só quem criou o grupo pode adicionar membros.');
    for (const raw of req.body.addMemberIds) {
      const userId = Number(raw);
      if (!userId || chatMember(roomId, userId)) continue;
      if (!get('SELECT id FROM users WHERE id = ?', userId)) continue;
      run('INSERT INTO chat_members (room_id, user_id, nickname, label, joined_at) VALUES (?, ?, ?, ?, ?)', roomId, userId, '', '', nowIso());
    }
  }
  res.json({ rooms: listChatRooms(req.user.id) });
});

app.delete('/api/chat/rooms/:id', requireAuth, (req, res) => {
  const roomId = Number(req.params.id);
  const room = get('SELECT * FROM chat_rooms WHERE id = ?', roomId);
  if (!room) return fail(res, 404, 'Conversa não encontrada.');
  if (!req.user.is_admin && room.created_by !== req.user.id) return fail(res, 403, 'Só quem criou a conversa pode excluí-la.');
  run('DELETE FROM chat_rooms WHERE id = ?', roomId);
  res.json({ rooms: listChatRooms(req.user.id) });
});

app.get('/api/chat/rooms/:id/messages', requireAuth, (req, res) => {
  const roomId = Number(req.params.id);
  if (!get('SELECT id FROM chat_rooms WHERE id = ?', roomId)) return fail(res, 404, 'Conversa não encontrada.');
  if (!chatMember(roomId, req.user.id)) return fail(res, 403, 'Não participas desta conversa.');
  res.json({ messages: chatMessages(roomId) });
});

app.post('/api/chat/rooms/:id/messages', requireAuth, (req, res) => {
  const roomId = Number(req.params.id);
  if (!get('SELECT id FROM chat_rooms WHERE id = ?', roomId)) return fail(res, 404, 'Conversa não encontrada.');
  if (!chatMember(roomId, req.user.id)) return fail(res, 403, 'Não participas desta conversa.');
  const body = clean(req.body?.body).slice(0, 4000);
  let attachment = typeof req.body?.attachment === 'string' && req.body.attachment ? req.body.attachment : null;
  if (attachment && attachment.length > 7_200_000) return fail(res, 413, 'O arquivo é muito grande. Use até 5 MB.');
  let attachmentType = '';
  if (attachment) {
    if (!/^data:(image|video)\//.test(attachment)) return fail(res, 400, 'Formato de arquivo inválido.');
    attachmentType = attachment.startsWith('data:video/') ? 'video' : 'image';
  }
  if (!body && !attachment) return fail(res, 400, 'Escreve uma mensagem ou anexa uma foto/vídeo.');
  const background = /^#[0-9a-fA-F]{6}$/.test(req.body?.background || '') ? req.body.background : '';
  const created = nowIso();
  const id = run(
    `INSERT INTO chat_messages (room_id, user_id, body, attachment, attachment_type, attachment_name, background, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    roomId, req.user.id, body, attachment, attachmentType, clean(req.body?.attachmentName).slice(0, 120), background, created,
  ).lastInsertRowid;
  run(
    `INSERT INTO chat_reads (room_id, user_id, last_read_at) VALUES (?, ?, ?)
     ON CONFLICT(room_id, user_id) DO UPDATE SET last_read_at = excluded.last_read_at`,
    roomId, req.user.id, created,
  );
  const row = get(`
    SELECT m.id, m.room_id, m.user_id, m.body, m.attachment, m.attachment_type, m.attachment_name, m.background,
           m.edited_at, m.created_at, u.name AS sender_name
    FROM chat_messages m LEFT JOIN users u ON u.id = m.user_id WHERE m.id = ?
  `, id);
  res.status(201).json({ message: mapChatMessage(row), rooms: listChatRooms(req.user.id) });
});

app.put('/api/chat/messages/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const msg = get('SELECT * FROM chat_messages WHERE id = ?', id);
  if (!msg) return fail(res, 404, 'Mensagem não encontrada.');
  if (msg.user_id !== req.user.id) return fail(res, 403, 'Só podes editar as tuas mensagens.');
  const body = 'body' in (req.body || {}) ? clean(req.body.body).slice(0, 4000) : msg.body;
  const background = 'background' in (req.body || {})
    ? (/^#[0-9a-fA-F]{6}$/.test(req.body.background || '') ? req.body.background : '')
    : msg.background;
  if (!body && !msg.attachment) return fail(res, 400, 'A mensagem não pode ficar vazia.');
  run('UPDATE chat_messages SET body = ?, background = ?, edited_at = ? WHERE id = ?', body, background, nowIso(), id);
  res.json({ messages: chatMessages(msg.room_id) });
});

app.delete('/api/chat/messages/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const msg = get('SELECT * FROM chat_messages WHERE id = ?', id);
  if (!msg) return fail(res, 404, 'Mensagem não encontrada.');
  if (msg.user_id !== req.user.id && !req.user.is_admin) return fail(res, 403, 'Sem permissão para apagar esta mensagem.');
  run('DELETE FROM chat_messages WHERE id = ?', id);
  res.json({ messages: chatMessages(msg.room_id) });
});

app.post('/api/chat/rooms/:id/read', requireAuth, (req, res) => {
  const roomId = Number(req.params.id);
  if (!chatMember(roomId, req.user.id)) return fail(res, 403, 'Não participas desta conversa.');
  run(
    `INSERT INTO chat_reads (room_id, user_id, last_read_at) VALUES (?, ?, ?)
     ON CONFLICT(room_id, user_id) DO UPDATE SET last_read_at = excluded.last_read_at`,
    roomId, req.user.id, nowIso(),
  );
  res.json({ ok: true });
});

// ─────────────────────────────────────────────── AI assistant (demo over real data)
function aiOverview(req) {
  const today = dateStr();
  const currentKey = today.slice(0, 7);
  const settings = getSettings();
  const transactions = getTransactions().map(mapTransaction);
  const monthRows = transactions.filter((t) => t.date.slice(0, 7) === currentKey);
  const monthIncome = monthRows.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const monthExpense = monthRows.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const pendingReceivable = transactions.filter((t) => t.type === 'income' && t.status !== 'paid').reduce((s, t) => s + t.amount, 0);
  const pendingPayable = transactions.filter((t) => t.type === 'expense' && t.status !== 'paid').reduce((s, t) => s + t.amount, 0);
  const overduePayable = transactions.filter((t) => t.type === 'expense' && t.status === 'overdue').reduce((s, t) => s + t.amount, 0);
  const overdueReceivable = transactions.filter((t) => t.type === 'income' && t.status === 'overdue').reduce((s, t) => s + t.amount, 0);

  const boards = getBoards();
  const allTasks = boards.flatMap((b) => b.columns.flatMap((c) => c.tasks.map((t) => ({ ...t, columnTitle: c.title, isDone: c.isDone, boardName: b.name }))));
  const openTasks = allTasks.filter((t) => !t.isDone);
  const tasksOverdue = openTasks.filter((t) => t.dueDate && t.dueDate < today);
  const weekAhead = dateAt(7);
  const tasksDueWeek = openTasks.filter((t) => t.dueDate && t.dueDate >= today && t.dueDate <= weekAhead);

  const calendar = getCalendar();
  const events = calendar.events.filter((e) => (e.allDay ? `${e.endAt.slice(0, 10)}T23:59` : e.endAt) >= localDT(new Date()));
  const upcomingEvents = events.slice(0, 3);
  const upcomingNext7 = events.filter((e) => e.startAt.slice(0, 10) <= weekAhead);

  const clients = listClients();
  const activeClients = clients.filter((c) => c.status === 'active');
  const mrr = activeClients.reduce((s, c) => s + c.monthlyFee, 0);
  const managedBudget = activeClients.reduce((s, c) => s + c.budget, 0);
  const overdueFollowup = activeClients.filter((c) => c.status === 'onboarding').length;

  const crm = getCrm();
  const stageById = Object.fromEntries(crm.stages.map((s) => [s.id, s]));
  const openDeals = crm.deals.filter((d) => { const s = stageById[d.stageId]; return s && !s.isWon && !s.isLost; });
  const wonDeals = crm.deals.filter((d) => stageById[d.stageId]?.isWon);
  const pipelineValue = openDeals.reduce((s, d) => s + d.value, 0);
  const wonValue = wonDeals.reduce((s, d) => s + d.value, 0);

  const rooms = listChatRooms(req.user.id);
  const unreadChat = rooms.reduce((s, r) => s + r.unread, 0);
  const employees = getEmployees();
  const activeEmployees = employees.filter((e) => e.status === 'active');

  const insights = [];
  if (tasksOverdue.length) insights.push({ tone: 'warn', text: `${tasksOverdue.length} tarefa(s) atrasada(s): ${tasksOverdue.slice(0, 3).map((t) => t.title).join(', ')}.` });
  else insights.push({ tone: 'good', text: 'Nenhuma tarefa atrasada. O fluxo está em dia.' });
  if (overduePayable > 0) insights.push({ tone: 'warn', text: `Existem ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(overduePayable)} em contas a pagar vencidas.` });
  if (pendingReceivable > 0) insights.push({ tone: 'info', text: `${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(pendingReceivable)} a receber de clientes. Vale um follow-up hoje.` });
  if (openDeals.length) insights.push({ tone: 'info', text: `CRM com ${openDeals.length} oportunidade(s) abertas, somando ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(pipelineValue)} em pipeline.` });
  if (overdueFollowup > 0) insights.push({ tone: 'warn', text: `${overdueFollowup} cliente(s) em onboarding à espera de conclusão.` });
  const goal = Number(settings.monthlyGoal) || 0;
  if (goal > 0) {
    const pct = Math.round((monthIncome / goal) * 100);
    insights.push({ tone: pct >= 100 ? 'good' : pct >= 60 ? 'info' : 'warn', text: `Meta do mês em ${pct}% (${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(monthIncome)} de ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(goal)}).` });
  }

  return {
    today,
    kpis: {
      monthIncome, monthExpense, monthProfit: monthIncome - monthExpense, monthGoal: goal,
      pendingReceivable, pendingPayable, overduePayable, overdueReceivable,
      totalTasks: allTasks.length, openTasks: openTasks.length, tasksOverdue: tasksOverdue.length, tasksDueWeek: tasksDueWeek.length,
      upcomingEvents: events.length,
      clients: clients.length, activeClients: activeClients.length, mrr, managedBudget,
      openDeals: openDeals.length, pipelineValue, wonDeals: wonDeals.length, wonValue,
      unreadChat, rooms: rooms.length, activeEmployees: activeEmployees.length,
    },
    overdueTasks: tasksOverdue.slice(0, 5).map((t) => ({ id: t.id, title: t.title, dueDate: t.dueDate, boardName: t.boardName, columnTitle: t.columnTitle })),
    upcomingEvents: upcomingEvents.map((e) => ({ id: e.id, title: e.title, startAt: e.startAt, location: e.location })),
    upcomingNext7: upcomingNext7.length,
    topClients: activeClients.sort((a, b) => b.monthlyFee - a.monthlyFee).slice(0, 4).map((c) => ({ id: c.id, company: c.company, monthlyFee: c.monthlyFee, budget: c.budget, services: c.services })),
    openDeals: openDeals.slice(0, 5).map((d) => ({ id: d.id, title: d.title, clientCompany: d.clientCompany, value: d.value, stage: stageById[d.stageId]?.name || '' })),
    insights,
  };
}

function aiReply(message, o, user) {
  const q = String(message || '').toLowerCase();
  const money = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(Number(v) || 0);
  const has = (...words) => words.some((w) => q.includes(w));
  const firstName = (user.name || '').split(' ')[0];
  const first = `Olá, ${firstName}. `;
  const blocks = [];

  if (has('financeiro', 'faturamento', 'receita', 'dinheiro', 'caixa', 'lucro', 'margem', 'pagar', 'receber', 'meta')) {
    const margin = o.kpis.monthIncome > 0 ? Math.round((o.kpis.monthProfit / o.kpis.monthIncome) * 100) : 0;
    blocks.push(
      `Financeiro deste mês: entradas de ${money(o.kpis.monthIncome)}, saídas de ${money(o.kpis.monthExpense)} e resultado de ${money(o.kpis.monthProfit)} (margem de ${margin}%).\n` +
      `Há ${money(o.kpis.pendingReceivable)} a receber e ${money(o.kpis.pendingPayable)} a pagar. Em atraso: ${money(o.kpis.overduePayable)} em contas a pagar e ${money(o.kpis.overdueReceivable)} a receber.\n` +
      `A meta mensal está em ${o.kpis.monthGoal > 0 ? Math.round((o.kpis.monthIncome / o.kpis.monthGoal) * 100) : 0}% (${money(o.kpis.monthGoal)}).`,
    );
  }
  if (has('tarefa', 'atras', 'prazo', 'entrega', 'board', 'quadro', 'fluxo')) {
    blocks.push(
      `Tarefas: ${o.kpis.openTasks} abertas de ${o.kpis.totalTasks}. ${o.kpis.tasksDueWeek} vencem nos próximos 7 dias e ${o.kpis.tasksOverdue} estão atrasadas.\n` +
      (o.overdueTasks.length ? `Atrasadas: ${o.overdueTasks.map((t) => `${t.title} (${t.boardName})`).join('; ')}.` : 'Nenhuma tarefa atrasada neste momento.'),
    );
  }
  if (has('cliente', 'carteira', 'mensalidade', 'contrato', 'verba')) {
    blocks.push(
      `Carteira: ${o.kpis.activeClients} clientes ativos de ${o.kpis.clients} no total. MRR de ${money(o.kpis.mrr)} e ${money(o.kpis.managedBudget)} em verba de mídia gerida.\n` +
      `Maiores mensalidades: ${o.topClients.map((c) => `${c.company} (${money(c.monthlyFee)} + verba ${money(c.budget)})`).join('; ')}.`,
    );
  }
  if (has('crm', 'pipeline', 'funil', 'negocia', 'proposta', 'lead', 'oportunidade')) {
    blocks.push(
      `CRM: ${o.kpis.openDeals} oportunidades abertas somando ${money(o.kpis.pipelineValue)} em pipeline. ${o.kpis.wonDeals} negócio(s) ganho(s), ${money(o.kpis.wonValue)}.\n` +
      (o.openDeals.length ? `Em destaque: ${o.openDeals.map((d) => `${d.title} · ${d.clientCompany || 'sem cliente'} · ${d.stage} · ${money(d.value)}`).join('; ')}.` : 'Sem oportunidades abertas.'),
    );
  }
  if (has('agenda', 'evento', 'reuni', 'compromisso', 'calend')) {
    blocks.push(
      `Agenda: ${o.kpis.upcomingEvents} evento(s) futuros, ${o.upcomingNext7} nos próximos 7 dias.\n` +
      (o.upcomingEvents.length ? `Próximos: ${o.upcomingEvents.map((e) => `${e.title} (${e.startAt.slice(5, 16).replace('T', ' ')})`).join('; ')}.` : 'Nenhum evento futuro na agenda.'),
    );
  }
  if (has('time', 'equipe', 'equipa', 'colaborador', 'funcion', 'pessoas')) {
    blocks.push(`Time: ${o.kpis.activeEmployees} pessoas ativas na equipa. Total de ${o.kpis.totalTasks} tarefas no fluxo e ${o.kpis.unreadChat} mensagem(ns) não lidas no chat.`);
  }
  if (has('chat', 'mensagem', 'grupo')) {
    blocks.push(`Chat interno: ${o.kpis.rooms} conversa(s) e ${o.kpis.unreadChat} mensagem(ns) não lidas. Abre o ícone de chat na barra superior para responder.`);
  }
  if (has('resumo', 'geral', 'visao', 'visão', 'tudo', 'como esta', 'como está', 'panorama')) {
    blocks.push(
      `Panorama: ${money(o.kpis.monthIncome)} faturados contra meta de ${money(o.kpis.monthGoal)}. ` +
      `Lucro do mês: ${money(o.kpis.monthProfit)}. A receber em ${money(o.kpis.pendingReceivable)}. ` +
      `${o.kpis.openDeals} negócios abertos (${money(o.kpis.pipelineValue)}). ${o.kpis.activeClients} clientes ativos (MRR ${money(o.kpis.mrr)}). ` +
      `${o.kpis.tasksOverdue} tarefa(s) atrasada(s) e ${o.kpis.tasksDueWeek} a vencer esta semana.`,
    );
  }
  if (!blocks.length) {
    blocks.push(
      `Ainda estou a aprender essa pergunta, mas já consigo ajudar com o sistema todo. Experimenta perguntar:\n` +
      `· Como está o financeiro este mês?\n· Quais tarefas estão atrasadas?\n· Resumo dos clientes e da carteira\n· Como está o pipeline do CRM?\n· O que tenho na agenda?`,
    );
  } else {
    blocks.push(o.insights.slice(0, 2).map((i) => `Dica: ${i.text}`).join('\n'));
  }
  return `${first}${blocks.join('\n\n')}`;
}

app.get('/api/ai/overview', requireAuth, (req, res) => res.json(aiOverview(req)));

app.post('/api/ai/chat', requireAuth, (req, res) => {
  const message = clean(req.body?.message);
  if (!message) return fail(res, 400, 'Escreve uma mensagem para a IA.');
  const overview = aiOverview(req);
  res.json({
    reply: aiReply(message, overview, req.user),
    suggestions: ['Como está o financeiro este mês?', 'Quais tarefas estão atrasadas?', 'Resumo do CRM', 'Como estão os clientes?'],
  });
});

// ─────────────────────────────────────────────── Static frontend (production)
app.use('/api', (_req, res) => fail(res, 404, 'Rota não encontrada.'));

const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, {
    index: false,
    setHeaders: (res, filePath) => {
      if (filePath.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      else res.setHeader('Cache-Control', 'no-cache');
    },
  }));
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error('[SystemFlow API]', err);
  if (res.headersSent) return;
  if (err?.type === 'entity.too.large') return fail(res, 413, 'Arquivo ou requisição muito grande.');
  if (err?.type === 'entity.parse.failed') return fail(res, 400, 'JSON inválido.');
  fail(res, 500, 'Erro interno do servidor.');
});

app.listen(PORT, () => {
  console.log(`\n  SystemFlow API → http://localhost:${PORT}`);
  if (fs.existsSync(distDir)) console.log(`  SystemFlow app → http://localhost:${PORT}\n`);
  else console.log(`  Frontend em desenvolvimento → http://localhost:5173\n`);
});
