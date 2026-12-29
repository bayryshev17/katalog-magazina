<?php
declare(strict_types=1);

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) return $pdo;

    if (!extension_loaded('pdo_sqlite')) {
        throw new RuntimeException('На хостинге не включено расширение pdo_sqlite для PHP.');
    }

    if (!is_dir(STORAGE_DIR) && !@mkdir(STORAGE_DIR, 0775, true)) {
        throw new RuntimeException('Не удалось создать папку storage. Проверьте права на запись.');
    }

    $pdo = new PDO('sqlite:' . DB_PATH, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $pdo->exec('PRAGMA journal_mode = WAL;');
    $pdo->exec('PRAGMA foreign_keys = ON;');
    $pdo->exec('PRAGMA busy_timeout = 5000;');

    migrate_database($pdo);
    seed_defaults($pdo);

    return $pdo;
}

function migrate_database(PDO $pdo): void
{
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS admin (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            login TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sessions (
            id TEXT PRIMARY KEY,
            admin_id INTEGER NOT NULL REFERENCES admin(id) ON DELETE CASCADE,
            csrf_token TEXT NOT NULL,
            created_at TEXT NOT NULL,
            expires_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            category TEXT NOT NULL CHECK (category IN ('women', 'men', 'kids', 'gifts')),
            sizes TEXT NOT NULL DEFAULT '[]',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS product_images (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
            base TEXT NOT NULL UNIQUE,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_product_images_product
            ON product_images(product_id, sort_order, id);

        CREATE TABLE IF NOT EXISTS events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            type TEXT NOT NULL CHECK (type IN ('page_view', 'product_view', 'whatsapp_click')),
            visitor_id TEXT NOT NULL,
            path TEXT,
            product_id INTEGER,
            referrer TEXT,
            user_agent TEXT,
            occurred_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_events_time
            ON events(occurred_at);
        CREATE INDEX IF NOT EXISTS idx_events_type_time
            ON events(type, occurred_at);
        CREATE INDEX IF NOT EXISTS idx_events_visitor_time
            ON events(visitor_id, occurred_at);
        CREATE INDEX IF NOT EXISTS idx_events_product_time
            ON events(product_id, occurred_at);

        CREATE TABLE IF NOT EXISTS login_attempts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ip TEXT NOT NULL,
            attempted_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_login_attempts_time
            ON login_attempts(attempted_at);
    ");
}

function seed_defaults(PDO $pdo): void
{
    $stmt = $pdo->prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
    $stmt->execute(['shop_name', DEFAULT_SHOP_NAME]);
}

function get_setting(string $key, string $fallback = ''): string
{
    $stmt = db()->prepare('SELECT value FROM settings WHERE key = ?');
    $stmt->execute([$key]);
    $value = $stmt->fetchColumn();
    return $value === false ? $fallback : (string) $value;
}

function set_setting(string $key, string $value): void
{
    $stmt = db()->prepare("
        INSERT INTO settings (key, value) VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
    ");
    $stmt->execute([$key, (string) $value]);
}

function get_settings(): array
{
    $rows = db()->query('SELECT key, value FROM settings')->fetchAll();
    $values = [];
    foreach ($rows as $row) $values[$row['key']] = $row['value'];

    return [
        'shopName' => $values['shop_name'] ?? DEFAULT_SHOP_NAME,
        'whatsappNumber' => $values['whatsapp_number'] ?? '',
    ];
}

function db_transaction(callable $callback)
{
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $result = $callback($pdo);
        $pdo->commit();
        return $result;
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
}

function hydrate_product(array $row): array
{
    $sizes = [];
    $decoded = json_decode((string) ($row['sizes'] ?? '[]'), true);
    if (is_array($decoded)) {
        foreach ($decoded as $size) $sizes[] = (string) $size;
    }

    return [
        'id' => (int) $row['id'],
        'name' => (string) $row['name'],
        'category' => (string) $row['category'],
        'sizes' => $sizes,
        'createdAt' => (string) ($row['created_at'] ?? ''),
        'updatedAt' => (string) ($row['updated_at'] ?? ''),
        'coverBase' => isset($row['cover_base']) && $row['cover_base'] !== null ? (string) $row['cover_base'] : null,
        'imageCount' => (int) ($row['image_count'] ?? 0),
    ];
}

function get_category_counts(): array
{
    $counts = [];
    foreach (CATEGORIES as $slug => $_label) $counts[$slug] = 0;

    $rows = db()->query('SELECT category, COUNT(*) AS count FROM products GROUP BY category')->fetchAll();
    foreach ($rows as $row) $counts[$row['category']] = (int) $row['count'];
    return $counts;
}

function get_total_product_count(): int
{
    return (int) db()->query('SELECT COUNT(*) FROM products')->fetchColumn();
}

function list_products_by_category(string $category): array
{
    $stmt = db()->prepare("
        SELECT p.id, p.name, p.category, p.sizes, p.created_at, p.updated_at,
            (SELECT pi.base FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS cover_base,
            (SELECT COUNT(*) FROM product_images pi WHERE pi.product_id = p.id) AS image_count
        FROM products p
        WHERE p.category = ?
        ORDER BY p.created_at DESC, p.id DESC
    ");
    $stmt->execute([$category]);
    return array_map('hydrate_product', $stmt->fetchAll());
}

function list_admin_products(): array
{
    $rows = db()->query("
        SELECT p.id, p.name, p.category, p.sizes, p.created_at, p.updated_at,
            (SELECT pi.base FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS cover_base,
            (SELECT COUNT(*) FROM product_images pi WHERE pi.product_id = p.id) AS image_count
        FROM products p
        ORDER BY p.created_at DESC, p.id DESC
    ")->fetchAll();
    return array_map('hydrate_product', $rows);
}

function get_product_images(int $productId): array
{
    $stmt = db()->prepare('
        SELECT id, product_id, base, sort_order
        FROM product_images
        WHERE product_id = ?
        ORDER BY sort_order ASC, id ASC
    ');
    $stmt->execute([$productId]);

    $images = [];
    foreach ($stmt->fetchAll() as $row) {
        $images[] = [
            'id' => (int) $row['id'],
            'productId' => (int) $row['product_id'],
            'base' => (string) $row['base'],
            'sortOrder' => (int) $row['sort_order'],
        ];
    }
    return $images;
}

function get_product(int $productId): ?array
{
    $stmt = db()->prepare("
        SELECT p.id, p.name, p.category, p.sizes, p.created_at, p.updated_at,
            (SELECT pi.base FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS cover_base,
            (SELECT COUNT(*) FROM product_images pi WHERE pi.product_id = p.id) AS image_count
        FROM products p
        WHERE p.id = ?
    ");
    $stmt->execute([$productId]);
    $row = $stmt->fetch();
    return $row ? hydrate_product($row) : null;
}

function get_product_with_images(int $productId): ?array
{
    $product = get_product($productId);
    if (!$product) return null;
    $product['images'] = get_product_images($productId);
    return $product;
}

function create_product_record(string $name, string $category, array $sizes, array $orderedBases): array
{
    $timestamp = now_iso();

    return db_transaction(function (PDO $pdo) use ($name, $category, $sizes, $orderedBases, $timestamp) {
        $stmt = $pdo->prepare('INSERT INTO products (name, category, sizes, created_at, updated_at) VALUES (?, ?, ?, ?, ?)');
        $stmt->execute([$name, $category, json_encode($sizes, JSON_UNESCAPED_UNICODE), $timestamp, $timestamp]);
        $productId = (int) $pdo->lastInsertId();

        $insertImage = $pdo->prepare('INSERT INTO product_images (product_id, base, sort_order, created_at) VALUES (?, ?, ?, ?)');
        foreach ($orderedBases as $index => $base) {
            $insertImage->execute([$productId, $base, $index, $timestamp]);
        }

        return get_product_with_images($productId);
    });
}

function update_product_record(int $productId, string $name, string $category, array $sizes, array $finalImages, array $removedExistingIds): ?array
{
    $timestamp = now_iso();

    return db_transaction(function (PDO $pdo) use ($productId, $name, $category, $sizes, $finalImages, $removedExistingIds, $timestamp) {
        $stmt = $pdo->prepare('UPDATE products SET name = ?, category = ?, sizes = ?, updated_at = ? WHERE id = ?');
        $stmt->execute([$name, $category, json_encode($sizes, JSON_UNESCAPED_UNICODE), $timestamp, $productId]);

        $delete = $pdo->prepare('DELETE FROM product_images WHERE product_id = ? AND id = ?');
        foreach ($removedExistingIds as $id) $delete->execute([$productId, $id]);

        $updateExisting = $pdo->prepare('UPDATE product_images SET sort_order = ? WHERE product_id = ? AND id = ?');
        $insert = $pdo->prepare('INSERT INTO product_images (product_id, base, sort_order, created_at) VALUES (?, ?, ?, ?)');

        foreach ($finalImages as $index => $image) {
            if (!empty($image['existingId'])) {
                $updateExisting->execute([$index, $productId, (int) $image['existingId']]);
            } else {
                $insert->execute([$productId, $image['base'], $index, $timestamp]);
            }
        }

        return get_product_with_images($productId);
    });
}

function move_product_record(int $productId, string $category): bool
{
    $stmt = db()->prepare('UPDATE products SET category = ?, updated_at = ? WHERE id = ?');
    $stmt->execute([$category, now_iso(), $productId]);
    return $stmt->rowCount() > 0;
}

function delete_product_record(int $productId): ?array
{
    $product = get_product_with_images($productId);
    if (!$product) return null;

    db_transaction(function (PDO $pdo) use ($productId) {
        $pdo->prepare('DELETE FROM products WHERE id = ?')->execute([$productId]);
    });

    return ['product' => $product, 'images' => $product['images']];
}
