import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_SHOP_NAME } from './config.mjs';

export function openDatabase(config) {
  fs.mkdirSync(config.uploadDir, { recursive: true });

  const db = new DatabaseSync(path.join(config.dataDir, 'shop.sqlite'));
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  migrate(db);
  seedDefaults(db);

  return db;
}

function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      login TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      admin_id INTEGER NOT NULL REFERENCES admin(id) ON DELETE CASCADE,
      csrf_token TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('women', 'men', 'kids', 'gifts')),
      sizes TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      base TEXT NOT NULL UNIQUE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_product_images_product
      ON product_images(product_id, sort_order, id);

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK (type IN ('page_view', 'product_view', 'whatsapp_click')),
      visitor_id TEXT NOT NULL,
      path TEXT,
      product_id INTEGER,
      referrer TEXT,
      user_agent TEXT,
      occurred_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_events_time
      ON events(occurred_at);
    CREATE INDEX IF NOT EXISTS idx_events_type_time
      ON events(type, occurred_at);
    CREATE INDEX IF NOT EXISTS idx_events_visitor_time
      ON events(visitor_id, occurred_at);
    CREATE INDEX IF NOT EXISTS idx_events_product_time
      ON events(product_id, occurred_at);
  `);
}

function seedDefaults(db) {
  db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)')
    .run('shop_name', DEFAULT_SHOP_NAME);
}

export function getSetting(db, key, fallback = '') {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

export function setSetting(db, key, value) {
  db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, String(value));
}

export function getSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const values = {};
  for (const row of rows) values[row.key] = row.value;
  return {
    shopName: values.shop_name || DEFAULT_SHOP_NAME,
    whatsappNumber: values.whatsapp_number || '',
    raw: values,
  };
}

export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ошибка отката не должна скрывать исходную ошибку.
    }
    throw error;
  }
}
