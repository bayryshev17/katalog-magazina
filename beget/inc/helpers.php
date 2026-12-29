<?php
declare(strict_types=1);

class UserError extends Exception
{
    public int $status;

    public function __construct(string $message, int $status = 400)
    {
        parent::__construct($message);
        $this->status = $status;
    }
}

function e($value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function random_hex(int $bytes = 32): string
{
    return bin2hex(random_bytes($bytes));
}

function safe_equal(string $left, string $right): bool
{
    return $left !== '' && $right !== '' && hash_equals($left, $right);
}

function now_iso(): string
{
    return gmdate('Y-m-d\TH:i:s\Z');
}

function is_https(): bool
{
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
        return true;
    }

    return isset($_SERVER['HTTP_X_FORWARDED_PROTO'])
        && strtolower((string) $_SERVER['HTTP_X_FORWARDED_PROTO']) === 'https';
}

function request_host(): string
{
    return (string) ($_SERVER['HTTP_HOST'] ?? 'localhost');
}

function request_path(): string
{
    $path = parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
    return is_string($path) && $path !== '' ? $path : '/';
}

function request_method(): string
{
    return strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
}

function base_url(): string
{
    $configured = getenv('PUBLIC_URL');
    if (is_string($configured) && trim($configured) !== '') {
        return rtrim(trim($configured), '/');
    }

    $scheme = is_https() ? 'https' : 'http';
    return $scheme . '://' . request_host();
}

function absolute_url(string $path): string
{
    return rtrim(base_url(), '/') . '/' . ltrim($path, '/');
}

function client_ip(): string
{
    return (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
}

function set_cookie_value(string $name, string $value, int $expires, bool $httpOnly = true): void
{
    if (PHP_VERSION_ID >= 70300) {
        setcookie($name, $value, [
            'expires' => $expires,
            'path' => '/',
            'secure' => is_https(),
            'httponly' => $httpOnly,
            'samesite' => 'Lax',
        ]);
    } else {
        setcookie($name, $value, $expires, '/', '', is_https(), $httpOnly);
    }
}

function clear_cookie_value(string $name): void
{
    if (PHP_VERSION_ID >= 70300) {
        setcookie($name, '', [
            'expires' => time() - 3600,
            'path' => '/',
            'secure' => is_https(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    } else {
        setcookie($name, '', time() - 3600, '/', '', is_https(), true);
    }
}

function json_response($data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function html_response(string $html, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    echo $html;
    exit;
}

function redirect_to(string $location, int $status = 302): void
{
    http_response_code($status);
    header('Location: ' . $location);
    exit;
}

function request_json(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') return [];

    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function clean_text($value, int $maxLength): ?string
{
    if ($value === null) return null;
    return mb_substr((string) $value, 0, $maxLength, 'UTF-8');
}

function is_bot_user_agent(?string $ua): bool
{
    return (bool) preg_match(
        '/bot|crawler|spider|slurp|bingpreview|facebookexternalhit|whatsapp|telegrambot|vkshare|preview|headlesschrome|phantomjs|curl|wget|python-requests|node-fetch/i',
        (string) $ua
    );
}

function plural_ru(int $count, string $one, string $few, string $many): string
{
    $n = abs($count) % 100;
    $n1 = $n % 10;

    if ($n > 10 && $n < 20) return $many;
    if ($n1 > 1 && $n1 < 5) return $few;
    if ($n1 === 1) return $one;
    return $many;
}

function format_number(int $number): string
{
    return number_format($number, 0, ',', "\u{00A0}");
}

function validate_login($value): string
{
    $login = mb_strtolower(trim((string) $value), 'UTF-8');
    if ($login === '') throw new UserError('Введите логин.');
    if (!preg_match('/^[\p{L}\p{N}._-]{3,40}$/u', $login)) {
        throw new UserError('Логин — от 3 до 40 букв или цифр, без пробелов.');
    }
    return $login;
}

function validate_password($value, $repeat, bool $required = true): ?string
{
    $password = (string) $value;
    if ($password === '') {
        if ($required) throw new UserError('Введите пароль.');
        return null;
    }
    if (mb_strlen($password, 'UTF-8') < 8) {
        throw new UserError('Пароль должен быть не короче 8 символов.');
    }
    if (strlen($password) > 200) {
        throw new UserError('Пароль слишком длинный. Сократите его.');
    }
    if ((string) $repeat !== $password) {
        throw new UserError('Пароли не совпадают. Проверьте, пожалуйста.');
    }
    return $password;
}

function validate_product_name($value): string
{
    $name = preg_replace('/\s+/u', ' ', trim((string) $value));
    if ($name === null || $name === '') throw new UserError('Введите название товара.');
    if (mb_strlen($name, 'UTF-8') > 120) {
        throw new UserError('Название получилось слишком длинным. Сократите его до 120 символов.');
    }
    return $name;
}

function validate_shop_name($value): string
{
    $name = preg_replace('/\s+/u', ' ', trim((string) $value));
    if ($name === null || $name === '') throw new UserError('Введите название магазина.');
    if (mb_strlen($name, 'UTF-8') > 60) {
        throw new UserError('Название магазина — не длиннее 60 символов.');
    }
    return $name;
}

function validate_category($value): string
{
    $value = (string) $value;
    if (!array_key_exists($value, CATEGORIES)) {
        throw new UserError('Выберите категорию товара.');
    }
    return $value;
}

function parse_sizes_input($input): array
{
    $raw = [];

    if (is_array($input)) {
        $raw = $input;
    } elseif (is_string($input)) {
        $text = trim($input);
        if ($text === '') return [];
        $parsed = json_decode($text, true);
        if (json_last_error() === JSON_ERROR_NONE && is_array($parsed)) {
            $raw = $parsed;
        } else {
            $raw = preg_split('/[,;\n]+/u', $text) ?: [];
        }
    } elseif ($input !== null) {
        throw new UserError('Не получилось прочитать размеры. Попробуйте ещё раз.');
    }

    $sizes = [];
    $seen = [];

    foreach ($raw as $item) {
        if ($item === null) continue;
        if (!is_string($item) && !is_int($item) && !is_float($item)) {
            throw new UserError('Не получилось прочитать размеры. Попробуйте ещё раз.');
        }
        $size = preg_replace('/\s+/u', ' ', trim((string) $item));
        if ($size === null || $size === '') continue;
        if (mb_strlen($size, 'UTF-8') > 24) {
            throw new UserError('Слишком длинный размер. Сократите его до 24 символов.');
        }
        $key = mb_strtolower($size, 'UTF-8');
        if (!isset($seen[$key])) {
            $seen[$key] = true;
            $sizes[] = $size;
        }
    }

    if (count($sizes) > 20) {
        throw new UserError('Укажите не больше 20 размеров.');
    }

    return $sizes;
}

function normalize_phone($value): string
{
    $digits = preg_replace('/\D+/', '', (string) $value);
    if ($digits === null || $digits === '') throw new UserError('Укажите номер WhatsApp.');

    if (strlen($digits) === 11 && $digits[0] === '8') {
        $digits = '7' . substr($digits, 1);
    } elseif (strlen($digits) === 10 && $digits[0] === '9') {
        $digits = '7' . $digits;
    }

    if (strlen($digits) < 10 || strlen($digits) > 15) {
        throw new UserError('Проверьте номер WhatsApp. Например: +7 999 123-45-67.');
    }

    return $digits;
}

function format_phone(string $digits): string
{
    if ($digits === '') return '';
    if (preg_match('/^7\d{10}$/', $digits)) {
        return '+7 ' . substr($digits, 1, 3) . ' ' . substr($digits, 4, 3) . '-' . substr($digits, 7, 2) . '-' . substr($digits, 9, 2);
    }
    return '+' . $digits;
}

function format_sizes_list(array $sizes): string
{
    return implode(' · ', $sizes);
}

function build_product_message(string $url): string
{
    return 'Здравствуйте, интересует этот товар: ' . $url;
}

function build_whatsapp_href(string $phone, string $text): string
{
    return 'https://wa.me/' . $phone . '?text=' . rawurlencode($text);
}

function parse_json_field($value, string $label)
{
    if ($value === null || $value === '') return null;
    $decoded = json_decode((string) $value, true);
    if (json_last_error() !== JSON_ERROR_NONE) {
        throw new UserError('Не получилось прочитать поле «' . $label . '». Обновите страницу и попробуйте ещё раз.');
    }
    return $decoded;
}

function parse_removed_image_ids($value): array
{
    $parsed = parse_json_field($value, 'фото');
    if ($parsed === null) return [];
    if (!is_array($parsed)) {
        throw new UserError('Не получилось прочитать список фото. Обновите страницу и попробуйте ещё раз.');
    }

    $ids = [];
    foreach ($parsed as $item) {
        $id = (int) $item;
        if ($id <= 0) {
            throw new UserError('Не получилось прочитать список фото. Обновите страницу и попробуйте ещё раз.');
        }
        if (!in_array($id, $ids, true)) $ids[] = $id;
    }
    return $ids;
}

function parse_image_order($value, array $existingIds, int $newCount): array
{
    $total = count($existingIds) + $newCount;
    $fallback = [];
    foreach ($existingIds as $id) $fallback[] = 'existing:' . $id;
    for ($i = 0; $i < $newCount; $i++) $fallback[] = 'new:' . $i;

    $parsed = parse_json_field($value, 'порядок фото');
    if ($parsed === null) return $fallback;

    if (!is_array($parsed) || count($parsed) !== $total) {
        throw new UserError('Не получилось сохранить порядок фото. Попробуйте ещё раз.');
    }

    $existingSet = [];
    foreach ($existingIds as $id) $existingSet[(string) $id] = true;
    $seenExisting = [];
    $seenNew = [];
    $result = [];

    foreach ($parsed as $token) {
        if (!is_string($token)) {
            throw new UserError('Не получилось сохранить порядок фото. Попробуйте ещё раз.');
        }

        if (str_starts_with($token, 'existing:')) {
            $id = substr($token, strlen('existing:'));
            if (!isset($existingSet[$id]) || isset($seenExisting[$id])) {
                throw new UserError('Не получилось сохранить порядок фото. Попробуйте ещё раз.');
            }
            $seenExisting[$id] = true;
            $result[] = 'existing:' . $id;
            continue;
        }

        if (str_starts_with($token, 'new:')) {
            $index = (int) substr($token, strlen('new:'));
            if ($index < 0 || $index >= $newCount || isset($seenNew[$index])) {
                throw new UserError('Не получилось сохранить порядок фото. Попробуйте ещё раз.');
            }
            $seenNew[$index] = true;
            $result[] = 'new:' . $index;
            continue;
        }

        throw new UserError('Не получилось сохранить порядок фото. Попробуйте ещё раз.');
    }

    return $result;
}

function set_security_headers(bool $isAdmin = false): void
{
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header(
        "Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; "
        . "style-src 'self'; script-src 'self'; font-src 'self'; connect-src 'self'; "
        . "form-action 'self'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'"
    );

    if ($isAdmin) {
        header('X-Robots-Tag: noindex, nofollow');
    }
}

function upload_error_message(int $code): string
{
    return match ($code) {
        UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => 'Фото слишком большое. Выберите фото поменьше.',
        UPLOAD_ERR_NO_FILE => 'Фото не выбрано.',
        UPLOAD_ERR_PARTIAL => 'Фото загрузилось не полностью. Попробуйте ещё раз.',
        default => 'Не получилось загрузить фото. Попробуйте ещё раз.',
    };
}

function local_date_parts(DateTimeImmutable $date): array
{
    return [
        'year' => (int) $date->format('Y'),
        'month' => (int) $date->format('n'),
        'day' => (int) $date->format('j'),
    ];
}

function start_of_day(DateTimeImmutable $now): DateTimeImmutable
{
    return $now->setTime(0, 0, 0);
}

function start_of_day_days_ago(DateTimeImmutable $now, int $daysAgo): DateTimeImmutable
{
    return $now->setTime(0, 0, 0)->modify('-' . $daysAgo . ' days');
}
