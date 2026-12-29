import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import multer from 'multer';
import sharp from 'sharp';
import { UserError } from './utils.mjs';

export const IMAGE_WIDTHS = [480, 800, 1400];
export const MAX_PRODUCT_IMAGES = 10;
export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/pjpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/heic',
  'image/heif',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: MAX_PRODUCT_IMAGES,
    fields: 30,
    fieldSize: 200 * 1024,
  },
  fileFilter(_req, file, callback) {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      callback(null, true);
    } else {
      callback(new UserError('Можно загрузить только фото: JPG, PNG или WEBP.'));
    }
  },
});

export const productPhotoUpload = upload.array('photos', MAX_PRODUCT_IMAGES);

export async function processPhotoFiles(files, uploadDir) {
  if (!Array.isArray(files) || files.length === 0) return [];
  if (files.length > MAX_PRODUCT_IMAGES) {
    throw new UserError(`Можно добавить не больше ${MAX_PRODUCT_IMAGES} фото.`);
  }

  const processed = [];

  try {
    for (const file of files) {
      const base = randomBytes(16).toString('hex');

      try {
        await createImageSet(file.buffer, uploadDir, base);
      } catch (error) {
        await removeImageSet(uploadDir, base);
        if (error instanceof UserError) throw error;
        throw new UserError('Не удалось обработать фото. Попробуйте выбрать другое фото.');
      }

      processed.push({ base });
    }
  } catch (error) {
    await Promise.allSettled(processed.map((image) => removeImageSet(uploadDir, image.base)));
    throw error;
  }

  return processed;
}

async function createImageSet(buffer, uploadDir, base) {
  const metadata = await sharp(buffer, {
    failOn: 'error',
    limitInputPixels: 60_000_000,
    animated: false,
  }).metadata();

  if (!metadata.width || !metadata.height) {
    throw new UserError('Не удалось открыть фото. Попробуйте выбрать другое.');
  }

  for (const width of IMAGE_WIDTHS) {
    const outputPath = path.join(uploadDir, `${base}-${width}.webp`);
    const quality = width === 1400 ? 84 : 80;

    await sharp(buffer, {
      failOn: 'error',
      limitInputPixels: 60_000_000,
      animated: false,
    })
      .rotate()
      .resize({
        width,
        height: width,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality, effort: 4 })
      .toFile(outputPath);
  }
}

export async function removeImageSet(uploadDir, base) {
  if (!/^[a-f0-9]{32}$/.test(String(base))) return;

  await Promise.all(IMAGE_WIDTHS.map((width) => (
    fs.rm(path.join(uploadDir, `${base}-${width}.webp`), { force: true })
  )));
}

export function imageUrl(base, width = 800) {
  return `/media/${base}-${width}.webp`;
}
