const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const { createBackupEnvelope, restoreBackup, summarizeBackup } = require('../workspace-backup');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('Finance transactions are isolated workspace records and use the existing backup pipeline', () => {
  const server = read('server.js');
  const backupSource = read('workspace-backup.js');
  const replay = read('workspace-replay.js');
  assert.match(server, /CREATE TABLE IF NOT EXISTS finance_transactions/);
  assert.match(server, /'finance_transactions'/);
  assert.match(server, /finance_transactions:all\('SELECT \* FROM finance_transactions'\)/);
  assert.match(server, /app\.get\('\/api\/finance\/transactions'/);
  assert.match(server, /app\.post\('\/api\/finance\/transactions'/);
  assert.match(server, /app\.patch\('\/api\/finance\/transactions\/:id'/);
  assert.match(server, /app\.delete\('\/api\/finance\/transactions\/:id'/);
  assert.match(backupSource, /'finance_transactions'/);
  assert.match(replay, /finance_transactions: \['id'\]/);
});

test('Finance transactions survive backup and restore while older backups may omit the new table', () => {
  const db = new Database(':memory:');
  db.exec(`CREATE TABLE finance_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL CHECK(type IN ('income','expense')),
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
    currency TEXT NOT NULL DEFAULT 'NGN',
    transaction_date TEXT NOT NULL,
    note TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );`);
  const tables = ['finance_transactions'];
  assert.equal(restoreBackup(db, {}, tables), 0);
  const backup = createBackupEnvelope({
    finance_transactions: [{
      id: 1, type: 'income', title: 'Client deposit', category: 'Business',
      amount_minor: 2500000, currency: 'NGN', transaction_date: '2026-12-01', note: 'Initial payment'
    }]
  });
  assert.equal(backup.schemaVersion, 5);
  assert.deepEqual(summarizeBackup(backup, tables), { finance_transactions: 1 });
  assert.equal(restoreBackup(db, backup, tables), 1);
  const saved = db.prepare('SELECT * FROM finance_transactions').get();
  assert.equal(saved.amount_minor, 2500000);
  assert.equal(saved.title, 'Client deposit');
  db.close();
});

test('Finance screen uses persisted transactions and presents income and expense categories', () => {
  const app = read('client/src/App.tsx');
  const shell = read('client/src/components/AtlasV2Shell.tsx');
  const page = read('client/src/pages/FinancePage.tsx');
  assert.match(app, /path="\/finance"/);
  assert.match(shell, /to: '\/finance'/);
  assert.match(page, /\/finance\/transactions\?month=/);
  assert.match(page, /amount_minor/);
  assert.match(page, /incomeCategories/);
  assert.match(page, /expenseCategories/);
  assert.match(page, /Income by category/);
  assert.match(page, /Expenses by category/);
  assert.match(page, /Transaction register/);
});
