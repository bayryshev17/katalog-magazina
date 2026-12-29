<?php
declare(strict_types=1);

const VISITOR_COOKIE = 'shop_visitor';

function visitor_id(): string
{
    $existing = (string) ($_COOKIE[VISITOR_COOKIE] ?? '');
    if (preg_match('/^[a-zA-Z0-9_-]{16,64}$/', $existing)) {
        return $existing;
    }

    $visitor = bin2hex(random_bytes(16));
    set_cookie_value(VISITOR_COOKIE, $visitor, time() + 365 * 24 * 60 * 60);
    $_COOKIE[VISITOR_COOKIE] = $visitor;
    return $visitor;
}

function record_page_view(?int $productId = null): void
{
    if (is_bot_user_agent($_SERVER['HTTP_USER_AGENT'] ?? null)) return;

    $visitor = visitor_id();
    $path = clean_text($_SERVER['REQUEST_URI'] ?? '/', 300);
    $referrer = clean_text($_SERVER['HTTP_REFERER'] ?? null, 500);
    $ua = clean_text($_SERVER['HTTP_USER_AGENT'] ?? null, 500);
    $now = now_iso();

    $insert = db()->prepare("
        INSERT INTO events (type, visitor_id, path, product_id, referrer, user_agent, occurred_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    ");
    $insert->execute(['page_view', $visitor, $path, $productId, $referrer, $ua, $now]);
    if ($productId !== null) {
        $insert->execute(['product_view', $visitor, $path, $productId, $referrer, $ua, $now]);
    }
}

function record_whatsapp_click(int $productId): void
{
    if (is_bot_user_agent($_SERVER['HTTP_USER_AGENT'] ?? null)) return;

    $visitor = visitor_id();
    $stmt = db()->prepare("
        INSERT INTO events (type, visitor_id, path, product_id, referrer, user_agent, occurred_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    ");
    $stmt->execute([
        'whatsapp_click',
        $visitor,
        '/product/' . $productId,
        $productId,
        clean_text($_SERVER['HTTP_REFERER'] ?? null, 500),
        clean_text($_SERVER['HTTP_USER_AGENT'] ?? null, 500),
        now_iso(),
    ]);
}

function period_metrics(?string $sinceIso): array
{
    $scope = $sinceIso !== null ? ' AND occurred_at >= ?' : '';
    $params = $sinceIso !== null ? [$sinceIso] : [];

    $scalar = function (string $sql) use ($scope, $params): int {
        $stmt = db()->prepare($sql . $scope);
        $stmt->execute($params);
        return (int) $stmt->fetchColumn();
    };

    return [
        'visitors' => $scalar("
            SELECT COUNT(DISTINCT visitor_id)
            FROM events
            WHERE type IN ('page_view', 'product_view', 'whatsapp_click')
        "),
        'pageViews' => $scalar("
            SELECT COUNT(*)
            FROM events
            WHERE type = 'page_view'
        "),
        'whatsappClicks' => $scalar("
            SELECT COUNT(*)
            FROM events
            WHERE type = 'whatsapp_click'
        "),
        'productViews' => $scalar("
            SELECT COUNT(*)
            FROM events
            WHERE type = 'product_view'
        "),
    ];
}

function get_stats(): array
{
    $tz = new DateTimeZone(DEFAULT_TIMEZONE);
    $now = new DateTimeImmutable('now', $tz);
    $today = start_of_day($now);
    $week = start_of_day_days_ago($now, 6);
    $month = start_of_day_days_ago($now, 29);

    $toUtc = static function (DateTimeImmutable $date): string {
        return $date->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d\TH:i:s\Z');
    };

    return [
        'generatedAt' => now_iso(),
        'today' => period_metrics($toUtc($today)),
        'week' => period_metrics($toUtc($week)),
        'month' => period_metrics($toUtc($month)),
        'allTime' => period_metrics(null),
    ];
}
