import { CATEGORIES } from './config.mjs';
import { transaction } from './db.mjs';

function parseStoredSizes(value) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function hydrateProduct(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    name: row.name,
    category: row.category,
    sizes: parseStoredSizes(row.sizes),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    coverBase: row.cover_base || null,
    imageCount: Number(row.image_count || 0),
  };
}

export function getCategoryCounts(db) {
  const counts = Object.fromEntries(CATEGORIES.map((category) => [category.slug, 0]));
  const rows = db.prepare('SELECT category, COUNT(*) AS count FROM products GROUP BY category').all();
  for (const row of rows) counts[row.category] = Number(row.count);
  return counts;
}

export function getTotalProductCount(db) {
  return Number(db.prepare('SELECT COUNT(*) AS count FROM products').get().count);
}

export function listProductsByCategory(db, category) {
  const rows = db.prepare(`
    SELECT
      p.id,
      p.name,
      p.category,
      p.sizes,
      p.created_at,
      p.updated_at,
      (
        SELECT pi.base
        FROM product_images pi
        WHERE pi.product_id = p.id
        ORDER BY pi.sort_order ASC, pi.id ASC
        LIMIT 1
      ) AS cover_base,
      (
        SELECT COUNT(*)
        FROM product_images pi
        WHERE pi.product_id = p.id
      ) AS image_count
    FROM products p
    WHERE p.category = ?
    ORDER BY p.created_at DESC, p.id DESC
  `).all(category);

  return rows.map(hydrateProduct);
}

export function listAdminProducts(db) {
  const rows = db.prepare(`
    SELECT
      p.id,
      p.name,
      p.category,
      p.sizes,
      p.created_at,
      p.updated_at,
      (
        SELECT pi.base
        FROM product_images pi
        WHERE pi.product_id = p.id
        ORDER BY pi.sort_order ASC, pi.id ASC
        LIMIT 1
      ) AS cover_base,
      (
        SELECT COUNT(*)
        FROM product_images pi
        WHERE pi.product_id = p.id
      ) AS image_count
    FROM products p
    ORDER BY p.created_at DESC, p.id DESC
  `).all();

  return rows.map(hydrateProduct);
}

export function getProductImages(db, productId) {
  return db.prepare(`
    SELECT id, product_id, base, sort_order
    FROM product_images
    WHERE product_id = ?
    ORDER BY sort_order ASC, id ASC
  `).all(productId).map((row) => ({
    id: Number(row.id),
    productId: Number(row.product_id),
    base: row.base,
    sortOrder: Number(row.sort_order),
  }));
}

export function getProductById(db, productId) {
  const row = db.prepare(`
    SELECT
      p.id,
      p.name,
      p.category,
      p.sizes,
      p.created_at,
      p.updated_at,
      (
        SELECT pi.base
        FROM product_images pi
        WHERE pi.product_id = p.id
        ORDER BY pi.sort_order ASC, pi.id ASC
        LIMIT 1
      ) AS cover_base,
      (
        SELECT COUNT(*)
        FROM product_images pi
        WHERE pi.product_id = p.id
      ) AS image_count
    FROM products p
    WHERE p.id = ?
  `).get(productId);

  return hydrateProduct(row);
}

export function getProductWithImages(db, productId) {
  const product = getProductById(db, productId);
  if (!product) return null;
  return { ...product, images: getProductImages(db, productId) };
}

export function createProductRecord(db, { name, category, sizes }, orderedImages, now = new Date()) {
  const timestamp = now.toISOString();

  return transaction(db, () => {
    const result = db.prepare(`
      INSERT INTO products (name, category, sizes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(name, category, JSON.stringify(sizes), timestamp, timestamp);

    const productId = Number(result.lastInsertRowid);
    const insertImage = db.prepare(`
      INSERT INTO product_images (product_id, base, sort_order, created_at)
      VALUES (?, ?, ?, ?)
    `);

    orderedImages.forEach((image, index) => {
      insertImage.run(productId, image.base, index, timestamp);
    });

    return getProductWithImages(db, productId);
  });
}

export function updateProductRecord(db, productId, { name, category, sizes }, finalImages, removedExistingIds, now = new Date()) {
  const timestamp = now.toISOString();

  return transaction(db, () => {
    const result = db.prepare(`
      UPDATE products
      SET name = ?, category = ?, sizes = ?, updated_at = ?
      WHERE id = ?
    `).run(name, category, JSON.stringify(sizes), timestamp, productId);

    if (Number(result.changes) === 0) return null;

    const deleteImage = db.prepare('DELETE FROM product_images WHERE product_id = ? AND id = ?');
    for (const imageId of removedExistingIds) {
      deleteImage.run(productId, imageId);
    }

    const updateExisting = db.prepare(`
      UPDATE product_images
      SET sort_order = ?
      WHERE product_id = ? AND id = ?
    `);
    const insertImage = db.prepare(`
      INSERT INTO product_images (product_id, base, sort_order, created_at)
      VALUES (?, ?, ?, ?)
    `);

    finalImages.forEach((image, index) => {
      if (image.existingId) {
        updateExisting.run(index, productId, image.existingId);
      } else {
        insertImage.run(productId, image.base, index, timestamp);
      }
    });

    return getProductWithImages(db, productId);
  });
}

export function moveProductRecord(db, productId, category, now = new Date()) {
  const result = db.prepare(`
    UPDATE products
    SET category = ?, updated_at = ?
    WHERE id = ?
  `).run(category, now.toISOString(), productId);

  return Number(result.changes) > 0;
}

export function deleteProductRecord(db, productId) {
  const images = getProductImages(db, productId);
  const product = getProductById(db, productId);
  if (!product) return null;

  transaction(db, () => {
    db.prepare('DELETE FROM products WHERE id = ?').run(productId);
  });

  return { product, images };
}
