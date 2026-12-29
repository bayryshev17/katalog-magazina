import { randomBytes, timingSafeEqual } from 'node:crypto';

export class UserError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'UserError';
    this.status = status;
    this.userMessage = message;
  }
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString('hex');
}

export function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header) return {};

  const result = {};
  for (const chunk of header.split(';')) {
    const index = chunk.indexOf('=');
    if (index < 0) continue;
    const key = chunk.slice(0, index).trim();
    const value = chunk.slice(index + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(value);
    } catch {
      result[key] = value;
    }
  }
  return result;
}

export function validateLogin(value) {
  const login = String(value ?? '').trim().toLowerCase();
  if (!login) throw new UserError('Введите логин.');
  if (!/^[\p{L}\p{N}._-]{3,40}$/u.test(login)) {
    throw new UserError('Логин — от 3 до 40 букв или цифр, без пробелов.');
  }
  return login;
}

export function validatePassword(value, repeat, { required = true } = {}) {
  const password = String(value ?? '');
  if (!password) {
    if (required) throw new UserError('Введите пароль.');
    return null;
  }
  if (password.length < 8) {
    throw new UserError('Пароль должен быть не короче 8 символов.');
  }
  if (password.length > 200) {
    throw new UserError('Пароль слишком длинный. Сократите его.');
  }
  if (String(repeat ?? '') !== password) {
    throw new UserError('Пароли не совпадают. Проверьте, пожалуйста.');
  }
  return password;
}

export function validateProductName(value) {
  const name = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!name) throw new UserError('Введите название товара.');
  if (name.length > 120) {
    throw new UserError('Название получилось слишком длинным. Сократите его до 120 символов.');
  }
  return name;
}

export function validateShopName(value) {
  const name = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!name) throw new UserError('Введите название магазина.');
  if (name.length > 60) {
    throw new UserError('Название магазина — не длиннее 60 символов.');
  }
  return name;
}

export function parseSizesInput(input) {
  let raw = [];

  if (Array.isArray(input)) {
    raw = input;
  } else if (typeof input === 'string') {
    const text = input.trim();
    if (!text) return [];

    try {
      const parsed = JSON.parse(text);
      raw = Array.isArray(parsed) ? parsed : text.split(/[,;\n]+/);
    } catch {
      raw = text.split(/[,;\n]+/);
    }
  } else if (input != null) {
    throw new UserError('Не получилось прочитать размеры. Попробуйте ещё раз.');
  }

  const sizes = [];
  const seen = new Set();

  for (const item of raw) {
    if (item == null) continue;
    if (typeof item !== 'string' && typeof item !== 'number') {
      throw new UserError('Не получилось прочитать размеры. Попробуйте ещё раз.');
    }

    const size = String(item).replace(/\s+/g, ' ').trim();
    if (!size) continue;
    if (size.length > 24) {
      throw new UserError('Слишком длинный размер. Сократите его до 24 символов.');
    }

    const key = size.toLocaleLowerCase('ru-RU');
    if (!seen.has(key)) {
      seen.add(key);
      sizes.push(size);
    }
  }

  if (sizes.length > 20) {
    throw new UserError('Укажите не больше 20 размеров.');
  }

  return sizes;
}

export function normalizePhone(value) {
  const source = String(value ?? '').trim();
  let digits = source.replace(/\D/g, '');

  if (!digits) throw new UserError('Укажите номер WhatsApp.');

  if (digits.length === 11 && digits.startsWith('8')) {
    digits = `7${digits.slice(1)}`;
  } else if (digits.length === 10 && digits.startsWith('9')) {
    digits = `7${digits}`;
  }

  if (digits.length < 10 || digits.length > 15) {
    throw new UserError('Проверьте номер WhatsApp. Например: +7 999 123-45-67.');
  }

  return digits;
}

export function formatPhone(digits) {
  if (!digits) return '';
  if (/^7\d{10}$/.test(digits)) {
    return `+7 ${digits.slice(1, 4)} ${digits.slice(4, 7)}-${digits.slice(7, 9)}-${digits.slice(9, 11)}`;
  }
  return `+${digits}`;
}

export function formatNumber(value) {
  return new Intl.NumberFormat('ru-RU').format(Number(value) || 0);
}

export function pluralRu(count, one, few, many) {
  const n = Math.abs(Number(count)) % 100;
  const n1 = n % 10;
  if (n > 10 && n < 20) return many;
  if (n1 > 1 && n1 < 5) return few;
  if (n1 === 1) return one;
  return many;
}

export function buildProductMessage(url) {
  return `Здравствуйте, интересует этот товар: ${url}`;
}

export function buildWhatsAppHref(phone, text) {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export function requestBaseUrl(req, config) {
  if (config.publicUrl) return config.publicUrl;
  const host = req.get('host');
  return host ? `${req.protocol}://${host}` : '';
}

export function absoluteUrl(req, config, pathname) {
  const base = requestBaseUrl(req, config);
  return base ? `${base}${pathname}` : pathname;
}

export function cleanForStorage(value, maxLength) {
  if (value == null) return null;
  return String(value).slice(0, maxLength);
}

const BOT_PATTERN = /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|whatsapp|telegrambot|vkshare|preview|headlesschrome|phantomjs|curl|wget|python-requests|node-fetch/i;

export function isBot(userAgent) {
  return BOT_PATTERN.test(String(userAgent ?? ''));
}

export function formatSizesList(sizes) {
  return Array.isArray(sizes) ? sizes.join(' · ') : '';
}
