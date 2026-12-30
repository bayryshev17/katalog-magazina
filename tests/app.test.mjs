import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import sharp from 'sharp';

import { createApp } from '../src/app.mjs';
import { createConfig } from '../src/config.mjs';

const FIXED_NOW = new Date('2026-06-15T12:00:00.000Z');
const BROWSER_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const BOT_UA = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

let app;
let server;
let db;
let baseUrl;
let tempDir;
let config;
let admin;
let publicClient;
let adminCsrf;

class CookieJar {
  constructor() {
    this.cookies = new Map();
  }

  header() {
    return Array.from(this.cookies, ([name, value]) => `${name}=${value}`).join('; ');
  }

  absorb(response) {
    const setCookies = response.headers.getSetCookie
      ? response.headers.getSetCookie()
      : [response.headers.get('set-cookie')].filter(Boolean);

    for (const header of setCookies) {
      const [pair, ...attributes] = header.split(';');
      const index = pair.indexOf('=');
      if (index < 0) continue;
      const name = pair.slice(0, index).trim();
      const value = pair.slice(index + 1).trim();
      const expired = attributes.some((attribute) => /expires=thu, 01 jan 1970/i.test(attribute.trim()));
      if (!value || expired) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
}

class Client {
  constructor({ userAgent = BROWSER_UA, jar = new CookieJar() } = {}) {
    this.userAgent = userAgent;
    this.jar = jar;
  }

  async request(pathname, { method = 'GET', body, headers = {}, redirect = 'manual' } = {}) {
    const requestHeaders = new Headers(headers);
    if (!requestHeaders.has('user-agent')) requestHeaders.set('user-agent', this.userAgent);
    if (!requestHeaders.has('accept')) requestHeaders.set('accept', 'text/html,application/json;q=0.9,*/*;q=0.8');
    if (this.jar.header()) requestHeaders.set('cookie', this.jar.header());

    let requestBody = body;
    if (body instanceof URLSearchParams) {
      if (!requestHeaders.has('content-type')) {
        requestHeaders.set('content-type', 'application/x-www-form-urlencoded');
      }
      requestBody = body.toString();
    }

    const response = await fetch(`${baseUrl}${pathname}`, {
      method,
      headers: requestHeaders,
      body: requestBody,
      redirect,
    });
    this.jar.absorb(response);
    return response;
  }

  async html(pathname, options = {}) {
    const response = await this.request(pathname, options);
    return { response, text: await response.text() };
  }

  async form(pathname, fields) {
    return this.request(pathname, {
      method: 'POST',
      body: new URLSearchParams(fields),
    });
  }

  async json(pathname, { method = 'POST', data, headers = {} } = {}) {
    const requestHeaders = new Headers(headers);
    requestHeaders.set('content-type', 'application/json');
    return this.request(pathname, {
      method,
      headers: requestHeaders,
      body: JSON.stringify(data),
    });
  }
}

function extractCsrf(html) {
  const match = html.match(/<meta name="csrf-token" content="([^"]+)">/);
  assert.ok(match, 'На странице админки должен быть csrf-token');
  return match[1];
}

function extractWhatsAppLinks(html) {
  return Array.from(html.matchAll(/href="(https:\/\/wa\.me\/[^"]+)"/g))
    .map((match) => match[1].replaceAll('&amp;', '&'));
}

function productCard(html, productId) {
  const marker = `href="/product/${productId}"`;
  const start = html.indexOf(marker);
  if (start < 0) return '';
  const end = html.indexOf('</a>', start);
  return html.slice(start, end + 4);
}

async function makeImage(width, height, background, accent) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="${width}" height="${height}" fill="${background}"/>
    <circle cx="${width * 0.7}" cy="${height * 0.25}" r="${Math.min(width, height) * 0.17}" fill="${accent}"/>
    <rect x="${width * 0.18}" y="${height * 0.35}" width="${width * 0.62}" height="${height * 0.45}" rx="${width * 0.08}" fill="${accent}" opacity="0.85"/>
    <path d="M${width * 0.25} ${height * 0.2} L${width * 0.5} ${height * 0.08} L${width * 0.75} ${height * 0.2}" fill="none" stroke="#ffffff" stroke-width="${Math.max(8, width * 0.02)}" stroke-linecap="round"/>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 92 }).toBuffer();
}

function imageForm({ title, category, sizes, order, removeImageIds = [], photos }) {
  const form = new FormData();
  form.append('title', title);
  form.append('category', category);
  form.append('sizes', JSON.stringify(sizes));
  form.append('removeImageIds', JSON.stringify(removeImageIds));
  form.append('order', JSON.stringify(order));
  photos.forEach((photo, index) => {
    form.append('photos', new Blob([photo], { type: 'image/jpeg' }), `photo-${index + 1}.jpg`);
  });
  return form;
}

function authHeaders(client, csrf = adminCsrf) {
  return { 'x-csrf-token': csrf };
}

async function createProduct({ title, category, sizes, count = 1 }) {
  const photos = [];
  for (let index = 0; index < count; index += 1) {
    photos.push(await makeImage(1800 + index * 150, 2200, ['#b84a62', '#3f6b78', '#7a5c44'][index % 3], '#f1d7bd'));
  }
  const order = photos.map((_photo, index) => `new:${index}`);
  const response = await admin.request('/api/admin/products', {
    method: 'POST',
    headers: authHeaders(admin),
    body: imageForm({ title, category, sizes, order, photos }),
  });
  const data = await response.json();
  assert.equal(response.status, 201, JSON.stringify(data));
  assert.equal(data.ok, true);
  return { product: data.product, photos };
}

function getImageRows(productId) {
  return db.prepare(`
    SELECT id, product_id, base, sort_order
    FROM product_images
    WHERE product_id = ?
    ORDER BY sort_order ASC, id ASC
  `).all(productId).map((row) => ({ ...row }));
}

function insertEvent(type, visitorId, occurredAt, productId = null) {
  db.prepare(`
    INSERT INTO events (type, visitor_id, path, product_id, referrer, user_agent, occurred_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(type, visitorId, '/test', productId, null, BROWSER_UA, occurredAt.toISOString());
}

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'katalog-test-'));
  config = createConfig({
    DATA_DIR: tempDir,
    TIMEZONE: 'UTC',
    PORT: '3000',
    HOST: '127.0.0.1',
  });
  app = createApp({
    config,
    now: () => new Date(FIXED_NOW),
  });
  db = app.locals.db;
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  admin = new Client();
  publicClient = new Client();
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  db?.close();
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
});

test('первый запуск создаёт единственного администратора', async () => {
  const first = await admin.html('/admin');
  assert.equal(first.response.status, 200);
  assert.match(first.text, /Первый запуск/);

  const response = await admin.form('/admin/setup', {
    login: 'mama',
    password: 'mama-secret',
    password2: 'mama-secret',
    whatsapp: '8 (999) 123-45-67',
  });

  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/admin');
  assert.ok(admin.jar.cookies.has('shop_admin'));

  const adminPage = await admin.html('/admin');
  assert.equal(adminPage.response.status, 200);
  assert.match(adminPage.text, /Товары/);
  assert.match(adminPage.text, /Добавить товар/);
  assert.match(adminPage.text, /Товаров пока нет/);
  adminCsrf = extractCsrf(adminPage.text);

  const setupAgain = await admin.request('/admin/setup');
  assert.equal(setupAgain.status, 302);
  assert.equal(setupAgain.headers.get('location'), '/admin');
});

test('выход и вход по логину и паролю работают', async () => {
  const logout = await admin.form('/admin/logout', { _csrf: adminCsrf });
  assert.equal(logout.status, 303);
  assert.equal(admin.jar.cookies.has('shop_admin'), false);

  const withoutLogin = await admin.html('/admin');
  assert.equal(withoutLogin.response.status, 200);
  assert.match(withoutLogin.text, /Вход в админку/);

  const wrong = await admin.form('/admin/login', { login: 'mama', password: 'wrong-password' });
  assert.equal(wrong.status, 401);
  assert.match(await wrong.text(), /Неверный логин или пароль/);

  const login = await admin.form('/admin/login', { login: 'mama', password: 'mama-secret' });
  assert.equal(login.status, 303);
  assert.equal(login.headers.get('location'), '/admin');
  assert.ok(admin.jar.cookies.has('shop_admin'));

  const page = await admin.html('/admin');
  adminCsrf = extractCsrf(page.text);
  assert.equal(page.response.status, 200);
});

test('API закрыто без входа и без CSRF', async () => {
  const anonymous = new Client();
  const stats = await anonymous.request('/api/admin/stats');
  assert.equal(stats.status, 401);

  const noCsrf = await admin.request('/api/admin/products', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Без защиты' }),
  });
  assert.equal(noCsrf.status, 403);
  assert.match((await noCsrf.json()).error, /Обновите страницу/);

  const noPhoto = await admin.request('/api/admin/products', {
    method: 'POST',
    headers: authHeaders(admin),
    body: imageForm({ title: 'Без фото', category: 'women', sizes: [], order: [], photos: [] }),
  });
  assert.equal(noPhoto.status, 400);
  assert.match((await noPhoto.json()).error, /хотя бы одно фото/);
});

let dress;
let sweater;

test('товар с фото и размерами появляется на сайте; фото сжимаются', async () => {
  const created = await createProduct({
    title: 'Платье в горошек',
    category: 'women',
    sizes: ['46', '48', '50'],
    count: 2,
  });
  dress = created.product;

  assert.equal(dress.images.length, 2);
  assert.equal(dress.images[0].sortOrder, 0);

  for (const image of dress.images) {
    for (const width of [480, 800, 1400]) {
      const file = path.join(config.uploadDir, `${image.base}-${width}.webp`);
      assert.ok(fs.existsSync(file), `Должен существовать файл ${file}`);
    }

    const metadata = await sharp(fs.readFileSync(path.join(config.uploadDir, `${image.base}-1400.webp`))).metadata();
    assert.equal(metadata.format, 'webp');
    assert.ok(metadata.width <= 1400);
    assert.ok(metadata.height <= 1400);
  }

  const media = await fetch(`${baseUrl}/media/${dress.images[0].base}-800.webp`);
  assert.equal(media.status, 200);
  assert.equal(media.headers.get('content-type'), 'image/webp');

  const home = await publicClient.html('/?category=women');
  assert.equal(home.response.status, 200);
  const card = productCard(home.text, dress.id);
  assert.match(card, /Платье в горошек/);
  assert.match(card, /46 · 48 · 50/);
  assert.match(card, /loading="lazy"/);
  assert.doesNotMatch(card, /₽|руб\.|Цена/i);
  assert.doesNotMatch(home.text, /type="search"|Корзина|Оплатить онлайн|Поделиться/);

  const product = await publicClient.html(`/product/${dress.id}`);
  assert.equal(product.response.status, 200);
  assert.match(product.text, /<h1[^>]*>Платье в горошек<\/h1>/);
  assert.match(product.text, /46/);
  assert.match(product.text, /48/);
  assert.match(product.text, /50/);
  assert.match(product.text, /Узнать/);
  assert.match(product.text, /fetchpriority="high"/);
  assert.match(product.text, /loading="lazy"/);
  assert.doesNotMatch(product.text, /₽|руб\.|Цена/i);
  assert.doesNotMatch(product.text, /Нет в наличии/);

  const links = extractWhatsAppLinks(product.text);
  assert.equal(links.length, 1);
  const waUrl = new URL(links[0]);
  assert.equal(waUrl.origin + waUrl.pathname, 'https://wa.me/79991234567');
  assert.equal(
    waUrl.searchParams.get('text'),
    `Здравствуйте, интересует этот товар: ${baseUrl}/product/${dress.id}`,
  );
});

test('товар без размеров получает бейдж «Нет в наличии», кнопка остаётся', async () => {
  const created = await createProduct({
    title: 'Детский свитер',
    category: 'kids',
    sizes: [],
    count: 1,
  });
  sweater = created.product;
  assert.equal(sweater.sizes.length, 0);

  const home = await publicClient.html('/?category=kids');
  const card = productCard(home.text, sweater.id);
  assert.match(card, /Детский свитер/);
  assert.match(card, /Нет в наличии/);

  const product = await publicClient.html(`/product/${sweater.id}`);
  assert.match(product.text, /Нет в наличии/);
  assert.match(product.text, /Узнать/);
  assert.equal(extractWhatsAppLinks(product.text).length, 1);
});

test('номер WhatsApp и название магазина меняются в настройках', async () => {
  const settings = await admin.html('/admin/settings');
  assert.equal(settings.response.status, 200);
  assert.match(settings.text, /Номер WhatsApp/);

  const response = await admin.form('/admin/settings', {
    _csrf: adminCsrf,
    form: 'shop',
    shopName: 'Уютный магазин',
    whatsapp: '+7 (999) 555-44-33',
  });
  assert.equal(response.status, 303);

  const product = await publicClient.html(`/product/${dress.id}`);
  assert.match(product.text, /Уютный магазин/);
  const link = extractWhatsAppLinks(product.text)[0];
  assert.equal(new URL(link).pathname, '/79995554433');
  assert.equal(
    new URL(link).searchParams.get('text'),
    `Здравствуйте, интересует этот товар: ${baseUrl}/product/${dress.id}`,
  );
});

test('перемещение в категорию и редактирование товара работают', async () => {
  const move = await admin.request(`/api/admin/products/${sweater.id}/category`, {
    method: 'PATCH',
    headers: { ...authHeaders(admin), 'content-type': 'application/json' },
    body: JSON.stringify({ category: 'gifts' }),
  });
  assert.equal(move.status, 200);
  const moved = await move.json();
  assert.equal(moved.category, 'gifts');
  assert.equal(moved.label, 'Подарочные');

  const gifts = await publicClient.html('/?category=gifts');
  assert.match(productCard(gifts.text, sweater.id), /Детский свитер/);

  const beforeImages = getImageRows(dress.id);
  const removed = beforeImages[0];
  const kept = beforeImages[1];
  const newPhoto = await makeImage(2000, 2400, '#9a4c38', '#f4d7a5');

  const edit = await admin.request(`/api/admin/products/${dress.id}`, {
    method: 'POST',
    headers: authHeaders(admin),
    body: imageForm({
      title: 'Платье в горошек — обновлено',
      category: 'men',
      sizes: ['48', '50', '52'],
      order: ['new:0', `existing:${kept.id}`],
      removeImageIds: [removed.id],
      photos: [newPhoto],
    }),
  });
  const editData = await edit.json();
  assert.equal(edit.status, 200, JSON.stringify(editData));
  assert.equal(editData.product.name, 'Платье в горошек — обновлено');
  assert.equal(editData.product.category, 'men');
  assert.deepEqual(editData.product.sizes, ['48', '50', '52']);
  assert.equal(editData.product.images.length, 2);
  assert.equal(editData.product.images[0].sortOrder, 0);
  assert.equal(editData.product.images[1].id, kept.id);

  assert.equal(fs.existsSync(path.join(config.uploadDir, `${removed.base}-1400.webp`)), false);
  assert.ok(fs.existsSync(path.join(config.uploadDir, `${editData.product.images[0].base}-1400.webp`)));

  const editPage = await admin.html(`/admin/products/${dress.id}/edit`);
  assert.equal(editPage.response.status, 200);
  assert.match(editPage.text, /Изменить товар/);
  assert.match(editPage.text, /Платье в горошек — обновлено/);
  assert.match(editPage.text, new RegExp(`data-existing-image-id="${kept.id}"`));

  const men = await publicClient.html('/?category=men');
  assert.match(productCard(men.text, dress.id), /Платье в горошек — обновлено/);
  assert.doesNotMatch(productCard(men.text, dress.id), /₽|руб\./);

  const home = await publicClient.html('/');
  assert.match(home.text, /href="\/\?category=men" aria-current="page"/);
  assert.match(productCard(home.text, dress.id), /Платье в горошек — обновлено/);
});

test('статистика считает посетителей, страницы, клики и карточки', async () => {
  db.prepare('DELETE FROM events').run();

  const now = FIXED_NOW;
  const today = new Date('2026-06-15T10:00:00.000Z');
  const threeDaysAgo = new Date('2026-06-12T10:00:00.000Z');
  const twentyDaysAgo = new Date('2026-05-26T10:00:00.000Z');
  const fortyDaysAgo = new Date('2026-05-06T10:00:00.000Z');

  insertEvent('page_view', 'visitor-today-1', today);
  insertEvent('product_view', 'visitor-today-1', today, dress.id);
  insertEvent('whatsapp_click', 'visitor-today-1', today, dress.id);
  insertEvent('page_view', 'visitor-today-2', today);
  insertEvent('page_view', 'visitor-week', threeDaysAgo);
  insertEvent('product_view', 'visitor-week', threeDaysAgo, dress.id);
  insertEvent('page_view', 'visitor-month', twentyDaysAgo);
  insertEvent('page_view', 'visitor-old', fortyDaysAgo);

  const baselineResponse = await admin.request('/api/admin/stats');
  assert.equal(baselineResponse.status, 200);
  const baseline = (await baselineResponse.json()).stats;
  assert.deepEqual(baseline.today, { visitors: 2, pageViews: 2, whatsappClicks: 1, productViews: 1 });
  assert.deepEqual(baseline.week, { visitors: 3, pageViews: 3, whatsappClicks: 1, productViews: 2 });
  assert.deepEqual(baseline.month, { visitors: 4, pageViews: 4, whatsappClicks: 1, productViews: 2 });
  assert.deepEqual(baseline.allTime, { visitors: 5, pageViews: 5, whatsappClicks: 1, productViews: 2 });

  const live = new Client();
  await live.html('/');
  await live.html('/');
  await live.html(`/product/${dress.id}`);
  const click = await live.json('/api/events/whatsapp', { data: { productId: dress.id } });
  assert.equal(click.status, 204);

  const bot = new Client({ userAgent: BOT_UA });
  const botPage = await bot.html('/');
  assert.equal(botPage.response.status, 200);
  assert.equal(bot.jar.cookies.has('shop_visitor'), false);

  const afterResponse = await admin.request('/api/admin/stats');
  const stats = (await afterResponse.json()).stats;
  assert.deepEqual(stats.today, { visitors: 3, pageViews: 5, whatsappClicks: 2, productViews: 2 });
  assert.deepEqual(stats.week, { visitors: 4, pageViews: 6, whatsappClicks: 2, productViews: 3 });
  assert.deepEqual(stats.month, { visitors: 5, pageViews: 7, whatsappClicks: 2, productViews: 3 });
  assert.deepEqual(stats.allTime, { visitors: 6, pageViews: 8, whatsappClicks: 2, productViews: 3 });

  const statsPage = await admin.html('/admin/stats');
  assert.equal(statsPage.response.status, 200);
  assert.match(statsPage.text, /Статистика/);
  assert.match(statsPage.text, /Посетители/);
  assert.match(statsPage.text, /Клики по кнопке WhatsApp/);
  assert.match(statsPage.text, /Просмотры карточек товаров/);
  assert.match(statsPage.text, /За всё время/);
});

test('логин и пароль администратора можно сменить', async () => {
  const response = await admin.form('/admin/settings', {
    _csrf: adminCsrf,
    form: 'login',
    login: 'mama-new',
    newPassword: 'new-secret-123',
    newPassword2: 'new-secret-123',
  });
  assert.equal(response.status, 303);

  const stillIn = await admin.html('/admin');
  assert.equal(stillIn.response.status, 200);

  const fresh = new Client();
  const oldLogin = await fresh.form('/admin/login', { login: 'mama', password: 'mama-secret' });
  assert.equal(oldLogin.status, 401);

  const newLogin = await fresh.form('/admin/login', { login: 'mama-new', password: 'new-secret-123' });
  assert.equal(newLogin.status, 303);
  const page = await fresh.html('/admin');
  assert.equal(page.response.status, 200);
  assert.match(page.text, /Уютный магазин/);
});

test('удаление окончательное: товар исчезает с сайта, фото удаляются', async () => {
  const images = getImageRows(sweater.id);
  const adminPage = await admin.html('/admin');
  assert.match(adminPage.text, /Точно удалить\?/);
  assert.match(adminPage.text, /Переместить в категорию/);
  assert.match(adminPage.text, /Редактировать/);
  assert.match(adminPage.text, /Удалить/);

  const response = await admin.request(`/api/admin/products/${sweater.id}`, {
    method: 'DELETE',
    headers: authHeaders(admin),
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);

  const missing = await publicClient.html(`/product/${sweater.id}`);
  assert.equal(missing.response.status, 404);
  assert.match(missing.text, /Страница не найдена/);

  for (const image of images) {
    assert.equal(fs.existsSync(path.join(config.uploadDir, `${image.base}-1400.webp`)), false);
  }

  const afterDelete = await admin.html('/admin');
  assert.doesNotMatch(afterDelete.text, /Детский свитер/);
});

test('новая форма товара показывает удобный ввод размеров и фото', async () => {
  const form = await admin.html('/admin/products/new');
  assert.equal(form.response.status, 200);
  assert.match(form.text, /name="title"/);
  assert.match(form.text, /name="category"/);
  assert.match(form.text, /value="44"/);
  assert.match(form.text, /value="52"/);
  assert.match(form.text, /value="54"/);
  assert.match(form.text, /id="custom-sizes"/);
  assert.match(form.text, /id="photo-input"/);
  assert.match(form.text, /accept="image\/\*"/);
  assert.match(form.text, /multiple/);
  assert.match(form.text, /«Нет в наличии»/);
  assert.match(form.text, /Сохранить/);
});

test('групповое добавление: фото, общее название и категория', async () => {
  const list = await admin.html('/admin');
  assert.match(list.text, /href="\/admin\/products\/bulk"/);
  assert.match(list.text, /Добавить несколько/);

  const form = await admin.html('/admin/products/bulk');
  assert.equal(form.response.status, 200);
  assert.match(form.text, /id="bulk-form"/);
  assert.match(form.text, /data-photo-field="photos"/);
  assert.match(form.text, /id="bulk-photo-input"/);
  assert.match(form.text, /accept="image\/\*"/);
  assert.match(form.text, /multiple/);
  assert.match(form.text, /id="bulk-name"/);
  assert.match(form.text, /name="category"/);
  assert.match(form.text, /id="bulk-save-button"/);
  assert.match(form.text, /каждое фото станет отдельной карточкой/i);
  assert.doesNotMatch(form.text, /name="sizePreset"/);

  const added = await admin.html('/admin?added=3');
  assert.match(added.text, /Добавлено 3 товара/);
});
