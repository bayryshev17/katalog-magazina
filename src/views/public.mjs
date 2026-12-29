import { CATEGORIES } from '../config.mjs';
import { formatSizesList, pluralRu } from '../utils.mjs';
import {
  categoryIcon,
  e,
  icon,
  publicFooter,
  publicHeader,
  renderDocument,
} from './common.mjs';

function productCard(product) {
  const hasSizes = product.sizes.length > 0;
  const cover = product.coverBase
    ? `/media/${product.coverBase}-800.webp`
    : null;

  return `<a class="product-card" href="/product/${product.id}">
    <div class="product-card__media">
      ${cover
    ? `<img src="${e(cover)}" alt="${e(product.name)}" loading="lazy" decoding="async">`
    : '<span class="product-card__no-photo">Фото скоро появится</span>'}
      ${hasSizes ? '' : '<span class="badge-out">Нет в наличии</span>'}
    </div>
    <div class="product-card__body">
      <h3 class="product-card__title">${e(product.name)}</h3>
      ${hasSizes
    ? `<p class="product-card__sizes">
          <span class="product-card__sizes-label">Размеры</span>
          <span class="product-card__sizes-value">${e(formatSizesList(product.sizes))}</span>
        </p>`
    : ''}
    </div>
  </a>`;
}

export function catalogPage({ shopName, activeCategory, counts, products, totalProducts }) {
  const active = CATEGORIES.find((category) => category.slug === activeCategory) || CATEGORIES[0];
  const productCount = products.length;
  const productWord = pluralRu(productCount, 'товар', 'товара', 'товаров');

  const tabs = CATEGORIES.map((category) => {
    const isActive = category.slug === active.slug;
    return `<a class="category-tab" href="/?category=${category.slug}" ${isActive ? 'aria-current="page"' : ''}>
      ${categoryIcon(category.slug, 'category-tab__icon')}
      <span class="category-tab__label">${e(category.label)}</span>
    </a>`;
  }).join('');

  let emptyState = '';
  if (productCount === 0) {
    const nothingAnywhere = totalProducts === 0;
    emptyState = `<div class="empty-panel">
      <span class="empty-panel__icon" aria-hidden="true">${icon('hanger')}</span>
      <h2>${nothingAnywhere ? 'Товары скоро появятся' : 'В этой категории пока нет товаров'}</h2>
      <p>${nothingAnywhere
    ? 'Загляните чуть позже — магазин уже готовит первую подборку.'
    : 'Выберите другую категорию выше — там тоже есть что посмотреть.'}</p>
    </div>`;
  }

  const body = `${publicHeader(shopName)}
  <main class="public-main" id="main">
    <div class="container">
      <h1 class="visually-hidden">Каталог одежды и подарков</h1>
      <nav class="category-tabs" aria-label="Категории товаров">
        <div class="category-tabs__grid">
          ${tabs}
        </div>
      </nav>

      <section class="catalog" aria-labelledby="category-title">
        <div class="section-heading">
          <h2 id="category-title">${e(active.label)}</h2>
          ${productCount > 0 ? `<span class="section-heading__count">${productCount} ${productWord}</span>` : ''}
        </div>
        ${productCount > 0
    ? `<div class="product-grid">${products.map(productCard).join('')}</div>`
    : emptyState}
      </section>
    </div>
  </main>
  ${publicFooter(shopName)}`;

  return renderDocument({
    title: `${active.label} — ${shopName}`,
    description: `Каталог: ${active.label.toLowerCase()}. Размеры и наличие уточняйте в WhatsApp.`,
    body,
    bodyClass: 'public-page',
    styles: ['/assets/css/site.css'],
  });
}

function gallery(product, images) {
  const multiple = images.length > 1;

  const slides = images.map((image, index) => {
    const imageTag = `<img
        src="/media/${e(image.base)}-1400.webp"
        alt="${e(images.length > 1 ? `${product.name} — фото ${index + 1}` : product.name)}"
        ${index === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}
        decoding="async"
        draggable="false">`;

    return `<figure class="gallery__slide">${imageTag}</figure>`;
  }).join('');

  const arrows = multiple
    ? `<button class="gallery__arrow gallery__arrow--prev" type="button" data-gallery-prev aria-label="Предыдущее фото">
        ${icon('arrow-left')}
      </button>
      <button class="gallery__arrow gallery__arrow--next" type="button" data-gallery-next aria-label="Следующее фото">
        ${icon('arrow-right')}
      </button>
      <span class="gallery__counter" data-gallery-counter aria-live="polite">1 / ${images.length}</span>`
    : '';

  const dots = multiple
    ? `<div class="gallery__dots" data-gallery-dots>
        ${images.map((_image, index) => `<button class="gallery__dot" type="button" data-gallery-dot="${index}" aria-label="Фото ${index + 1}" ${index === 0 ? 'aria-current="true"' : ''}></button>`).join('')}
      </div>`
    : '';

  return `<section class="gallery" data-gallery data-gallery-count="${images.length}" aria-label="Фото товара">
    <div class="gallery__viewport">
      <div class="gallery__track" data-gallery-track tabindex="0">
        ${slides}
      </div>
      ${arrows}
    </div>
    ${dots}
  </section>`;
}

export function productPage({ shopName, product, images, whatsappHref, productUrl, ogImageUrl }) {
  const hasSizes = product.sizes.length > 0;
  const category = CATEGORIES.find((item) => item.slug === product.category) || CATEGORIES[0];
  const description = hasSizes
    ? `${product.name}. Размеры: ${formatSizesList(product.sizes)}. Стоимость и наличие уточняйте в WhatsApp.`
    : `${product.name}. Сейчас нет в наличии — уточните детали в WhatsApp.`;

  const body = `${publicHeader(shopName)}
  <main class="public-main product-page" id="main">
    <div class="container">
      <a class="back-link" href="/?category=${category.slug}">
        ${icon('arrow-left')}
        <span>Назад в каталог</span>
      </a>

      <div class="product-layout">
        ${gallery(product, images)}

        <section class="product-info" aria-labelledby="product-title">
          <a class="product-category" href="/?category=${category.slug}">${e(category.label)}</a>
          <h1 class="product-title" id="product-title">${e(product.name)}</h1>

          ${hasSizes
    ? `<div class="product-sizes">
              <span class="product-sizes__label">Размеры</span>
              <div class="size-chips">
                ${product.sizes.map((size) => `<span class="size-chip">${e(size)}</span>`).join('')}
              </div>
            </div>`
    : '<span class="badge-out badge-out--large">Нет в наличии</span>'}

          <p class="product-action-note">Стоимость и наличие уточним в WhatsApp.</p>

          <div class="product-action">
            <a class="btn btn-whatsapp js-whatsapp" href="${e(whatsappHref)}" target="_blank" rel="noopener" data-whatsapp data-product-id="${product.id}">
              ${icon('whatsapp', 'btn-whatsapp__icon')}
              <span>Узнать</span>
            </a>
          </div>
        </section>
      </div>
    </div>
  </main>
  ${publicFooter(shopName)}`;

  return renderDocument({
    title: `${product.name} — ${shopName}`,
    description,
    canonical: productUrl,
    og: {
      title: product.name,
      description,
      url: productUrl,
      image: ogImageUrl,
      type: 'product',
    },
    body,
    bodyClass: 'public-page product-detail-page',
    styles: ['/assets/css/site.css'],
    scripts: ['/assets/js/site.js'],
  });
}

export function notFoundPage({ shopName }) {
  const body = `${publicHeader(shopName)}
  <main class="public-main" id="main">
    <div class="container">
      <div class="empty-panel empty-panel--standalone">
        <span class="empty-panel__icon" aria-hidden="true">${icon('info')}</span>
        <h1>Страница не найдена</h1>
        <p>Возможно, товар уже продан или ссылка устарела.</p>
        <a class="btn btn-primary" href="/">Перейти в каталог</a>
      </div>
    </div>
  </main>
  ${publicFooter(shopName)}`;

  return renderDocument({
    title: `Страница не найдена — ${shopName}`,
    noindex: true,
    body,
    bodyClass: 'public-page',
    styles: ['/assets/css/site.css'],
  });
}
