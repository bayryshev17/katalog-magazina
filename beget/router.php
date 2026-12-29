<?php
declare(strict_types=1);

if (PHP_SAPI === 'cli-server') {
    $path = parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/';
    $file = __DIR__ . $path;

    if ($path !== '/' && (str_starts_with($path, '/inc/') || str_starts_with($path, '/storage/'))) {
        http_response_code(404);
        echo 'Not found';
        return true;
    }

    if ($path !== '/' && is_file($file)) {
        return false;
    }
}

require __DIR__ . '/index.php';
