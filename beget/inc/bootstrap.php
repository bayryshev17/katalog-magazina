<?php
declare(strict_types=1);

if (!defined('APP_ROOT')) {
    define('APP_ROOT', dirname(__DIR__));
}

define('STORAGE_DIR', APP_ROOT . '/storage');
define('MEDIA_DIR', APP_ROOT . '/media');
define('DB_PATH', STORAGE_DIR . '/shop.sqlite');

const CATEGORIES = [
    'women' => 'Женская одежда',
    'men' => 'Мужская одежда',
    'kids' => 'Детская одежда',
    'gifts' => 'Подарочные',
];

const DEFAULT_SHOP_NAME = 'Одежда и подарки';
const DEFAULT_TIMEZONE = 'Europe/Moscow';
const MAX_PRODUCT_IMAGES = 10;

$debug = getenv('APP_DEBUG') === '1';
ini_set('display_errors', $debug ? '1' : '0');
ini_set('log_errors', '1');
error_reporting(E_ALL);
date_default_timezone_set('Europe/Moscow');

if (!is_dir(STORAGE_DIR)) {
    @mkdir(STORAGE_DIR, 0775, true);
}
if (!is_dir(MEDIA_DIR)) {
    @mkdir(MEDIA_DIR, 0775, true);
}

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/stats.php';
require_once __DIR__ . '/images.php';
require_once __DIR__ . '/ui.php';
require_once __DIR__ . '/views_public.php';
require_once __DIR__ . '/views_admin.php';
