<?php
declare(strict_types=1);

function public_product_card(array $product): string
{
    $hasSizes = count($product['sizes']) > 0;
    $cover = $product['coverBase'] ? image_url($product['coverBase'], 800) : null;

    $media = $cover
        ? '<img src="' . e($cover) . '" alt="' . e($product['name']) . '" loading="lazy" decoding="async">'
        : '<span class="product-card__no-photo">Фото скоро появится</span>';
    $badge = $hasSizes ? '' : '<span class="badge-out">Нет в наличии</span>';
    $sizes = $hasSizes
        ? '<p class="product-card__sizes">
        <span class="product-card__sizes-label">Размеры</span>
        <span class="product-card__sizes-value">' . e(format_sizes_list($product['sizes'])) . '</span>
      </p>'
        : '';

    return '<a class="product-card" href="/product/' . $product['id'] . '">
    <div class="product-card__media">
      ' . $media . '
      ' . $badge . '
    </div>
    <div class="product-card__body">
      <h3 class="product-card__title">' . e($product['name']) . '</h3>
      ' . $sizes . '
    </div>
  </a>';
}

function public_catalog_page(string $shopName, string $activeCategory, array $products, int $totalProducts): string
{
    $activeLabel = CATEGORIES[$activeCategory] ?? CATEGORIES['women'];
    $count = count($products);

    $tabs = '';
    foreach (CATEGORIES as $slug => $label) {
        $current = $slug === $activeCategory ? ' aria-current="page"' : '';
        $tabs .= '<a class="category-tab" href="/?category=' . e($slug) . '"' . $current . '>'
            . category_icon($slug, 'category-tab__icon')
            . '<span class="category-tab__label">' . e($label) . '</span></a>';
    }

    if ($count > 0) {
        $content = '<div class="product-grid">' . implode('', array_map('public_product_card', $products)) . '</div>';
    } else {
        $nothingAnywhere = $totalProducts === 0;
        $heading = $nothingAnywhere ? 'Товары скоро появятся' : 'В этой категории пока нет товаров';
        $text = $nothingAnywhere
            ? 'Загляните чуть позже — магазин уже готовит первую подборку.'
            : 'Выберите другую категорию выше — там тоже есть что посмотреть.';
        $content = '<div class="empty-panel">
      <span class="empty-panel__icon" aria-hidden="true">' . icon_svg('hanger') . '</span>
      <h2>' . $heading . '</h2>
      <p>' . $text . '</p>
    </div>';
    }

    $countLabel = $count > 0
        ? '<span class="section-heading__count">' . $count . ' ' . plural_ru($count, 'товар', 'товара', 'товаров') . '</span>'
        : '';

    $body = public_header($shopName) . '
  <main class="public-main" id="main">
    <div class="container">
      <h1 class="visually-hidden">Каталог одежды и подарков</h1>
      <nav class="category-tabs" aria-label="Категории товаров">
        <div class="category-tabs__grid">
          ' . $tabs . '
        </div>
      </nav>

      <section class="catalog" aria-labelledby="category-title">
        <div class="section-heading">
          <h2 id="category-title">' . e($activeLabel) . '</h2>
          ' . $countLabel . '
        </div>
        ' . $content . '
      </section>
    </div>
  </main>
  ' . public_footer($shopName);

    return render_document(
        $activeLabel . ' — ' . $shopName,
        $body,
        ['/assets/css/site.css'],
        [],
        false,
        'Каталог: ' . mb_strtolower($activeLabel, 'UTF-8') . '. Размеры и наличие уточняйте в WhatsApp.',
        null,
        null,
        null,
        '#fbf6ef',
        'public-page'
    );
}

function product_gallery(array $product, array $images): string
{
    $multiple = count($images) > 1;
    $slides = '';
    foreach ($images as $index => $image) {
        $alt = count($images) > 1 ? $product['name'] . ' — фото ' . ($index + 1) : $product['name'];
        $loading = $index === 0 ? 'fetchpriority="high"' : 'loading="lazy"';
        $slides .= '<figure class="gallery__slide"><img src="' . e(image_url($image['base'], 1400))
            . '" alt="' . e($alt) . '" ' . $loading . ' decoding="async" draggable="false"></figure>';
    }

    $arrows = '';
    $dots = '';
    if ($multiple) {
        $arrows = '<button class="gallery__arrow gallery__arrow--prev" type="button" data-gallery-prev aria-label="Предыдущее фото">'
            . icon_svg('arrow-left') . '</button>'
            . '<button class="gallery__arrow gallery__arrow--next" type="button" data-gallery-next aria-label="Следующее фото">'
            . icon_svg('arrow-right') . '</button>'
            . '<span class="gallery__counter" data-gallery-counter aria-live="polite">1 / ' . count($images) . '</span>';

        for ($i = 0; $i < count($images); $i++) {
            $dots .= '<button class="gallery__dot" type="button" data-gallery-dot="' . $i . '" aria-label="Фото ' . ($i + 1) . '"'
                . ($i === 0 ? ' aria-current="true"' : '') . '></button>';
        }
        $dots = '<div class="gallery__dots" data-gallery-dots>' . $dots . '</div>';
    }

    return '<section class="gallery" data-gallery data-gallery-count="' . count($images) . '" aria-label="Фото товара">
      <div class="gallery__viewport">
        <div class="gallery__track" data-gallery-track tabindex="0">' . $slides . '</div>
        ' . $arrows . '
      </div>
      ' . $dots . '
    </section>';
}

function public_product_page(
    string $shopName,
    array $product,
    array $images,
    string $whatsappHref,
    string $productUrl,
    ?string $ogImageUrl
): string {
    $categorySlug = $product['category'];
    $categoryLabel = CATEGORIES[$categorySlug] ?? CATEGORIES['women'];
    $hasSizes = count($product['sizes']) > 0;

    $description = $hasSizes
        ? $product['name'] . '. Размеры: ' . format_sizes_list($product['sizes']) . '. Стоимость и наличие уточняйте в WhatsApp.'
        : $product['name'] . '. Сейчас нет в наличии — уточните детали в WhatsApp.';

    $sizes = $hasSizes
        ? '<div class="product-sizes">
            <span class="product-sizes__label">Размеры</span>
            <div class="size-chips">'
            . implode('', array_map(static fn($size) => '<span class="size-chip">' . e($size) . '</span>', $product['sizes']))
            . '</div>
          </div>'
        : '<span class="badge-out badge-out--large">Нет в наличии</span>';

    $body = public_header($shopName) . '
  <main class="public-main product-page" id="main">
    <div class="container">
      <a class="back-link" href="/?category=' . e($categorySlug) . '">
        ' . icon_svg('arrow-left') . '
        <span>Назад в каталог</span>
      </a>

      <div class="product-layout">
        ' . product_gallery($product, $images) . '

        <section class="product-info" aria-labelledby="product-title">
          <a class="product-category" href="/?category=' . e($categorySlug) . '">' . e($categoryLabel) . '</a>
          <h1 class="product-title" id="product-title">' . e($product['name']) . '</h1>

          ' . $sizes . '

          <p class="product-action-note">Стоимость и наличие уточним в WhatsApp.</p>

          <div class="product-action">
            <a class="btn btn-whatsapp js-whatsapp" href="' . e($whatsappHref) . '" target="_blank" rel="noopener" data-whatsapp data-product-id="' . $product['id'] . '">
              ' . icon_svg('whatsapp', 'btn-whatsapp__icon') . '
              <span>Узнать</span>
            </a>
          </div>
        </section>
      </div>
    </div>
  </main>
  ' . public_footer($shopName);

    return render_document(
        $product['name'] . ' — ' . $shopName,
        $body,
        ['/assets/css/site.css'],
        ['/assets/js/site.js'],
        false,
        $description,
        $productUrl,
        [
            'title' => $product['name'],
            'description' => $description,
            'url' => $productUrl,
            'image' => $ogImageUrl,
            'type' => 'product',
        ],
        null,
        '#fbf6ef',
        'public-page product-detail-page'
    );
}

function public_not_found_page(string $shopName): string
{
    $body = public_header($shopName) . '
  <main class="public-main" id="main">
    <div class="container">
      <div class="empty-panel empty-panel--standalone">
        <span class="empty-panel__icon" aria-hidden="true">' . icon_svg('info') . '</span>
        <h1>Страница не найдена</h1>
        <p>Возможно, товар уже продан или ссылка устарела.</p>
        <a class="btn btn-primary" href="/">Перейти в каталог</a>
      </div>
    </div>
  </main>
  ' . public_footer($shopName);

    return render_document(
        'Страница не найдена — ' . $shopName,
        $body,
        ['/assets/css/site.css'],
        [],
        true,
        null,
        null,
        null,
        null,
        '#fbf6ef',
        'public-page'
    );
}
