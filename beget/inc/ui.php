<?php
declare(strict_types=1);

function icon_svg(string $name, string $class = ''): string
{
    static $icons = [
        'hanger' => '<path d="M12 3.2a2.4 2.4 0 0 1 2.4 2.4c0 1.4-1.2 2-2.1 2.8-.3.2-.3.6-.3 1"/><path d="M12 9.4 3.1 15.2c-.8.5-.4 1.8.6 1.8h16.6c1 0 1.4-1.3.6-1.8L12 9.4Z"/>',
        'dress' => '<path d="M9 3.5 12 5l3-1.5 2.4 4L16 10l2 10.5H6L8 10 6.6 7.5 9 3.5Z"/><path d="M9 3.5c.6 1.6 5.4 1.6 6 0"/>',
        'shirt' => '<path d="M8 4 12 6l4-2 4 3-2 3-2-1v10H8V9l-2 1-2-3 4-3Z"/>',
        'kids' => '<path d="M8 5.5 12 7l4-1.5 3.5 2.5-1.5 2.5-2-.5V20H8V10l-2 .5L4.5 8 8 5.5Z"/><path d="m12 11.8.8 1.6 1.7.3-1.2 1.2.3 1.7-1.6-.8-1.6.8.3-1.7-1.2-1.2 1.7-.3.8-1.6Z" fill="currentColor" stroke="none"/>',
        'gift' => '<rect x="3.5" y="9" width="17" height="11" rx="2"/><path d="M12 9v11M3.5 13h17"/><path d="M12 9C10.8 6.8 9.8 5 7.8 5 6.1 5 5.5 6.3 6 7.5 6.7 9 8.8 9 12 9Zm0 0c1.2-2.2 2.2-4 4.2-4 1.7 0 2.3 1.3 1.8 2.5C17.3 9 15.2 9 12 9Z"/>',
        'arrow-left' => '<path d="M19 12H5m6-6-6 6 6 6"/>',
        'arrow-right' => '<path d="M5 12h14m-6-6 6 6-6 6"/>',
        'plus' => '<path d="M12 5v14M5 12h14"/>',
        'edit' => '<path d="M4 20h4L18 10l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
        'trash' => '<path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13M10 11v6m4-6v6"/>',
        'move' => '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/><path d="M10 13h5m-2-2 2 2-2 2"/>',
        'chart' => '<path d="M4 20V10m5 10V4m5 16v-7m5 7V7"/>',
        'settings' => '<path d="M4 7h10m4 0h2M4 17h2m4 0h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
        'logout' => '<path d="M10 4H5v16h5m5-12 4 4-4 4m4-4H9"/>',
        'camera' => '<rect x="3" y="6" width="18" height="14" rx="3"/><circle cx="12" cy="13" r="3.2"/><path d="m8 6 2-2h4l2 2"/>',
        'check' => '<path d="m5 12 4 4L19 6"/>',
        'close' => '<path d="m6 6 12 12M18 6 6 18"/>',
        'user' => '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
        'lock' => '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
        'eye' => '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
        'pages' => '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5m-5 4h5"/>',
        'users' => '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 2.7-5 6-5s6 2 6 5"/><path d="M16 5.5a3 3 0 0 1 0 5.8M17 15c2.3.4 4 2 4 5"/>',
        'chat' => '<path d="M20 11.5a7.8 7.8 0 0 1-11.6 6.8L4 20l1.7-4.3A8 8 0 1 1 20 11.5Z"/>',
        'box' => '<path d="m4 7 8-4 8 4v10l-8 4-8-4V7Z"/><path d="m4 7 8 4 8-4M12 11v10"/>',
        'star' => '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
        'info' => '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-9.5v.2"/>',
        'whatsapp' => '<path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.71.306 1.263.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/>',
    ];

    $content = $icons[$name] ?? '';
    $filled = $name === 'whatsapp';
    $attributes = $filled
        ? 'fill="currentColor"'
        : 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';

    return '<svg class="icon ' . ($filled ? 'icon--fill ' : '') . e($class) . '" viewBox="0 0 24 24" '
        . $attributes . ' aria-hidden="true" focusable="false">' . $content . '</svg>';
}

function category_icon(string $slug, string $class = ''): string
{
    $map = ['women' => 'dress', 'men' => 'shirt', 'kids' => 'kids', 'gifts' => 'gift'];
    return icon_svg($map[$slug] ?? 'hanger', $class);
}

function brand_mark(): string
{
    return '<span class="brand-mark" aria-hidden="true">' . icon_svg('hanger') . '</span>';
}

function render_document(
    string $title,
    string $body,
    array $styles = [],
    array $scripts = [],
    bool $noindex = false,
    ?string $description = null,
    ?string $canonical = null,
    ?array $og = null,
    ?string $csrfToken = null,
    string $themeColor = '#fbf6ef',
    string $bodyClass = ''
): string {
    $assetVersion = '20261230-2';
    $withVersion = static function (string $href) use ($assetVersion): string {
        return str_contains($href, '?') ? $href : $href . '?v=' . $assetVersion;
    };

    $styleLinks = '';
    foreach (array_merge(['/assets/css/base.css'], $styles) as $href) {
        $styleLinks .= '<link rel="stylesheet" href="' . e($withVersion($href)) . '">' . "\n  ";
    }
    $scriptTags = '';
    foreach ($scripts as $href) {
        $scriptTags .= '<script src="' . e($withVersion($href)) . '" defer></script>' . "\n  ";
    }

    $meta = '';
    if ($description) $meta .= '<meta name="description" content="' . e($description) . '">' . "\n  ";
    if ($csrfToken) $meta .= '<meta name="csrf-token" content="' . e($csrfToken) . '">' . "\n  ";
    if ($noindex) $meta .= '<meta name="robots" content="noindex, nofollow">' . "\n  ";
    if ($canonical) $meta .= '<link rel="canonical" href="' . e($canonical) . '">' . "\n  ";
    if ($og) {
        if (!empty($og['title'])) $meta .= '<meta property="og:title" content="' . e($og['title']) . '">' . "\n  ";
        if (!empty($og['description'])) $meta .= '<meta property="og:description" content="' . e($og['description']) . '">' . "\n  ";
        if (!empty($og['url'])) $meta .= '<meta property="og:url" content="' . e($og['url']) . '">' . "\n  ";
        if (!empty($og['image'])) $meta .= '<meta property="og:image" content="' . e($og['image']) . '">' . "\n  ";
        $meta .= '<meta property="og:type" content="' . e($og['type'] ?? 'website') . '">' . "\n  ";
        $meta .= '<meta property="og:locale" content="ru_RU">' . "\n  ";
    }

    return '<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>' . e($title) . '</title>
  ' . $meta . '
  <meta name="theme-color" content="' . e($themeColor) . '">
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  ' . $styleLinks . '
  ' . $scriptTags . '
</head>
<body class="' . e($bodyClass) . '">
  <a class="skip-link" href="#main">Перейти к содержанию</a>
  ' . $body . '
</body>
</html>';
}

function public_header(string $shopName): string
{
    return '<header class="site-header">
    <div class="container site-header__inner">
      <a class="brand" href="/" aria-label="' . e($shopName) . ' — на главную">
        ' . brand_mark() . '
        <span class="brand__text">
          <span class="brand__name">' . e($shopName) . '</span>
          <span class="brand__tagline">Каталог</span>
        </span>
      </a>
    </div>
  </header>';
}

function public_footer(string $shopName): string
{
    return '<footer class="site-footer">
    <div class="container site-footer__inner">
      <span class="site-footer__brand">' . e($shopName) . '</span>
      <span class="site-footer__note">Стоимость и наличие подскажем в WhatsApp.</span>
    </div>
  </footer>';
}

function admin_header(string $shopName, string $active, array $session): string
{
    $tab = static function (string $key, string $label, string $href, string $iconName) use ($active): string {
        $current = $key === $active ? ' aria-current="page"' : '';
        return '<a class="admin-nav__link" href="' . e($href) . '"' . $current . '>'
            . icon_svg($iconName, 'admin-nav__icon')
            . '<span>' . e($label) . '</span></a>';
    };

    return '<header class="admin-header">
    <div class="container admin-header__top">
      <a class="admin-brand" href="/admin" aria-label="' . e($shopName) . ' — к списку товаров">
        ' . brand_mark() . '
        <span class="admin-brand__text">
          <span class="admin-brand__name">' . e($shopName) . '</span>
          <span class="admin-brand__tagline">Управление каталогом</span>
        </span>
      </a>
      <form class="logout-form" method="post" action="/admin/logout">
        <input type="hidden" name="_csrf" value="' . e($session['csrfToken']) . '">
        <button class="logout-button" type="submit">' . icon_svg('logout', 'logout-button__icon') . '<span>Выйти</span></button>
      </form>
    </div>
    <nav class="admin-nav" aria-label="Разделы админки">
      <div class="container admin-nav__inner">
        ' . $tab('products', 'Товары', '/admin', 'box') . '
        ' . $tab('stats', 'Статистика', '/admin/stats', 'chart') . '
        ' . $tab('settings', 'Настройки', '/admin/settings', 'settings') . '
      </div>
    </nav>
  </header>';
}

function render_admin_page(string $shopName, string $active, array $session, string $title, string $content, string $bodyClass = ''): string
{
    $body = admin_header($shopName, $active, $session) . '
  <main class="admin-main" id="main">
    ' . $content . '
  </main>';

    return render_document(
        $title . ' — ' . $shopName,
        $body,
        ['/assets/css/admin.css'],
        ['/assets/js/admin.js'],
        true,
        null,
        null,
        null,
        $session['csrfToken'],
        '#fbf6ef',
        trim('admin-page ' . $bodyClass)
    );
}

function auth_shell(string $title, string $body): string
{
    return render_document(
        $title,
        $body,
        ['/assets/css/admin.css'],
        ['/assets/js/admin.js'],
        true,
        null,
        null,
        null,
        null,
        '#7b2634',
        'auth-page'
    );
}

function auth_brand(string $shopName): string
{
    return '<a class="auth-brand" href="/" aria-label="На сайт">
    ' . brand_mark() . '
    <span class="auth-brand__name">' . e($shopName) . '</span>
  </a>';
}

function alert_box(?string $message, string $type = 'error'): string
{
    if ($message === null || $message === '') return '';
    return '<div class="alert alert--' . e($type) . '" role="' . ($type === 'error' ? 'alert' : 'status') . '">'
        . e($message) . '</div>';
}

function success_notice(string $message): string
{
    return '<div class="notice notice--success" role="status">' . icon_svg('check', 'notice__icon')
        . '<span>' . e($message) . '</span></div>';
}

function category_pill(string $category): string
{
    return '<span class="category-pill" data-category-label>' . e(CATEGORIES[$category] ?? '') . '</span>';
}
