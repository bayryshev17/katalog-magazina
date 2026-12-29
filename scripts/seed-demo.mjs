import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

import { PROJECT_ROOT, createConfig } from '../src/config.mjs';
import { openDatabase, getSettings } from '../src/db.mjs';
import { getAdmin } from '../src/auth.mjs';
import { processPhotoFiles, removeImageSet } from '../src/images.mjs';
import { createProductRecord } from '../src/products.mjs';
import { DEMO_PRODUCTS, renderDemoImage } from './demo-art.mjs';

const envPath = path.join(PROJECT_ROOT, '.env');
if (fs.existsSync(envPath)) {
  try {
    process.loadEnvFile(envPath);
  } catch {
    // Продолжаем с обычными переменными окружения.
  }
}

const config = createConfig();
const db = openDatabase(config);

try {
  if (!getAdmin(db)) {
    console.error('Сначала создайте вход в админку и номер WhatsApp на странице /admin.');
    process.exitCode = 1;
  } else if (!getSettings(db).whatsappNumber) {
    console.error('Сначала укажите номер WhatsApp в настройках админки.');
    process.exitCode = 1;
  } else {
    let added = 0;
    let skipped = 0;

    for (const demo of DEMO_PRODUCTS) {
      const exists = db.prepare('SELECT id FROM products WHERE name = ?').get(demo.title);
      if (exists) {
        skipped += 1;
        continue;
      }

      const imageBuffers = [];
      for (const image of demo.images) {
        const svg = renderDemoImage(image);
        imageBuffers.push({
          buffer: await sharp(Buffer.from(svg))
            .resize(1800, 2250, { fit: 'cover' })
            .jpeg({ quality: 90 })
            .toBuffer(),
        });
      }

      const processed = await processPhotoFiles(imageBuffers, config.uploadDir);
      try {
        createProductRecord(db, {
          name: demo.title,
          category: demo.category,
          sizes: demo.sizes,
        }, processed.map((image) => ({ base: image.base })));
        added += 1;
      } catch (error) {
        await Promise.all(processed.map((image) => removeImageSet(config.uploadDir, image.base)));
        throw error;
      }
    }

    console.log('');
    console.log(`Демо-товары: добавлено ${added}, пропущено уже существующих ${skipped}.`);
    console.log('Откройте сайт, чтобы посмотреть каталог. Перед настоящим запуском удалите демо-товары в админке.');
    console.log('');
  }
} finally {
  db.close();
}
