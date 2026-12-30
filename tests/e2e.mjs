import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import axe from 'axe-core';

import { PROJECT_ROOT, createConfig } from '../src/config.mjs';
import { createApp } from '../src/app.mjs';
import { DEMO_PRODUCTS, renderDemoImage } from '../scripts/demo-art.mjs';

const BROWSER_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const CHROME_PATH = process.env.CHROME_PATH
  || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SCREENSHOTS_DIR = path.join(PROJECT_ROOT, 'screenshots');

if (!fs.existsSync(CHROME_PATH)) {
  throw new Error(`Не найден Chrome. Укажите CHROME_PATH. Проверено: ${CHROME_PATH}`);
}

fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'katalog-e2e-'));
const imageDir = path.join(tempDir, 'images');
fs.mkdirSync(imageDir, { recursive: true });
const config = createConfig({
  DATA_DIR: tempDir,
  TIMEZONE: 'Europe/Moscow',
  PORT: '3000',
  HOST: '127.0.0.1',
});
const app = createApp({ config });
const db = app.locals.db;
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const baseUrl = `http://127.0.0.1:${server.address().port}`;

const consoleErrors = [];
let browser;

async function createDemoImages() {
  const files = new Map();

  for (const [productIndex, product] of DEMO_PRODUCTS.entries()) {
    const list = [];
    for (const [imageIndex, image] of product.images.entries()) {
      const filePath = path.join(imageDir, `product-${productIndex + 1}-${imageIndex + 1}.jpg`);
      const svg = renderDemoImage(image);
      await sharp(Buffer.from(svg))
        .resize(1800, 2250, { fit: 'cover' })
        .jpeg({ quality: 90 })
        .toFile(filePath);
      list.push(filePath);
    }
    files.set(product.title, list);
  }

  return files;
}

function observe(page) {
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => {
    consoleErrors.push(`pageerror: ${error.message}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 500) {
      consoleErrors.push(`http ${response.status()}: ${response.url()}`);
    }
  });
}

async function waitForImages(page) {
  await page.waitForFunction(() => {
    const images = Array.from(document.images);
    return images.every((image) => {
      const rect = image.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) return true;
      return image.complete;
    });
  }, null, { timeout: 15000 });
}

async function assertNoHorizontalOverflow(page, label) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 1, `${label}: горизонтальная прокрутка ${overflow}px`);
}

async function auditAccessibility(page, label) {
  const result = await page.evaluate(async () => window.axe.run(document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] },
  }));
  const violations = result.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    targets: violation.nodes.map((node) => node.target.join(' ')),
  }));
  assert.deepEqual(violations, [], `${label}: нарушения доступности\n${JSON.stringify(violations, null, 2)}`);
}

async function addProductViaUi(page, product, imageFiles) {
  await page.getByRole('link', { name: 'Добавить товар' }).click();
  await page.waitForURL('**/admin/products/new');

  await page.locator('#photo-input').setInputFiles(imageFiles);
  await page.waitForFunction(
    (count) => document.querySelectorAll('.photo-tile').length === count,
    imageFiles.length,
    { timeout: 30000 },
  );
  await page.waitForFunction(
    () => document.querySelector('#photo-status')?.textContent?.includes('Фото готовы'),
    null,
    { timeout: 30000 },
  );

  if (imageFiles.length > 1) {
    await page.locator('.photo-tile:nth-child(2) [data-make-main]').click();
    await page.waitForFunction(
      () => document.querySelector('.photo-tile:first-child .photo-tile__main')?.textContent === 'Главное',
    );
  }

  await page.locator('#product-name').fill(product.title);
  await page.locator('.choice').filter({ hasText: product.categoryLabel || '' }).click();

  const presetSizes = product.sizes.filter((size) => ['44', '46', '48', '50', '52', '54'].includes(size));
  const customSizes = product.sizes.filter((size) => !presetSizes.includes(size));

  for (const size of presetSizes) {
    await page.locator(`.size-option:has(input[value="${size}"])`).click();
  }
  if (customSizes.length) await page.locator('#custom-sizes').fill(customSizes.join(', '));

  await page.locator('#save-button').click();
  await page.waitForURL('**/admin?saved=1', { timeout: 30000 });
  await page.locator('.notice--success').waitFor();
}

try {
  const imageFiles = await createDemoImages();

  browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
  });

  const adminContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
    userAgent: BROWSER_UA,
  });
  await adminContext.addInitScript({ content: axe.source });
  const adminPage = await adminContext.newPage();
  observe(adminPage);

  await adminPage.goto(`${baseUrl}/admin`);
  await auditAccessibility(adminPage, 'Первый запуск');
  await adminPage.screenshot({ path: path.join(SCREENSHOTS_DIR, 'mobile-setup.png') });
  await adminPage.getByLabel('Логин', { exact: true }).fill('mama');
  await adminPage.getByLabel('Пароль', { exact: true }).fill('mama-secret');
  await adminPage.getByLabel('Повторите пароль').fill('mama-secret');
  await adminPage.getByLabel('Номер WhatsApp').fill('+7 999 123-45-67');
  await adminPage.getByRole('button', { name: 'Сохранить и войти' }).click();
  await adminPage.waitForURL('**/admin');
  await adminPage.locator('.admin-page-head').waitFor();
  await adminPage.screenshot({ path: path.join(SCREENSHOTS_DIR, 'admin-setup-done.png') });

  const categoryLabels = {
    women: 'Женская одежда',
    men: 'Мужская одежда',
    kids: 'Детская одежда',
    gifts: 'Подарочные',
  };

  for (const product of DEMO_PRODUCTS) {
    await addProductViaUi(adminPage, {
      ...product,
      categoryLabel: categoryLabels[product.category],
    }, imageFiles.get(product.title));
  }

  assert.equal(await adminPage.locator('.admin-card').count(), DEMO_PRODUCTS.length);

  await adminPage.getByRole('link', { name: 'Добавить несколько' }).click();
  await adminPage.waitForURL('**/admin/products/bulk');
  await auditAccessibility(adminPage, 'Групповое добавление');
  await assertNoHorizontalOverflow(adminPage, 'Групповое добавление');

  const bulkFiles = DEMO_PRODUCTS.slice(0, 3)
    .map((product) => imageFiles.get(product.title)[0])
    .filter(Boolean);
  assert.equal(bulkFiles.length, 3);

  await adminPage.locator('#bulk-photo-input').setInputFiles(bulkFiles);
  await adminPage.waitForFunction(
    () => document.querySelectorAll('#bulk-photo-grid .photo-tile').length === 3,
    null,
    { timeout: 30000 },
  );
  await adminPage.waitForFunction(
    () => document.querySelector('#bulk-photo-status')?.textContent?.includes('Фото готовы'),
    null,
    { timeout: 30000 },
  );

  await adminPage.locator('#bulk-name').fill('Платье');
  await adminPage.locator('.choice').filter({ hasText: 'Женская одежда' }).click();
  await adminPage.waitForTimeout(300);
  await adminPage.screenshot({ path: path.join(SCREENSHOTS_DIR, 'mobile-bulk.png') });

  await adminPage.locator('#bulk-save-button').click();
  await adminPage.waitForURL('**/admin?added=3', { timeout: 60000 });
  await adminPage.locator('.notice--success').waitFor();
  assert.match(await adminPage.locator('.notice--success').innerText(), /Добавлено 3 товара/);
  assert.equal(await adminPage.locator('.admin-card').count(), DEMO_PRODUCTS.length + 3);

  const bulkProducts = db.prepare('SELECT id, sizes FROM products WHERE name = ? ORDER BY id').all('Платье');
  assert.equal(bulkProducts.length, 3);
  assert.ok(bulkProducts.every((product) => JSON.parse(product.sizes).length === 0));
  const bulkIds = bulkProducts.map((product) => product.id);
  const bulkImages = db.prepare(
    `SELECT COUNT(*) AS count FROM product_images WHERE product_id IN (${bulkIds.map(() => '?').join(',')})`,
  ).get(...bulkIds);
  assert.equal(bulkImages.count, 3);

  await adminPage.goto(`${baseUrl}/admin`);
  await waitForImages(adminPage);
  await assertNoHorizontalOverflow(adminPage, 'Админка');
  await auditAccessibility(adminPage, 'Админка — товары');
  await adminPage.screenshot({ path: path.join(SCREENSHOTS_DIR, 'mobile-admin.png') });

  const dressCard = adminPage.locator('.admin-card').filter({ hasText: 'Платье в горошек' });
  const dressId = await dressCard.getAttribute('data-product-id');
  assert.ok(dressId);

  await adminPage.goto(`${baseUrl}/admin/products/${dressId}/edit`);
  await adminPage.locator('.photo-tile').first().waitFor();
  await waitForImages(adminPage);
  await assertNoHorizontalOverflow(adminPage, 'Форма товара');
  await auditAccessibility(adminPage, 'Форма товара');
  await adminPage.screenshot({ path: path.join(SCREENSHOTS_DIR, 'mobile-form.png') });

  const publicContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
    userAgent: BROWSER_UA,
  });
  await publicContext.addInitScript({ content: axe.source });
  const publicPage = await publicContext.newPage();
  observe(publicPage);

  await publicPage.goto(`${baseUrl}/`);
  await publicPage.locator('.product-grid').waitFor();
  await waitForImages(publicPage);
  await assertNoHorizontalOverflow(publicPage, 'Главная');
  await auditAccessibility(publicPage, 'Главная');
  await publicPage.screenshot({ path: path.join(SCREENSHOTS_DIR, 'mobile-home.png') });

  await publicPage.locator('.product-card').filter({ hasText: 'Платье в горошек' }).click();
  await publicPage.waitForURL('**/product/*');
  await publicPage.locator('[data-gallery]').waitFor();
  await waitForImages(publicPage);
  await assertNoHorizontalOverflow(publicPage, 'Карточка товара');
  await auditAccessibility(publicPage, 'Карточка товара');
  await publicPage.screenshot({ path: path.join(SCREENSHOTS_DIR, 'mobile-product.png') });

  const whatsappHref = await publicPage.locator('[data-whatsapp]').getAttribute('href');
  assert.match(whatsappHref, /^https:\/\/wa\.me\/79991234567\?text=/);
  assert.match(decodeURIComponent(whatsappHref), /Здравствуйте, интересует этот товар: http:\/\/127\.0\.0\.1:\d+\/product\//);

  await publicPage.locator('[data-gallery-next]').click();
  await publicPage.waitForFunction(
    () => document.querySelector('[data-gallery-counter]')?.textContent?.trim() === '2 / 2',
  );

  await publicPage.evaluate(() => {
    document.querySelector('[data-whatsapp]')?.addEventListener('click', (event) => event.preventDefault(), { capture: true });
  });
  await publicPage.locator('[data-whatsapp]').click();
  await adminPage.waitForFunction(async () => {
    const response = await fetch('/api/admin/stats');
    const data = await response.json();
    return data.stats.allTime.whatsappClicks >= 1;
  }, null, { timeout: 5000 });

  const desktopContext = await browser.newContext({
    viewport: { width: 1366, height: 900 },
    deviceScaleFactor: 1,
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
    userAgent: DESKTOP_UA,
  });
  const desktopPage = await desktopContext.newPage();
  observe(desktopPage);

  await desktopPage.goto(`${baseUrl}/`);
  await desktopPage.locator('.product-grid').waitFor();
  await waitForImages(desktopPage);
  await assertNoHorizontalOverflow(desktopPage, 'Главная (компьютер)');
  await desktopPage.screenshot({ path: path.join(SCREENSHOTS_DIR, 'desktop-home.png') });

  await desktopPage.locator('.product-card').filter({ hasText: 'Платье в горошек' }).click();
  await desktopPage.waitForURL('**/product/*');
  await desktopPage.locator('[data-gallery]').waitFor();
  await waitForImages(desktopPage);
  await assertNoHorizontalOverflow(desktopPage, 'Карточка товара (компьютер)');
  await desktopPage.screenshot({ path: path.join(SCREENSHOTS_DIR, 'desktop-product.png') });

  const smallContext = await browser.newContext({
    viewport: { width: 320, height: 640 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
    userAgent: BROWSER_UA,
    storageState: await adminContext.storageState(),
  });
  const smallPage = await smallContext.newPage();
  observe(smallPage);

  await smallPage.goto(`${baseUrl}/`);
  await smallPage.locator('.product-grid').waitFor();
  await waitForImages(smallPage);
  await assertNoHorizontalOverflow(smallPage, 'Главная 320 px');
  await smallPage.screenshot({ path: path.join(SCREENSHOTS_DIR, 'mobile-home-320.png') });

  await smallPage.locator('.product-card').filter({ hasText: 'Платье в горошек' }).click();
  await smallPage.waitForURL('**/product/*');
  await smallPage.locator('[data-gallery]').waitFor();
  await waitForImages(smallPage);
  await assertNoHorizontalOverflow(smallPage, 'Карточка товара 320 px');

  await smallPage.goto(`${baseUrl}/admin`);
  await smallPage.locator('.admin-card').first().waitFor();
  await assertNoHorizontalOverflow(smallPage, 'Админка 320 px');

  await adminPage.goto(`${baseUrl}/admin/stats`);
  await adminPage.getByRole('heading', { name: 'Статистика' }).waitFor();
  await assertNoHorizontalOverflow(adminPage, 'Статистика');
  await auditAccessibility(adminPage, 'Статистика');
  await adminPage.screenshot({ path: path.join(SCREENSHOTS_DIR, 'mobile-stats.png') });

  await adminPage.goto(`${baseUrl}/admin`);
  const childCard = adminPage.locator('.admin-card').filter({ hasText: 'Детский свитер' });
  const childId = await childCard.getAttribute('data-product-id');
  assert.ok(childId);

  await childCard.locator('.js-move-product').click();
  await adminPage.locator('#move-dialog').waitFor({ state: 'visible' });
  await adminPage.locator('#move-dialog .choice').filter({ hasText: 'Подарочные' }).click();
  await adminPage.locator('#confirm-move').click();
  await adminPage.waitForFunction(
    (id) => document.querySelector(`.admin-card[data-product-id="${id}"]`)?.dataset.category === 'gifts',
    childId,
  );
  await adminPage.locator('#move-dialog').waitFor({ state: 'hidden' });

  await childCard.locator('.js-delete-product').click();
  await adminPage.locator('#delete-dialog').waitFor({ state: 'visible' });
  assert.equal(await adminPage.locator('#delete-dialog-title').textContent(), 'Точно удалить?');
  await adminPage.screenshot({ path: path.join(SCREENSHOTS_DIR, 'mobile-delete-dialog.png') });
  await adminPage.locator('#cancel-delete').click();
  await adminPage.locator('#delete-dialog').waitFor({ state: 'hidden' });

  await childCard.locator('.js-delete-product').click();
  await adminPage.locator('#delete-dialog').waitFor({ state: 'visible' });
  await adminPage.locator('#confirm-delete').click();
  await adminPage.waitForFunction(
    (id) => !document.querySelector(`.admin-card[data-product-id="${id}"]`),
    childId,
  );

  await adminPage.goto(`${baseUrl}/admin/settings`);
  await adminPage.getByLabel('Номер WhatsApp').waitFor();
  await auditAccessibility(adminPage, 'Настройки');
  await adminPage.screenshot({ path: path.join(SCREENSHOTS_DIR, 'mobile-settings.png') });

  assert.deepEqual(consoleErrors, [], `Ошибки в браузере:\n${consoleErrors.join('\n')}`);
  console.log('E2E-сценарий пройден. Скриншоты сохранены в screenshots/.');
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
  db.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
}
