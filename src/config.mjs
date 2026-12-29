import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PROJECT_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

export const CATEGORIES = Object.freeze([
  { slug: 'women', label: 'Женская одежда' },
  { slug: 'men', label: 'Мужская одежда' },
  { slug: 'kids', label: 'Детская одежда' },
  { slug: 'gifts', label: 'Подарочные' },
]);

export const CATEGORY_SLUGS = CATEGORIES.map((category) => category.slug);
export const DEFAULT_SHOP_NAME = 'Одежда и подарки';
export const DEFAULT_TIMEZONE = 'Europe/Moscow';

export function isCategorySlug(value) {
  return CATEGORY_SLUGS.includes(value);
}

export function categoryLabel(value) {
  return CATEGORIES.find((category) => category.slug === value)?.label ?? '';
}

export function createConfig(env = process.env) {
  const dataDir = env.DATA_DIR
    ? path.resolve(env.DATA_DIR)
    : path.join(PROJECT_ROOT, 'data');

  const publicUrl = normalizePublicUrl(env.PUBLIC_URL);
  const port = Number(env.PORT || 3000);
  const host = env.HOST || '127.0.0.1';
  const timeZone = env.TIMEZONE || DEFAULT_TIMEZONE;

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Некорректный PORT: укажите число от 1 до 65535.');
  }

  try {
    new Intl.DateTimeFormat('ru-RU', { timeZone }).format(new Date());
  } catch {
    throw new Error(`Некорректный часовой пояс TIMEZONE: ${timeZone}`);
  }

  return {
    rootDir: PROJECT_ROOT,
    publicDir: path.join(PROJECT_ROOT, 'public'),
    dataDir,
    uploadDir: path.join(dataDir, 'uploads'),
    databasePath: path.join(dataDir, 'shop.sqlite'),
    port,
    host,
    publicUrl,
    timeZone,
    trustProxy: env.TRUST_PROXY === '1' || env.TRUST_PROXY === 'true' ? 1 : false,
    nodeEnv: env.NODE_ENV || 'development',
  };
}

function normalizePublicUrl(value) {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;

  let url;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error('PUBLIC_URL должен быть полным адресом сайта, например https://example.ru');
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('PUBLIC_URL должен начинаться с http:// или https://');
  }

  return url.href.replace(/\/+$/, '');
}
