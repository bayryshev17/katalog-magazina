import path from 'node:path';
import express from 'express';
import compression from 'compression';
import multer from 'multer';

import { createConfig, CATEGORIES, isCategorySlug, categoryLabel } from './config.mjs';
import { openDatabase, getSettings, setSetting, transaction } from './db.mjs';
import {
  assertNoAdminExists,
  createAdmin,
  createSession,
  deleteOtherSessions,
  FailedLoginLimiter,
  getAdmin,
  getSession,
  hashPassword,
  logout,
  requireCsrf,
  setSessionCookie,
  updateAdminCredentials,
  verifyPassword,
} from './auth.mjs';
import {
  getCategoryCounts,
  getProductWithImages,
  getTotalProductCount,
  listAdminProducts,
  listProductsByCategory,
  createProductRecord,
  updateProductRecord,
  moveProductRecord,
  deleteProductRecord,
} from './products.mjs';
import {
  MAX_PRODUCT_IMAGES,
  processPhotoFiles,
  productPhotoUpload,
  removeImageSet,
} from './images.mjs';
import { getStats, recordPageView, recordWhatsAppClick } from './stats.mjs';
import {
  buildProductMessage,
  buildWhatsAppHref,
  normalizePhone,
  parseSizesInput,
  requestBaseUrl,
  UserError,
  validateLogin,
  validatePassword,
  validateProductName,
  validateShopName,
} from './utils.mjs';
import {
  adminProductsPage,
  bulkProductFormPage,
  loginPage,
  productFormPage,
  settingsPage,
  setupPage,
  statsPage,
} from './views/admin.mjs';
import { catalogPage, notFoundPage, productPage } from './views/public.mjs';

function parsePositiveInteger(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function parseJsonField(value, label) {
  if (value == null || value === '') return null;
  try {
    return JSON.parse(value);
  } catch {
    throw new UserError(`Не получилось прочитать поле «${label}». Обновите страницу и попробуйте ещё раз.`);
  }
}

function parseRemovedImageIds(value) {
  const parsed = parseJsonField(value, 'фото');
  if (parsed == null) return [];
  if (!Array.isArray(parsed)) {
    throw new UserError('Не получилось прочитать список фото. Обновите страницу и попробуйте ещё раз.');
  }

  const result = [];
  for (const item of parsed) {
    const id = Number(item);
    if (!Number.isInteger(id) || id <= 0) {
      throw new UserError('Не получилось прочитать список фото. Обновите страницу и попробуйте ещё раз.');
    }
    if (!result.includes(id)) result.push(id);
  }
  return result;
}

function parseImageOrder(value, { existingIds, newCount }) {
  const total = existingIds.length + newCount;
  const fallback = [
    ...existingIds.map((id) => `existing:${id}`),
    ...Array.from({ length: newCount }, (_item, index) => `new:${index}`),
  ];

  const parsed = parseJsonField(value, 'порядок фото');
  if (parsed == null) return fallback;

  if (!Array.isArray(parsed) || parsed.length !== total) {
    throw new UserError('Не получилось сохранить порядок фото. Попробуйте ещё раз.');
  }

  const existingSet = new Set(existingIds.map(String));
  const seenExisting = new Set();
  const seenNew = new Set();
  const result = [];

  for (const token of parsed) {
    if (typeof token !== 'string') {
      throw new UserError('Не получилось сохранить порядок фото. Попробуйте ещё раз.');
    }

    if (token.startsWith('existing:')) {
      const id = token.slice('existing:'.length);
      if (!existingSet.has(id) || seenExisting.has(id)) {
        throw new UserError('Не получилось сохранить порядок фото. Попробуйте ещё раз.');
      }
      seenExisting.add(id);
      result.push({ existingId: Number(id) });
      continue;
    }

    if (token.startsWith('new:')) {
      const index = Number(token.slice('new:'.length));
      if (!Number.isInteger(index) || index < 0 || index >= newCount || seenNew.has(index)) {
        throw new UserError('Не получилось сохранить порядок фото. Попробуйте ещё раз.');
      }
      seenNew.add(index);
      result.push({ newIndex: index });
      continue;
    }

    throw new UserError('Не получилось сохранить порядок фото. Попробуйте ещё раз.');
  }

  return result;
}

function validateCategory(value) {
  if (!isCategorySlug(value)) {
    throw new UserError('Выберите категорию товара.');
  }
  return value;
}

function multerErrorMessage(error) {
  if (error.code === 'LIMIT_FILE_SIZE') {
    return 'Фото слишком большое. Выберите фото поменьше.';
  }
  if (['LIMIT_FILE_COUNT', 'LIMIT_UNEXPECTED_FILE'].includes(error.code)) {
    return `Можно добавить не больше ${MAX_PRODUCT_IMAGES} фото.`;
  }
  if (error.code === 'LIMIT_FIELD_VALUE' || error.code === 'LIMIT_FIELD_COUNT') {
    return 'Слишком много данных в форме. Сократите список размеров и попробуйте ещё раз.';
  }
  return 'Не получилось загрузить фото. Попробуйте ещё раз.';
}

export function createApp(options = {}) {
  const config = options.config || createConfig();
  const now = typeof options.now === 'function' ? options.now : () => new Date();
  const db = openDatabase(config);
  const app = express();
  const loginLimiter = options.loginLimiter || new FailedLoginLimiter();

  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');
  app.locals.db = db;
  app.locals.config = config;

  app.use(compression());
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Content-Security-Policy', [
      "default-src 'self'",
      "img-src 'self' data: blob:",
      "style-src 'self'",
      "script-src 'self'",
      "font-src 'self'",
      "connect-src 'self'",
      "form-action 'self'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
    ].join('; '));
    if (req.secure) {
      res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
    }
    if (req.path.startsWith('/admin') || req.path.startsWith('/api')) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    next();
  });

  app.use(express.json({ limit: '32kb' }));
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));

  app.use('/assets', express.static(path.join(config.publicDir, 'assets'), {
    index: false,
    maxAge: '1h',
    etag: true,
  }));
  app.use('/media', express.static(config.uploadDir, {
    index: false,
    maxAge: '365d',
    immutable: true,
    dotfiles: 'deny',
    fallthrough: true,
  }));

  const loadSession = (req, res, next) => {
    req.adminSession = getSession(req, db, now());
    res.setHeader('Cache-Control', 'no-store');
    next();
  };
  app.use('/admin', loadSession);
  app.use('/api/admin', loadSession);

  const requireAdminPage = (req, res, next) => {
    if (!req.adminSession) return res.redirect(302, '/admin');
    next();
  };

  const requireAdminApi = (req, res, next) => {
    if (!req.adminSession) {
      return res.status(401).json({ error: 'Вход закончился. Войдите в админку заново.' });
    }
    next();
  };

  const requireApiCsrf = (req, res, next) => {
    if (!requireCsrf(req, req.adminSession)) {
      return res.status(403).json({ error: 'Обновите страницу и попробуйте ещё раз.' });
    }
    next();
  };

  const shopName = () => getSettings(db).shopName;

  app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send([
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /api',
      '',
    ].join('\n'));
  });

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/', (req, res) => {
    const settings = getSettings(db);
    const counts = getCategoryCounts(db);

    const requested = typeof req.query.category === 'string' ? req.query.category : '';
    if (requested && !isCategorySlug(requested)) {
      return res.redirect(302, '/');
    }

    const category = requested
      || CATEGORIES.find((item) => counts[item.slug] > 0)?.slug
      || 'women';

    const products = listProductsByCategory(db, category);
    const totalProducts = getTotalProductCount(db);
    const html = catalogPage({
      shopName: settings.shopName,
      activeCategory: category,
      counts,
      products,
      totalProducts,
    });

    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET') {
      recordPageView(db, req, res, { path: req.originalUrl, now: now() });
    }
    res.type('html').send(html);
  });

  app.get('/product/:id', (req, res) => {
    const productId = parsePositiveInteger(req.params.id);
    const product = productId ? getProductWithImages(db, productId) : null;
    const settings = getSettings(db);

    if (!product) {
      res.status(404).setHeader('Cache-Control', 'no-store');
      return res.type('html').send(notFoundPage({ shopName: settings.shopName }));
    }

    const baseUrl = requestBaseUrl(req, config);
    const productUrl = baseUrl ? `${baseUrl}/product/${product.id}` : `/product/${product.id}`;
    const message = buildProductMessage(productUrl);
    const whatsappHref = settings.whatsappNumber
      ? buildWhatsAppHref(settings.whatsappNumber, message)
      : '#';
    const ogImageUrl = product.images[0] && baseUrl
      ? `${baseUrl}/media/${product.images[0].base}-1400.webp`
      : null;

    const html = productPage({
      shopName: settings.shopName,
      product,
      images: product.images,
      whatsappHref,
      productUrl,
      ogImageUrl,
    });

    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET') {
      recordPageView(db, req, res, {
        path: req.originalUrl,
        productId: product.id,
        now: now(),
      });
    }
    res.type('html').send(html);
  });

  app.post('/api/events/whatsapp', (req, res) => {
    const productId = parsePositiveInteger(req.body?.productId);
    if (!productId || !getProductWithImages(db, productId)) {
      return res.status(204).end();
    }

    recordWhatsAppClick(db, req, res, { productId, now: now() });
    res.status(204).end();
  });

  app.get('/admin', (req, res) => {
    const settings = getSettings(db);

    if (!getAdmin(db)) {
      return res.type('html').send(setupPage({ shopName: settings.shopName }));
    }

    if (!req.adminSession) {
      return res.type('html').send(loginPage({ shopName: settings.shopName }));
    }

    const products = listAdminProducts(db);
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(adminProductsPage({
      shopName: settings.shopName,
      session: req.adminSession,
      products,
      saved: req.query.saved === '1',
      notFound: req.query.notfound === '1',
      added: parsePositiveInteger(req.query.added) || 0,
    }));
  });

  app.get('/admin/login', (req, res) => {
    if (!getAdmin(db)) return res.redirect(302, '/admin');
    if (req.adminSession) return res.redirect(302, '/admin');

    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(loginPage({ shopName: shopName() }));
  });

  app.get('/admin/setup', (req, res) => {
    if (getAdmin(db)) return res.redirect(302, '/admin');

    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(setupPage({ shopName: shopName() }));
  });

  app.post('/admin/setup', async (req, res) => {
    if (getAdmin(db)) return res.redirect(302, '/admin');

    try {
      const login = validateLogin(req.body.login);
      const password = validatePassword(req.body.password, req.body.password2);
      const whatsapp = normalizePhone(req.body.whatsapp);
      const passwordHash = await hashPassword(password);
      const timestamp = now();

      assertNoAdminExists(db);
      const session = transaction(db, () => {
        assertNoAdminExists(db);
        createAdmin(db, login, passwordHash, timestamp);
        setSetting(db, 'whatsapp_number', whatsapp);
        return createSession(db, 1, timestamp);
      });

      setSessionCookie(res, req, session.id);
      return res.redirect(303, '/admin');
    } catch (error) {
      const message = error instanceof UserError
        ? error.userMessage
        : 'Не получилось создать вход. Попробуйте ещё раз.';
      if (!(error instanceof UserError)) console.error(error);

      res.status(error.status || 400).type('html').send(setupPage({
        shopName: shopName(),
        error: message,
        values: { login: req.body.login, whatsapp: req.body.whatsapp },
      }));
    }
  });

  app.post('/admin/login', async (req, res) => {
    const settings = getSettings(db);
    const admin = getAdmin(db);
    if (!admin) return res.redirect(302, '/admin');

    const limiter = loginLimiter;
    const limiterKey = req.ip || 'unknown';

    if (limiter.isBlocked(limiterKey)) {
      return res.status(429).type('html').send(loginPage({
        shopName: settings.shopName,
        login: req.body.login,
        error: 'Слишком много попыток. Попробуйте ещё раз через 15 минут.',
      }));
    }

    try {
      const matches = await verifyPassword(String(req.body.password || ''), admin.password_hash);
      if (!matches) {
        limiter.recordFailure(limiterKey);
        return res.status(401).type('html').send(loginPage({
          shopName: settings.shopName,
          login: req.body.login,
          error: 'Неверный логин или пароль. Проверьте и попробуйте ещё раз.',
        }));
      }

      limiter.reset(limiterKey);
      const session = createSession(db, admin.id, now());
      setSessionCookie(res, req, session.id);
      return res.redirect(303, '/admin');
    } catch (error) {
      console.error(error);
      return res.status(500).type('html').send(loginPage({
        shopName: settings.shopName,
        login: req.body.login,
        error: 'Не получилось войти. Попробуйте ещё раз.',
      }));
    }
  });

  app.post('/admin/logout', (req, res) => {
    if (!req.adminSession) return res.redirect(302, '/admin');
    if (!requireCsrf(req, req.adminSession)) {
      return res.status(403).type('text').send('Обновите страницу и попробуйте ещё раз.');
    }

    logout(req, db, res);
    return res.redirect(303, '/admin');
  });

  app.get('/admin/products/new', requireAdminPage, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(productFormPage({
      shopName: shopName(),
      session: req.adminSession,
    }));
  });

  app.get('/admin/products/bulk', requireAdminPage, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(bulkProductFormPage({
      shopName: shopName(),
      session: req.adminSession,
    }));
  });

  app.get('/admin/products/:id/edit', requireAdminPage, (req, res) => {
    const productId = parsePositiveInteger(req.params.id);
    const product = productId ? getProductWithImages(db, productId) : null;

    if (!product) return res.redirect(302, '/admin?notfound=1');

    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(productFormPage({
      shopName: shopName(),
      session: req.adminSession,
      product,
      images: product.images,
    }));
  });

  app.get('/admin/stats', requireAdminPage, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(statsPage({
      shopName: shopName(),
      session: req.adminSession,
      stats: getStats(db, config, now()),
    }));
  });

  app.get('/admin/settings', requireAdminPage, (req, res) => {
    const settings = getSettings(db);
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(settingsPage({
      shopName: settings.shopName,
      session: req.adminSession,
      settings,
      adminLogin: req.adminSession.login,
      saved: req.query.saved === '1',
    }));
  });

  app.post('/admin/settings', async (req, res) => {
    if (!req.adminSession) return res.redirect(302, '/admin');

    const renderError = (message, status = 400) => {
      const settings = getSettings(db);
      return res.status(status).type('html').send(settingsPage({
        shopName: settings.shopName,
        session: req.adminSession,
        settings,
        adminLogin: req.adminSession.login,
        error: message,
      }));
    };

    if (!requireCsrf(req, req.adminSession)) {
      return renderError('Обновите страницу и попробуйте ещё раз.', 403);
    }

    try {
      const form = req.body.form;

      if (form === 'shop') {
        const newShopName = validateShopName(req.body.shopName);
        const whatsapp = normalizePhone(req.body.whatsapp);
        setSetting(db, 'shop_name', newShopName);
        setSetting(db, 'whatsapp_number', whatsapp);
        return res.redirect(303, '/admin/settings?saved=1');
      }

      if (form === 'login') {
        const login = validateLogin(req.body.login);
        const newPassword = String(req.body.newPassword || '');
        const newPassword2 = String(req.body.newPassword2 || '');
        let passwordHash = null;

        if (newPassword) {
          validatePassword(newPassword, newPassword2);
          passwordHash = await hashPassword(newPassword);
        }

        updateAdminCredentials(db, { login, passwordHash }, now());
        if (passwordHash) deleteOtherSessions(db, req.adminSession.sessionId);
        return res.redirect(303, '/admin/settings?saved=1');
      }

      throw new UserError('Не получилось понять, что нужно сохранить. Обновите страницу.');
    } catch (error) {
      if (error instanceof UserError) return renderError(error.userMessage, error.status || 400);
      console.error(error);
      return renderError('Не получилось сохранить настройки. Попробуйте ещё раз.', 500);
    }
  });

  app.post(
    '/api/admin/products',
    requireAdminApi,
    requireApiCsrf,
    productPhotoUpload,
    async (req, res, next) => {
      let newImages = [];
      let keepNewFiles = false;

      try {
        const name = validateProductName(req.body.title);
        const category = validateCategory(req.body.category);
        const sizes = parseSizesInput(req.body.sizes);
        const files = Array.isArray(req.files) ? req.files : [];

        if (files.length === 0) throw new UserError('Добавьте хотя бы одно фото.');
        if (files.length > MAX_PRODUCT_IMAGES) {
          throw new UserError(`Можно добавить не больше ${MAX_PRODUCT_IMAGES} фото.`);
        }

        const order = parseImageOrder(req.body.order, {
          existingIds: [],
          newCount: files.length,
        });

        newImages = await processPhotoFiles(files, config.uploadDir);
        const ordered = order.map((item) => ({ base: newImages[item.newIndex].base }));

        const product = createProductRecord(db, { name, category, sizes }, ordered, now());
        keepNewFiles = true;
        res.status(201).json({ ok: true, product });
      } catch (error) {
        next(error);
      } finally {
        if (!keepNewFiles && newImages.length) {
          await Promise.allSettled(newImages.map((image) => removeImageSet(config.uploadDir, image.base)));
        }
      }
    },
  );

  app.post(
    '/api/admin/products/:id',
    requireAdminApi,
    requireApiCsrf,
    productPhotoUpload,
    async (req, res, next) => {
      let newImages = [];
      let keepNewFiles = false;

      try {
        const productId = parsePositiveInteger(req.params.id);
        const existingProduct = productId ? getProductWithImages(db, productId) : null;
        if (!existingProduct) throw new UserError('Товар не найден. Возможно, он уже удалён.', 404);

        const name = validateProductName(req.body.title);
        const category = validateCategory(req.body.category);
        const sizes = parseSizesInput(req.body.sizes);
        const files = Array.isArray(req.files) ? req.files : [];
        const removedIds = parseRemovedImageIds(req.body.removeImageIds);
        const existingIds = existingProduct.images.map((image) => image.id);

        for (const id of removedIds) {
          if (!existingIds.includes(id)) {
            throw new UserError('Не получилось понять, какие фото убрать. Обновите страницу и попробуйте ещё раз.');
          }
        }

        const keptExisting = existingProduct.images.filter((image) => !removedIds.includes(image.id));
        if (keptExisting.length + files.length === 0) {
          throw new UserError('Добавьте хотя бы одно фото.');
        }
        if (keptExisting.length + files.length > MAX_PRODUCT_IMAGES) {
          throw new UserError(`Можно добавить не больше ${MAX_PRODUCT_IMAGES} фото.`);
        }

        const order = parseImageOrder(req.body.order, {
          existingIds: keptExisting.map((image) => image.id),
          newCount: files.length,
        });

        newImages = await processPhotoFiles(files, config.uploadDir);

        const finalImages = order.map((item) => {
          if (item.existingId) {
            const existing = keptExisting.find((image) => image.id === item.existingId);
            return { existingId: existing.id, base: existing.base };
          }
          return { base: newImages[item.newIndex].base };
        });

        const product = updateProductRecord(
          db,
          productId,
          { name, category, sizes },
          finalImages,
          removedIds,
          now(),
        );
        if (!product) throw new UserError('Товар не найден. Возможно, он уже удалён.', 404);

        keepNewFiles = true;

        const removedImages = existingProduct.images.filter((image) => removedIds.includes(image.id));
        const cleanupResults = await Promise.allSettled(
          removedImages.map((image) => removeImageSet(config.uploadDir, image.base)),
        );
        for (const result of cleanupResults) {
          if (result.status === 'rejected') console.error('Не удалось удалить старый файл фото:', result.reason);
        }

        res.json({ ok: true, product });
      } catch (error) {
        next(error);
      } finally {
        if (!keepNewFiles && newImages.length) {
          await Promise.allSettled(newImages.map((image) => removeImageSet(config.uploadDir, image.base)));
        }
      }
    },
  );

  app.patch('/api/admin/products/:id/category', requireAdminApi, requireApiCsrf, (req, res, next) => {
    try {
      const productId = parsePositiveInteger(req.params.id);
      const category = validateCategory(req.body?.category);
      if (!productId || !moveProductRecord(db, productId, category, now())) {
        throw new UserError('Товар не найден. Возможно, он уже удалён.', 404);
      }

      res.json({ ok: true, category, label: categoryLabel(category) });
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/admin/products/:id', requireAdminApi, requireApiCsrf, async (req, res, next) => {
    try {
      const productId = parsePositiveInteger(req.params.id);
      const deleted = productId ? deleteProductRecord(db, productId) : null;
      if (!deleted) throw new UserError('Товар не найден. Возможно, он уже удалён.', 404);

      const cleanupResults = await Promise.allSettled(
        deleted.images.map((image) => removeImageSet(config.uploadDir, image.base)),
      );
      for (const result of cleanupResults) {
        if (result.status === 'rejected') console.error('Не удалось удалить файл фото:', result.reason);
      }
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/admin/stats', requireAdminApi, (req, res) => {
    res.json({ ok: true, stats: getStats(db, config, now()) });
  });

  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'Не найдено.' });
    }
    return next();
  });

  app.use((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return res.status(404).type('text').send('Страница не найдена.');
    }
    res.status(404).setHeader('Cache-Control', 'no-store');
    return res.type('html').send(notFoundPage({ shopName: shopName() }));
  });

  app.use((error, req, res, _next) => {
    if (res.headersSent) return;
    if (error instanceof multer.MulterError) {
      const message = multerErrorMessage(error);
      return req.path.startsWith('/api/')
        ? res.status(400).json({ error: message })
        : res.status(400).type('text').send(message);
    }

    const isApi = req.path.startsWith('/api/');
    const tooLarge = error.type === 'entity.too.large';
    const status = error instanceof UserError
      ? error.status
      : tooLarge
        ? 413
        : error.type === 'entity.parse.failed'
          ? 400
          : 500;
    const message = error instanceof UserError
      ? error.userMessage
      : tooLarge
        ? 'Слишком много данных. Сократите текст и попробуйте ещё раз.'
        : 'Не получилось выполнить действие. Попробуйте ещё раз.';

    if (!(error instanceof UserError) && !tooLarge) {
      console.error(error);
    }

    if (isApi) {
      return res.status(status).json({ error: message });
    }
    return res.status(status).type('text').send(message);
  });

  return app;
}
