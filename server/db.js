import Database from 'better-sqlite3'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync, mkdirSync } from 'node:fs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DATA_DIR = join(__dirname, '..', 'data')

if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true })

const db = new Database(join(DATA_DIR, 'backup-manager.db'))

// Enable WAL mode for better concurrent access
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

// ── Schema ──────────────────────────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS pis (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT    NOT NULL UNIQUE,
    host          TEXT    NOT NULL,
    ssh_port      INTEGER NOT NULL DEFAULT 22,
    ssh_user      TEXT    NOT NULL DEFAULT 'ubuntu',
    ssh_key_path  TEXT    DEFAULT '',
    ssh_password  TEXT    DEFAULT '',
    device_path   TEXT    NOT NULL DEFAULT '/dev/mmcblk0',
    target_dir    TEXT    NOT NULL,
    retention_count INTEGER NOT NULL DEFAULT 1,
    schedule_cron TEXT    DEFAULT '',
    enabled       INTEGER NOT NULL DEFAULT 1,
    created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS backups (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    pi_id         INTEGER NOT NULL REFERENCES pis(id) ON DELETE CASCADE,
    filename      TEXT    NOT NULL,
    filepath      TEXT    NOT NULL,
    size_bytes    INTEGER DEFAULT 0,
    status        TEXT    NOT NULL DEFAULT 'running',
    error_message TEXT    DEFAULT '',
    started_at    TEXT    NOT NULL DEFAULT (datetime('now')),
    completed_at  TEXT,
    UNIQUE(pi_id, filename)
  );

  CREATE TABLE IF NOT EXISTS logs (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    level         TEXT    NOT NULL DEFAULT 'info',
    message       TEXT    NOT NULL,
    pi_id         INTEGER REFERENCES pis(id) ON DELETE SET NULL,
    created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_backups_pi_id    ON backups(pi_id);
  CREATE INDEX IF NOT EXISTS idx_backups_status   ON backups(status);
  CREATE INDEX IF NOT EXISTS idx_logs_created_at  ON logs(created_at);
  CREATE INDEX IF NOT EXISTS idx_logs_pi_id       ON logs(pi_id);
`)

// ── Migration: add ssh_password column if missing ───────────────────────────
try {
  const cols = db.prepare("PRAGMA table_info('pis')").all()
  const hasSshPassword = cols.some(c => c.name === 'ssh_password')
  if (!hasSshPassword) {
    db.exec("ALTER TABLE pis ADD COLUMN ssh_password TEXT DEFAULT ''")
    console.log('[db] Added ssh_password column to pis table')
  }
} catch (err) {
  console.warn('[db] Migration check failed:', err.message)
}

export default db
