<?php
declare(strict_types=1);

const ADMIN_COOKIE = 'shop_admin';
const SESSION_DAYS = 30;

function password_hash_value(string $password): string
{
    return password_hash($password, PASSWORD_DEFAULT);
}

function verify_password_value(string $password, string $hash): bool
{
    return password_verify($password, $hash);
}

function get_admin(): ?array
{
    $row = db()->query('SELECT id, login, password_hash, created_at, updated_at FROM admin WHERE id = 1')->fetch();
    return $row ?: null;
}

function admin_exists(): bool
{
    return get_admin() !== null;
}

function create_admin(string $login, string $passwordHash): void
{
    $timestamp = now_iso();
    $stmt = db()->prepare('INSERT INTO admin (id, login, password_hash, created_at, updated_at) VALUES (1, ?, ?, ?, ?)');
    $stmt->execute([$login, $passwordHash, $timestamp, $timestamp]);
}

function update_admin_credentials(?string $login, ?string $passwordHash): void
{
    $admin = get_admin();
    if (!$admin) throw new RuntimeException('Администратор ещё не создан.');

    $stmt = db()->prepare('UPDATE admin SET login = ?, password_hash = ?, updated_at = ? WHERE id = 1');
    $stmt->execute([
        $login ?? $admin['login'],
        $passwordHash ?? $admin['password_hash'],
        now_iso(),
    ]);
}

function create_admin_session(int $adminId): array
{
    $db = db();
    $id = random_hex(32);
    $csrf = random_hex(24);
    $now = now_iso();
    $expires = gmdate('Y-m-d\TH:i:s\Z', time() + SESSION_DAYS * 24 * 60 * 60);

    $db->prepare('DELETE FROM sessions WHERE expires_at <= ?')->execute([$now]);
    $stmt = $db->prepare('INSERT INTO sessions (id, admin_id, csrf_token, created_at, expires_at) VALUES (?, ?, ?, ?, ?)');
    $stmt->execute([$id, $adminId, $csrf, $now, $expires]);

    return ['id' => $id, 'csrfToken' => $csrf, 'expiresAt' => $expires];
}

function current_admin_session(): ?array
{
    static $loaded = false;
    static $session = null;
    if ($loaded) return $session;
    $loaded = true;

    $sessionId = (string) ($_COOKIE[ADMIN_COOKIE] ?? '');
    if ($sessionId === '') return null;

    $stmt = db()->prepare("
        SELECT s.id, s.admin_id, s.csrf_token, s.expires_at, a.login
        FROM sessions s
        JOIN admin a ON a.id = s.admin_id
        WHERE s.id = ?
    ");
    $stmt->execute([$sessionId]);
    $row = $stmt->fetch();
    if (!$row) return null;

    if ($row['expires_at'] <= now_iso()) {
        db()->prepare('DELETE FROM sessions WHERE id = ?')->execute([$row['id']]);
        return null;
    }

    $session = [
        'sessionId' => (string) $row['id'],
        'adminId' => (int) $row['admin_id'],
        'csrfToken' => (string) $row['csrf_token'],
        'login' => (string) $row['login'],
        'expiresAt' => (string) $row['expires_at'],
    ];
    return $session;
}

function set_admin_cookie(string $sessionId): void
{
    set_cookie_value(ADMIN_COOKIE, $sessionId, time() + SESSION_DAYS * 24 * 60 * 60);
}

function clear_admin_cookie(): void
{
    clear_cookie_value(ADMIN_COOKIE);
}

function delete_admin_session(?string $sessionId): void
{
    if ($sessionId === null || $sessionId === '') return;
    db()->prepare('DELETE FROM sessions WHERE id = ?')->execute([$sessionId]);
}

function delete_other_sessions(string $currentSessionId): void
{
    db()->prepare('DELETE FROM sessions WHERE id <> ?')->execute([$currentSessionId]);
}

function request_csrf_token(): string
{
    return (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ($_POST['_csrf'] ?? ''));
}

function csrf_is_valid(?array $session): bool
{
    return $session !== null && safe_equal(request_csrf_token(), (string) $session['csrfToken']);
}

function require_admin_page(): array
{
    $session = current_admin_session();
    if (!$session) {
        redirect_to('/admin', 302);
    }
    return $session;
}

function require_admin_api(): array
{
    $session = current_admin_session();
    if (!$session) {
        json_response(['error' => 'Вход закончился. Войдите в админку заново.'], 401);
    }
    return $session;
}

function require_api_csrf(array $session): void
{
    if (!csrf_is_valid($session)) {
        json_response(['error' => 'Обновите страницу и попробуйте ещё раз.'], 403);
    }
}

function login_is_blocked(string $ip): bool
{
    $since = gmdate('Y-m-d\TH:i:s\Z', time() - 15 * 60);
    $stmt = db()->prepare('SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND attempted_at > ?');
    $stmt->execute([$ip, $since]);
    return (int) $stmt->fetchColumn() >= 8;
}

function record_login_failure(string $ip): void
{
    db()->prepare('INSERT INTO login_attempts (ip, attempted_at) VALUES (?, ?)')->execute([$ip, now_iso()]);
    db()->prepare('DELETE FROM login_attempts WHERE attempted_at <= ?')
        ->execute([gmdate('Y-m-d\TH:i:s\Z', time() - 24 * 60 * 60)]);
}

function reset_login_failures(string $ip): void
{
    db()->prepare('DELETE FROM login_attempts WHERE ip = ?')->execute([$ip]);
}

function logout_admin(): void
{
    $session = current_admin_session();
    delete_admin_session($session['sessionId'] ?? null);
    clear_admin_cookie();
}
