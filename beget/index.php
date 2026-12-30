<?php
declare(strict_types=1);

require __DIR__ . '/inc/bootstrap.php';

set_security_headers();
if (is_https()) {
    header('Strict-Transport-Security: max-age=15552000; includeSubDomains');
}

$method = request_method();
$path = request_path();
if ($path !== '/') $path = rtrim($path, '/');
$isApi = str_starts_with($path, '/api/');

try {
    db();

    if ($method === 'GET' && $path === '/robots.txt') {
        header('Content-Type: text/plain; charset=utf-8');
        header('Cache-Control: no-store');
        echo "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api\n";
        exit;
    }

    if ($method === 'GET' && $path === '/health') {
        json_response(['ok' => true]);
    }

    if ($method === 'GET' && $path === '/') {
        $settings = get_settings();
        $counts = get_category_counts();
        $requested = isset($_GET['category']) && is_string($_GET['category']) ? $_GET['category'] : '';

        if ($requested !== '' && !array_key_exists($requested, CATEGORIES)) {
            redirect_to('/', 302);
        }

        $category = $requested;
        if ($category === '') {
            foreach (array_keys(CATEGORIES) as $slug) {
                if ($counts[$slug] > 0) {
                    $category = $slug;
                    break;
                }
            }
        }
        if ($category === '') $category = 'women';

        $products = list_products_by_category($category);
        $totalProducts = get_total_product_count();

        record_page_view();
        html_response(public_catalog_page($settings['shopName'], $category, $products, $totalProducts));
    }

    if ($method === 'GET' && preg_match('#^/product/([1-9]\d*)$#', $path, $matches)) {
        $productId = (int) $matches[1];
        $product = get_product_with_images($productId);
        $settings = get_settings();

        if (!$product) {
            http_response_code(404);
            html_response(public_not_found_page($settings['shopName']), 404);
        }

        $productUrl = absolute_url('/product/' . $product['id']);
        $message = build_product_message($productUrl);
        $whatsappHref = $settings['whatsappNumber'] !== ''
            ? build_whatsapp_href($settings['whatsappNumber'], $message)
            : '#';
        $ogImageUrl = !empty($product['images'])
            ? absolute_url(image_url($product['images'][0]['base'], 1400))
            : null;

        record_page_view($product['id']);
        html_response(public_product_page(
            $settings['shopName'],
            $product,
            $product['images'],
            $whatsappHref,
            $productUrl,
            $ogImageUrl
        ));
    }

    if ($method === 'POST' && $path === '/api/events/whatsapp') {
        $body = request_json();
        $productId = (int) ($body['productId'] ?? 0);
        if ($productId > 0 && get_product_with_images($productId)) {
            record_whatsapp_click($productId);
        }
        http_response_code(204);
        exit;
    }

    if ($method === 'GET' && $path === '/admin') {
        $settings = get_settings();
        if (!admin_exists()) {
            html_response(admin_setup_page($settings['shopName'], null, [
                'whatsapp' => $settings['whatsappNumber'] !== '' ? format_phone($settings['whatsappNumber']) : '',
            ]));
        }
        $session = current_admin_session();
        if (!$session) {
            html_response(admin_login_page($settings['shopName']));
        }

        $added = isset($_GET['added']) && ctype_digit((string) $_GET['added']) ? (int) $_GET['added'] : 0;
        html_response(admin_products_page(
            $settings['shopName'],
            $session,
            list_admin_products(),
            isset($_GET['saved']) && $_GET['saved'] === '1',
            isset($_GET['notfound']) && $_GET['notfound'] === '1',
            $added
        ));
    }

    if ($method === 'GET' && $path === '/admin/login') {
        if (!admin_exists() || current_admin_session()) redirect_to('/admin');
        $settings = get_settings();
        html_response(admin_login_page($settings['shopName']));
    }

    if ($method === 'GET' && $path === '/admin/setup') {
        if (admin_exists()) redirect_to('/admin');
        $settings = get_settings();
        html_response(admin_setup_page($settings['shopName'], null, [
            'whatsapp' => $settings['whatsappNumber'] !== '' ? format_phone($settings['whatsappNumber']) : '',
        ]));
    }

    if ($method === 'POST' && $path === '/admin/setup') {
        if (admin_exists()) redirect_to('/admin');

        $settings = get_settings();
        $values = [
            'login' => (string) ($_POST['login'] ?? ''),
            'whatsapp' => (string) ($_POST['whatsapp'] ?? ''),
        ];

        try {
            $login = validate_login($_POST['login'] ?? '');
            $password = validate_password($_POST['password'] ?? '', $_POST['password2'] ?? '');
            $whatsapp = normalize_phone($_POST['whatsapp'] ?? '');
            $passwordHash = password_hash_value($password);

            $session = db_transaction(function () use ($login, $passwordHash, $whatsapp) {
                if (admin_exists()) {
                    throw new UserError('Вход уже настроен. Войдите в админку.', 409);
                }
                create_admin($login, $passwordHash);
                set_setting('whatsapp_number', $whatsapp);
                return create_admin_session(1);
            });

            set_admin_cookie($session['id']);
            redirect_to('/admin', 303);
        } catch (UserError $error) {
            html_response(admin_setup_page($settings['shopName'], $error->getMessage(), $values), $error->status);
        } catch (Throwable $error) {
            error_log($error->getMessage());
            html_response(admin_setup_page($settings['shopName'], 'Не получилось создать вход. Попробуйте ещё раз.', $values), 500);
        }
    }

    if ($method === 'POST' && $path === '/admin/login') {
        $settings = get_settings();
        $admin = get_admin();
        if (!$admin) redirect_to('/admin');

        $ip = client_ip();
        $submittedLogin = mb_strtolower(trim((string) ($_POST['login'] ?? '')), 'UTF-8');
        $loginInput = (string) ($_POST['login'] ?? '');

        if (login_is_blocked($ip)) {
            html_response(admin_login_page($settings['shopName'], 'Слишком много попыток. Попробуйте ещё раз через 15 минут.', $loginInput), 429);
        }

        $matches = $submittedLogin === mb_strtolower($admin['login'], 'UTF-8')
            && verify_password_value((string) ($_POST['password'] ?? ''), $admin['password_hash']);

        if (!$matches) {
            record_login_failure($ip);
            html_response(
                admin_login_page($settings['shopName'], 'Неверный логин или пароль. Проверьте и попробуйте ещё раз.', $loginInput),
                401
            );
        }

        reset_login_failures($ip);
        $session = create_admin_session((int) $admin['id']);
        set_admin_cookie($session['id']);
        redirect_to('/admin', 303);
    }

    if ($method === 'POST' && $path === '/admin/logout') {
        $session = current_admin_session();
        if (!$session) redirect_to('/admin');
        if (!csrf_is_valid($session)) {
            http_response_code(403);
            header('Content-Type: text/plain; charset=utf-8');
            echo 'Обновите страницу и попробуйте ещё раз.';
            exit;
        }
        logout_admin();
        redirect_to('/admin', 303);
    }

    if ($method === 'GET' && $path === '/admin/products/new') {
        $session = require_admin_page();
        $settings = get_settings();
        html_response(admin_product_form_page($settings['shopName'], $session));
    }

    if ($method === 'GET' && $path === '/admin/products/bulk') {
        $session = require_admin_page();
        $settings = get_settings();
        html_response(admin_bulk_product_form_page($settings['shopName'], $session));
    }

    if ($method === 'GET' && preg_match('#^/admin/products/([1-9]\d*)/edit$#', $path, $matches)) {
        $session = require_admin_page();
        $product = get_product_with_images((int) $matches[1]);
        if (!$product) redirect_to('/admin?notfound=1');
        $settings = get_settings();
        html_response(admin_product_form_page($settings['shopName'], $session, $product, $product['images']));
    }

    if ($method === 'GET' && $path === '/admin/stats') {
        $session = require_admin_page();
        $settings = get_settings();
        html_response(admin_stats_page($settings['shopName'], $session, get_stats()));
    }

    if ($method === 'GET' && $path === '/admin/settings') {
        $session = require_admin_page();
        $settings = get_settings();
        html_response(admin_settings_page(
            $settings['shopName'],
            $session,
            $settings,
            $session['login'],
            isset($_GET['saved']) && $_GET['saved'] === '1'
        ));
    }

    if ($method === 'POST' && $path === '/admin/settings') {
        $session = require_admin_page();
        $settings = get_settings();

        if (!csrf_is_valid($session)) {
            html_response(
                admin_settings_page($settings['shopName'], $session, $settings, $session['login'], false, 'Обновите страницу и попробуйте ещё раз.'),
                403
            );
        }

        try {
            $form = (string) ($_POST['form'] ?? '');

            if ($form === 'shop') {
                $shopName = validate_shop_name($_POST['shopName'] ?? '');
                $whatsapp = normalize_phone($_POST['whatsapp'] ?? '');
                set_setting('shop_name', $shopName);
                set_setting('whatsapp_number', $whatsapp);
                redirect_to('/admin/settings?saved=1', 303);
            }

            if ($form === 'login') {
                $login = validate_login($_POST['login'] ?? '');
                $newPassword = (string) ($_POST['newPassword'] ?? '');
                $passwordHash = null;
                if ($newPassword !== '') {
                    validate_password($newPassword, $_POST['newPassword2'] ?? '');
                    $passwordHash = password_hash_value($newPassword);
                }
                update_admin_credentials($login, $passwordHash);
                if ($passwordHash !== null) delete_other_sessions($session['sessionId']);
                redirect_to('/admin/settings?saved=1', 303);
            }

            throw new UserError('Не получилось понять, что нужно сохранить. Обновите страницу.');
        } catch (UserError $error) {
            html_response(
                admin_settings_page($settings['shopName'], $session, $settings, $session['login'], false, $error->getMessage()),
                $error->status
            );
        } catch (Throwable $error) {
            error_log($error->getMessage());
            html_response(
                admin_settings_page($settings['shopName'], $session, $settings, $session['login'], false, 'Не получилось сохранить настройки. Попробуйте ещё раз.'),
                500
            );
        }
    }

    if ($method === 'POST' && $path === '/api/admin/products') {
        $session = require_admin_api();
        require_api_csrf($session);

        $newBases = [];
        $keepNew = false;

        try {
            $name = validate_product_name($_POST['title'] ?? '');
            $category = validate_category($_POST['category'] ?? '');
            $sizes = parse_sizes_input($_POST['sizes'] ?? '[]');
            $files = normalize_uploaded_files('photos');

            if (count($files) === 0) throw new UserError('Добавьте хотя бы одно фото.');
            if (count($files) > MAX_PRODUCT_IMAGES) {
                throw new UserError('Можно добавить не больше ' . MAX_PRODUCT_IMAGES . ' фото.');
            }

            $order = parse_image_order($_POST['order'] ?? null, [], count($files));
            $newBases = process_uploaded_photos($files);

            $orderedBases = [];
            foreach ($order as $token) {
                $index = (int) substr($token, strlen('new:'));
                $orderedBases[] = $newBases[$index];
            }

            $product = create_product_record($name, $category, $sizes, $orderedBases);
            $keepNew = true;
            json_response(['ok' => true, 'product' => $product], 201);
        } catch (Throwable $error) {
            if (!$keepNew) {
                foreach ($newBases as $base) remove_image_files($base);
            }
            throw $error;
        }
    }

    if ($method === 'POST' && preg_match('#^/api/admin/products/([1-9]\d*)$#', $path, $matches)) {
        $session = require_admin_api();
        require_api_csrf($session);

        $productId = (int) $matches[1];
        $newBases = [];
        $keepNew = false;

        try {
            $existing = get_product_with_images($productId);
            if (!$existing) throw new UserError('Товар не найден. Возможно, он уже удалён.', 404);

            $name = validate_product_name($_POST['title'] ?? '');
            $category = validate_category($_POST['category'] ?? '');
            $sizes = parse_sizes_input($_POST['sizes'] ?? '[]');
            $files = normalize_uploaded_files('photos');
            $removedIds = parse_removed_image_ids($_POST['removeImageIds'] ?? null);
            $existingIds = array_map(static fn($image) => (int) $image['id'], $existing['images']);

            foreach ($removedIds as $removedId) {
                if (!in_array($removedId, $existingIds, true)) {
                    throw new UserError('Не получилось понять, какие фото убрать. Обновите страницу и попробуйте ещё раз.');
                }
            }

            $keptExisting = array_values(array_filter(
                $existing['images'],
                static fn($image) => !in_array((int) $image['id'], $removedIds, true)
            ));
            if (count($keptExisting) + count($files) === 0) throw new UserError('Добавьте хотя бы одно фото.');
            if (count($keptExisting) + count($files) > MAX_PRODUCT_IMAGES) {
                throw new UserError('Можно добавить не больше ' . MAX_PRODUCT_IMAGES . ' фото.');
            }

            $keptIds = array_map(static fn($image) => (int) $image['id'], $keptExisting);
            $order = parse_image_order($_POST['order'] ?? null, $keptIds, count($files));
            $newBases = process_uploaded_photos($files);

            $keptById = [];
            foreach ($keptExisting as $image) $keptById[(int) $image['id']] = $image;

            $finalImages = [];
            foreach ($order as $token) {
                if (str_starts_with($token, 'existing:')) {
                    $id = (int) substr($token, strlen('existing:'));
                    $finalImages[] = ['existingId' => $id, 'base' => $keptById[$id]['base']];
                } else {
                    $index = (int) substr($token, strlen('new:'));
                    $finalImages[] = ['base' => $newBases[$index]];
                }
            }

            $product = update_product_record($productId, $name, $category, $sizes, $finalImages, $removedIds);
            if (!$product) throw new UserError('Товар не найден. Возможно, он уже удалён.', 404);
            $keepNew = true;

            foreach ($existing['images'] as $image) {
                if (in_array((int) $image['id'], $removedIds, true)) {
                    remove_image_files($image['base']);
                }
            }

            json_response(['ok' => true, 'product' => $product]);
        } catch (Throwable $error) {
            if (!$keepNew) {
                foreach ($newBases as $base) remove_image_files($base);
            }
            throw $error;
        }
    }

    if ($method === 'PATCH' && preg_match('#^/api/admin/products/([1-9]\d*)/category$#', $path, $matches)) {
        $session = require_admin_api();
        require_api_csrf($session);

        $body = request_json();
        $category = validate_category($body['category'] ?? '');
        $productId = (int) $matches[1];

        if (!move_product_record($productId, $category)) {
            throw new UserError('Товар не найден. Возможно, он уже удалён.', 404);
        }

        json_response(['ok' => true, 'category' => $category, 'label' => CATEGORIES[$category]]);
    }

    if ($method === 'DELETE' && preg_match('#^/api/admin/products/([1-9]\d*)$#', $path, $matches)) {
        $session = require_admin_api();
        require_api_csrf($session);

        $deleted = delete_product_record((int) $matches[1]);
        if (!$deleted) throw new UserError('Товар не найден. Возможно, он уже удалён.', 404);

        foreach ($deleted['images'] as $image) remove_image_files($image['base']);
        json_response(['ok' => true]);
    }

    if ($method === 'GET' && $path === '/api/admin/stats') {
        require_admin_api();
        json_response(['ok' => true, 'stats' => get_stats()]);
    }

    if ($isApi) {
        json_response(['error' => 'Не найдено.'], 404);
    }

    html_response(public_not_found_page(get_settings()['shopName']), 404);
} catch (Throwable $error) {
    $status = $error instanceof UserError ? $error->status : 500;

    if (!($error instanceof UserError)) {
        error_log('Katalog error: ' . $error->getMessage() . ' in ' . $error->getFile() . ':' . $error->getLine());
    }

    if ($isApi) {
        $message = $error instanceof UserError
            ? $error->getMessage()
            : 'Не получилось выполнить действие. Попробуйте ещё раз.';
        if (!headers_sent()) json_response(['error' => $message], $status);
        exit;
    }

    if (!headers_sent()) {
        http_response_code($status);
        header('Content-Type: text/html; charset=utf-8');
        header('Cache-Control: no-store');
    }

    $message = $error instanceof UserError
        ? $error->getMessage()
        : 'Не получилось открыть страницу. Если сайт только что установлен, проверьте, что в PHP включено расширение pdo_sqlite и папка storage доступна для записи.';

    echo '<!doctype html><html lang="ru"><head><meta charset="utf-8">'
        . '<meta name="viewport" content="width=device-width, initial-scale=1">'
        . '<title>Ошибка</title>'
        . '<link rel="stylesheet" href="/assets/css/base.css"></head>'
        . '<body class="public-page"><main class="container">'
        . '<div class="empty-panel empty-panel--standalone"><h1>Ошибка</h1><p>' . e($message) . '</p><a class="btn btn-primary" href="/">На главную</a></div>'
        . '</main></body></html>';
    exit;
}
