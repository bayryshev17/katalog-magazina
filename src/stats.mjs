import { randomUUID } from 'node:crypto';
import { cleanForStorage, isBot, parseCookies } from './utils.mjs';

export const VISITOR_COOKIE = 'shop_visitor';

function ensureVisitorId(req, res) {
  const cookies = parseCookies(req);
  const existing = cookies[VISITOR_COOKIE];
  if (existing && /^[a-zA-Z0-9_-]{16,64}$/.test(existing)) return existing;

  const visitorId = randomUUID();
  res.cookie(VISITOR_COOKIE, visitorId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure,
    path: '/',
    maxAge: 365 * 24 * 60 * 60 * 1000,
  });
  return visitorId;
}

function commonEventFields(req) {
  return {
    referrer: cleanForStorage(req.get('referer'), 500),
    userAgent: cleanForStorage(req.get('user-agent'), 500),
  };
}

export function recordPageView(db, req, res, { path, productId = null, now = new Date() }) {
  if (isBot(req.get('user-agent'))) return false;

  const visitorId = ensureVisitorId(req, res);
  const occurredAt = now.toISOString();
  const fields = commonEventFields(req);

  const insert = db.prepare(`
    INSERT INTO events (type, visitor_id, path, product_id, referrer, user_agent, occurred_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insert.run('page_view', visitorId, cleanForStorage(path, 300), productId, fields.referrer, fields.userAgent, occurredAt);
  if (productId) {
    insert.run('product_view', visitorId, cleanForStorage(path, 300), productId, fields.referrer, fields.userAgent, occurredAt);
  }

  return true;
}

export function recordWhatsAppClick(db, req, res, { productId = null, now = new Date() }) {
  if (isBot(req.get('user-agent'))) return false;

  const visitorId = ensureVisitorId(req, res);
  const path = productId ? `/product/${productId}` : '/';

  db.prepare(`
    INSERT INTO events (type, visitor_id, path, product_id, referrer, user_agent, occurred_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    'whatsapp_click',
    visitorId,
    path,
    productId,
    cleanForStorage(req.get('referer'), 500),
    cleanForStorage(req.get('user-agent'), 500),
    now.toISOString(),
  );

  return true;
}

function zonedParts(date, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = part.value;
  }

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) === 24 ? 0 : Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

export function localDateTimeToUtc(year, month, day, hour, minute, second, timeZone) {
  const target = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = target;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = zonedParts(new Date(guess), timeZone);
    const actual = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    const difference = target - actual;
    if (difference === 0) break;
    guess += difference;
  }

  return new Date(guess);
}

export function startOfLocalDay(date, timeZone) {
  const parts = zonedParts(date, timeZone);
  return localDateTimeToUtc(parts.year, parts.month, parts.day, 0, 0, 0, timeZone);
}

export function startOfLocalDayDaysAgo(date, daysAgo, timeZone) {
  const parts = zonedParts(date, timeZone);
  const base = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  base.setUTCDate(base.getUTCDate() - daysAgo);

  return localDateTimeToUtc(
    base.getUTCFullYear(),
    base.getUTCMonth() + 1,
    base.getUTCDate(),
    0,
    0,
    0,
    timeZone,
  );
}

function periodMetrics(db, since) {
  const scope = since ? 'AND occurred_at >= ?' : '';
  const args = since ? [since.toISOString()] : [];

  const scalar = (sql) => Number(db.prepare(sql).get(...args).count || 0);

  return {
    visitors: scalar(`
      SELECT COUNT(DISTINCT visitor_id) AS count
      FROM events
      WHERE type IN ('page_view', 'product_view', 'whatsapp_click') ${scope}
    `),
    pageViews: scalar(`
      SELECT COUNT(*) AS count
      FROM events
      WHERE type = 'page_view' ${scope}
    `),
    whatsappClicks: scalar(`
      SELECT COUNT(*) AS count
      FROM events
      WHERE type = 'whatsapp_click' ${scope}
    `),
    productViews: scalar(`
      SELECT COUNT(*) AS count
      FROM events
      WHERE type = 'product_view' ${scope}
    `),
  };
}

export function getStats(db, config, now = new Date()) {
  const todayStart = startOfLocalDay(now, config.timeZone);
  const weekStart = startOfLocalDayDaysAgo(now, 6, config.timeZone);
  const monthStart = startOfLocalDayDaysAgo(now, 29, config.timeZone);

  return {
    generatedAt: now.toISOString(),
    timeZone: config.timeZone,
    today: periodMetrics(db, todayStart),
    week: periodMetrics(db, weekStart),
    month: periodMetrics(db, monthStart),
    allTime: periodMetrics(db, null),
  };
}
