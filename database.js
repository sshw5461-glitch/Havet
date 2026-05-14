const Database = require('better-sqlite3');
const db = new Database('bot.db');

db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    discord_id TEXT UNIQUE NOT NULL,
    username TEXT,
    balance REAL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS violations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL,
    description TEXT,
    fine REAL NOT NULL DEFAULT 0,
    paid INTEGER DEFAULT 0,
    issued_by TEXT NOT NULL,
    issued_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_id TEXT,
    to_id TEXT,
    amount REAL,
    type TEXT,
    note TEXT,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS role_salaries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role_id TEXT UNIQUE NOT NULL,
    role_name TEXT,
    salary REAL NOT NULL,
    set_by TEXT,
    updated_at TEXT DEFAULT (datetime('now','localtime'))
  );
`);

const userOps = {
  get: (discord_id) => db.prepare('SELECT * FROM users WHERE discord_id = ?').get(discord_id),
  ensure: (discord_id, username) => {
    const existing = userOps.get(discord_id);
    if (!existing) {
      db.prepare('INSERT INTO users (discord_id, username, balance) VALUES (?, ?, 0)').run(discord_id, username);
    } else {
      db.prepare('UPDATE users SET username = ? WHERE discord_id = ?').run(username, discord_id);
    }
    return userOps.get(discord_id);
  },
  addBalance: (discord_id, amount) => {
    db.prepare('UPDATE users SET balance = balance + ? WHERE discord_id = ?').run(amount, discord_id);
  },
  deductBalance: (discord_id, amount) => {
    db.prepare('UPDATE users SET balance = balance - ? WHERE discord_id = ?').run(amount, discord_id);
  }
};

const violationOps = {
  add: (user_id, type, description, fine, issued_by) => {
    const stmt = db.prepare('INSERT INTO violations (user_id, type, description, fine, issued_by) VALUES (?, ?, ?, ?, ?)');
    return stmt.run(user_id, type, description, fine, issued_by);
  },
  getByUser: (user_id) => db.prepare('SELECT * FROM violations WHERE user_id = ? ORDER BY id DESC').all(user_id),
  getUnpaidByUser: (user_id) => db.prepare('SELECT * FROM violations WHERE user_id = ? AND paid = 0 ORDER BY id ASC').all(user_id),
  getById: (id) => db.prepare('SELECT * FROM violations WHERE id = ?').get(id),
  markPaid: (id) => db.prepare('UPDATE violations SET paid = 1 WHERE id = ?').run(id),
  delete: (id) => db.prepare('DELETE FROM violations WHERE id = ?').run(id),
  totalFines: (user_id) => {
    const row = db.prepare('SELECT SUM(fine) as total FROM violations WHERE user_id = ? AND paid = 0').get(user_id);
    return row?.total || 0;
  },
  getAll: () => db.prepare('SELECT * FROM violations ORDER BY id DESC LIMIT 50').all()
};

const transactionOps = {
  log: (from_id, to_id, amount, type, note) => {
    db.prepare('INSERT INTO transactions (from_id, to_id, amount, type, note) VALUES (?, ?, ?, ?, ?)').run(from_id, to_id, amount, type, note);
  },
  getByUser: (discord_id) => db.prepare('SELECT * FROM transactions WHERE from_id = ? OR to_id = ? ORDER BY id DESC LIMIT 20').all(discord_id, discord_id)
};

module.exports = { db, userOps, violationOps, transactionOps };
