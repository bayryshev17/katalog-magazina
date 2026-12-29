import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { parseCookies, randomToken, safeEqual, UserError } from './utils.mjs';

export const ADMIN_COOKIE = 'shop_admin';
const SESSION_DAYS = 30;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLENGTH = 64;

function deriveKey(password, salt, keyLength, options) {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, options, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const options = {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: 64 * 1024 * 1024,
  };
  const key = await deriveKey(password, salt, SCRYPT_KEYLENGTH, options);

  return [
    'scrypt',
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    salt.toString('base64url'),
    key.toString('base64url'),
  ].join('$');
}

export async function verifyPassword(password, storedHash) {
  const parts = String(storedHash ?? '').split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

  const [, n, r, p, saltText, hashText] = parts;
  const salt = Buffer.from(saltText, 'base64url');
  const expected = Buffer.from(hashText, 'base64url');
  if (!salt.length || !expected.length) return false;

  try {
    const actual = await deriveKey(password, salt, expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
      maxmem: 64 * 1024 * 1024,
    });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function getAdmin(db) {
  return db.prepare('SELECT id, login, password_hash, created_at, updated_at FROM admin WHERE id = 1').get() ?? null;
}

export function createAdmin(db, login, passwordHash, now = new Date()) {
  const timestamp = now.toISOString();
  db.prepare(`
    INSERT INTO admin (id, login, password_hash, created_at, updated_at)
    VALUES (1, ?, ?, ?, ?)
  `).run(login, passwordHash, timestamp, timestamp);
}

export function updateAdminCredentials(db, { login, passwordHash }, now = new Date()) {
  const existing = getAdmin(db);
  if (!existing) throw new Error('Администратор ещё не создан.');

  db.prepare(`
    UPDATE admin
    SET login = ?, password_hash = ?, updated_at = ?
    WHERE id = 1
  `).run(login ?? existing.login, passwordHash ?? existing.password_hash, now.toISOString());
}

export function createSession(db, adminId, now = new Date()) {
  const id = randomToken(32);
  const csrfToken = randomToken(24);
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();

  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(createdAt);
  db.prepare(`
    INSERT INTO sessions (id, admin_id, csrf_token, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, adminId, csrfToken, createdAt, expiresAt);

  return { id, csrfToken, expiresAt };
}

export function getSession(req, db, now = new Date()) {
  const cookies = parseCookies(req);
  const sessionId = cookies[ADMIN_COOKIE];
  if (!sessionId) return null;

  const row = db.prepare(`
    SELECT s.id, s.admin_id, s.csrf_token, s.expires_at, a.login
    FROM sessions s
    JOIN admin a ON a.id = s.admin_id
    WHERE s.id = ?
  `).get(sessionId);

  if (!row) return null;

  if (row.expires_at <= now.toISOString()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(row.id);
    return null;
  }

  return {
    sessionId: row.id,
    adminId: row.admin_id,
    csrfToken: row.csrf_token,
    expiresAt: row.expires_at,
    login: row.login,
  };
}

export function deleteSession(db, sessionId) {
  db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
}

export function deleteOtherSessions(db, currentSessionId) {
  db.prepare('DELETE FROM sessions WHERE id <> ?').run(currentSessionId);
}

export function setSessionCookie(res, req, sessionId) {
  res.cookie(ADMIN_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure,
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(res, req) {
  res.clearCookie(ADMIN_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure,
    path: '/',
  });
}

export function requireCsrf(req, session) {
  const supplied = req.get('x-csrf-token') || req.body?._csrf || '';
  return Boolean(session && supplied && safeEqual(supplied, session.csrfToken));
}

export function logout(req, db, res) {
  const session = getSession(req, db);
  if (session) deleteSession(db, session.sessionId);
  clearSessionCookie(res, req);
}

export class FailedLoginLimiter {
  constructor({ maxAttempts = 8, windowMs = 15 * 60 * 1000 } = {}) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowMs;
    this.attempts = new Map();
  }

  #recent(key, now = Date.now()) {
    const list = (this.attempts.get(key) || []).filter((time) => now - time < this.windowMs);
    if (list.length) this.attempts.set(key, list);
    else this.attempts.delete(key);
    return list;
  }

  isBlocked(key) {
    return this.#recent(key).length >= this.maxAttempts;
  }

  recordFailure(key) {
    const list = this.#recent(key);
    list.push(Date.now());
    this.attempts.set(key, list);
  }

  reset(key) {
    this.attempts.delete(key);
  }
}

export function assertNoAdminExists(db) {
  if (getAdmin(db)) {
    throw new UserError('Вход уже настроен. Войдите в админку.', 409);
  }
}
