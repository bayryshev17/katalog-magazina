import { CATEGORIES } from '../config.mjs';
import { formatNumber, formatPhone, formatSizesList, pluralRu } from '../utils.mjs';
import {
  adminShell,
  alertBox,
  authBrand,
  authShell,
  categoryIcon,
  e,
  icon,
  successNotice,
} from './common.mjs';

const PRESET_SIZES = ['44', '46', '48', '50', '52', '54'];

function authPage({ shopName, title, body, heading, description, error, form }) {
  const page = `<div class="auth-shell">
    <div class="container auth-shell__inner">
      ${authBrand(shopName)}
      <main class="auth-main" id="main">
        <section class="auth-card">
          <h1>${e(heading)}</h1>
          <p class="auth-card__lead">${e(description)}</p>
          ${alertBox(error)}
          ${form}
        </section>
      </main>
    </div>
  </div>`;

  return authShell({ title, body: page });
}

export function setupPage({ shopName, error = null, values = {} }) {
  const form = `<form class="auth-form auth-form--setup" method="post" action="/admin/setup" novalidate>
      <div class="field">
        <label for="setup-login">Логин</label>
        <input class="input" id="setup-login" name="login" type="text" value="${e(values.login || '')}" autocomplete="username" autocapitalize="none" maxlength="40" required>
        <p class="field__hint">Буквы или цифры, без пробелов.</p>
      </div>
      <div class="field">
        <label for="setup-password">Пароль</label>
        <input class="input" id="setup-password" name="password" type="password" autocomplete="new-password" minlength="8" maxlength="200" required>
        <p class="field__hint">Не меньше 8 символов.</p>
      </div>
      <div class="field">
        <label for="setup-password2">Повторите пароль</label>
        <input class="input" id="setup-password2" name="password2" type="password" autocomplete="new-password" minlength="8" maxlength="200" required>
      </div>
      <div class="field">
        <label for="setup-whatsapp">Номер WhatsApp</label>
        <input class="input" id="setup-whatsapp" name="whatsapp" type="tel" inputmode="tel" value="${e(values.whatsapp || '')}" placeholder="+7 999 123-45-67" autocomplete="tel" required>
        <p class="field__hint">Покупатели будут писать на него в WhatsApp.</p>
      </div>
      <button class="btn btn-primary auth-submit" type="submit">Сохранить и войти</button>
    </form>`;

  return authPage({
    shopName,
    title: `Первый запуск — ${shopName}`,
    heading: 'Первый запуск',
    description: 'Придумайте логин и пароль и укажите номер WhatsApp для покупателей.',
    error,
    form,
  });
}

export function loginPage({ shopName, error = null, login = '' }) {
  const form = `<form class="auth-form" method="post" action="/admin/login" novalidate>
      <div class="field">
        <label for="login-login">Логин</label>
        <input class="input" id="login-login" name="login" type="text" value="${e(login)}" autocomplete="username" autocapitalize="none" maxlength="40" required>
      </div>
      <div class="field">
        <label for="login-password">Пароль</label>
        <input class="input" id="login-password" name="password" type="password" autocomplete="current-password" maxlength="200" required>
      </div>
      <button class="btn btn-primary auth-submit" type="submit">Войти</button>
      <p class="auth-help">Забыли пароль? Его может сбросить разработчик.</p>
    </form>`;

  return authPage({
    shopName,
    title: `Вход в админку — ${shopName}`,
    heading: 'Вход в админку',
    description: 'Только для владельца магазина.',
    error,
    form,
  });
}

function adminProductCard(product) {
  const category = CATEGORIES.find((item) => item.slug === product.category) || CATEGORIES[0];
  const hasSizes = product.sizes.length > 0;
  const cover = product.coverBase ? `/media/${product.coverBase}-480.webp` : null;

  return `<article class="admin-card" data-product-id="${product.id}" data-product-name="${e(product.name)}" data-category="${e(product.category)}">
    <div class="admin-card__top">
      ${cover
    ? `<img class="admin-thumb" src="${e(cover)}" alt="${e(product.name)}" loading="lazy" decoding="async">`
    : '<span class="admin-thumb admin-thumb--empty">Нет фото</span>'}
      <div class="admin-card__info">
        <h2 class="admin-card__title">${e(product.name)}</h2>
        <p class="admin-card__meta">
          <span class="category-pill" data-category-label>${e(category.label)}</span>
          ${hasSizes
    ? `<span class="admin-card__sizes">Размеры: ${e(formatSizesList(product.sizes))}</span>`
    : '<span class="badge-out badge-out--small">Нет в наличии</span>'}
        </p>
      </div>
    </div>
    <div class="admin-card__actions">
      <a class="btn btn-primary admin-card__edit" href="/admin/products/${product.id}/edit">Редактировать</a>
      <button class="btn btn-danger-outline js-delete-product" type="button" data-product-id="${product.id}">Удалить</button>
      <button class="btn btn-outline admin-card__move js-move-product" type="button" data-product-id="${product.id}" data-category="${e(product.category)}">Переместить в категорию</button>
    </div>
  </article>`;
}

export function adminProductsPage({ shopName, session, products, saved = false, notFound = false, added = 0 }) {
  const productWord = pluralRu(products.length, 'товар', 'товара', 'товаров');
  const cards = products.map(adminProductCard).join('');
  const addedWord = pluralRu(added, 'товар', 'товара', 'товаров');

  const body = `<div class="container">
    <div class="admin-page-head">
      <div>
        <h1>Товары</h1>
        <p>Добавляйте товары и меняйте их — всё сразу появляется на сайте.</p>
      </div>
    </div>

    ${saved ? successNotice('Сохранено. Товар уже на сайте.') : ''}
    ${added > 0 ? successNotice(`Добавлено ${added} ${addedWord}. Они уже на сайте.`) : ''}
    ${notFound ? alertBox('Товар не найден. Возможно, он уже удалён.') : ''}

    <div class="admin-add-actions">
      <a class="btn btn-primary btn-add" href="/admin/products/new">
        ${icon('plus', 'btn-add__icon')}
        <span>Добавить товар</span>
      </a>
      <a class="btn btn-outline btn-bulk" href="/admin/products/bulk">
        ${icon('camera', 'btn-add__icon')}
        <span>Добавить несколько</span>
      </a>
    </div>

    <div class="admin-list-head">
      <span>${products.length} ${productWord}</span>
    </div>

    <div class="admin-products" id="admin-products">
      ${cards}
    </div>

    <div class="empty-panel" id="admin-empty" ${products.length ? 'hidden' : ''}>
      <span class="empty-panel__icon" aria-hidden="true">${icon('box')}</span>
      <h2>Товаров пока нет</h2>
      <p>Нажмите «Добавить товар» — и он сразу появится на сайте.</p>
    </div>
  </div>

  <dialog class="app-dialog" id="delete-dialog" aria-labelledby="delete-dialog-title">
    <form method="dialog" class="app-dialog__form">
      <h2 id="delete-dialog-title">Точно удалить?</h2>
      <p class="app-dialog__lead">Товар <strong id="delete-product-name"></strong> исчезнет с сайта навсегда. Восстановить его будет нельзя.</p>
      <div class="app-dialog__actions">
        <button class="btn btn-danger-solid" type="button" id="confirm-delete">Да, удалить</button>
        <button class="btn btn-outline" type="button" id="cancel-delete">Отмена</button>
      </div>
      <p class="field-error" id="delete-error" role="alert" hidden></p>
    </form>
  </dialog>

  <dialog class="app-dialog" id="move-dialog" aria-labelledby="move-dialog-title">
    <form method="dialog" class="app-dialog__form">
      <h2 id="move-dialog-title">Переместить в категорию</h2>
      <p class="app-dialog__lead">Товар <strong id="move-product-name"></strong></p>
      <fieldset class="field">
        <legend class="visually-hidden">Категория</legend>
        <div class="choice-grid">
          ${CATEGORIES.map((category) => `<label class="choice">
            <input type="radio" name="move-category" value="${category.slug}">
            <span class="choice__box">
              ${categoryIcon(category.slug, 'choice__icon')}
              <span>${e(category.label)}</span>
            </span>
          </label>`).join('')}
        </div>
      </fieldset>
      <div class="app-dialog__actions">
        <button class="btn btn-primary" type="button" id="confirm-move">Переместить</button>
        <button class="btn btn-outline" type="button" id="cancel-move">Отмена</button>
      </div>
      <p class="field-error" id="move-error" role="alert" hidden></p>
    </form>
  </dialog>

  <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>`;

  return adminShell({
    shopName,
    active: 'products',
    session,
    title: `Товары — ${shopName}`,
    body,
  });
}

function existingPhotoTile(image, index) {
  const isMain = index === 0;
  return `<div class="photo-tile" data-existing-image-id="${image.id}">
    <img src="/media/${e(image.base)}-480.webp" alt="Фото товара" loading="lazy" decoding="async">
    ${isMain ? '<span class="photo-tile__main">Главное</span>' : `<button class="photo-tile__star" type="button" data-make-main aria-label="Сделать фото главным" title="Сделать главным">${icon('star')}</button>`}
    <button class="photo-tile__remove" type="button" data-remove-photo aria-label="Убрать фото" title="Убрать фото">${icon('close')}</button>
  </div>`;
}

export function productFormPage({ shopName, session, product = null, images = [], error = null }) {
  const isEdit = Boolean(product);
  const sizes = product?.sizes || [];
  const customSizes = sizes.filter((size) => !PRESET_SIZES.includes(size)).join(', ');

  const body = `<div class="container">
    <a class="back-link admin-back" href="/admin">
      ${icon('arrow-left')}
      <span>К товарам</span>
    </a>

    <div class="admin-page-head">
      <div>
        <h1>${isEdit ? 'Изменить товар' : 'Новый товар'}</h1>
        <p>${isEdit ? 'Меняйте название, категорию, размеры и фото.' : 'Заполните карточку — после сохранения товар сразу появится на сайте.'}</p>
      </div>
    </div>

    <form class="admin-form product-form" id="product-form" novalidate data-mode="${isEdit ? 'edit' : 'create'}" data-product-id="${product?.id || ''}" data-photo-field="photos">
      <div class="form-error" id="form-error" role="alert" hidden></div>
      ${error ? alertBox(error) : ''}

      <section class="form-card">
        <h2 class="form-card__title">Фото</h2>
        <p class="form-card__hint">Добавьте одно или несколько фото. Первое фото будет главным на карточке товара. Фото автоматически уменьшатся.</p>

        <div class="photo-picker">
          <input class="visually-hidden" id="photo-input" type="file" accept="image/*" multiple>
          <label class="photo-picker__label" for="photo-input">
            <span class="photo-picker__icon" aria-hidden="true">${icon('camera')}</span>
            <span class="photo-picker__title">Добавить фото</span>
            <span class="photo-picker__hint">Можно выбрать сразу несколько</span>
          </label>
        </div>

        <p class="photo-count" id="photo-count">${images.length} из 10</p>
        <div class="photo-grid" id="photo-grid">
          ${images.map(existingPhotoTile).join('')}
        </div>
        <p class="photo-status" id="photo-status" role="status"></p>
        <p class="field-error" id="photo-error" role="alert" hidden></p>
        <p class="photo-tip">Звёздочка на фото — сделать его главным.</p>
      </section>

      <section class="form-card">
        <div class="field">
          <label for="product-name">Название товара</label>
          <input class="input" id="product-name" name="title" type="text" value="${e(product?.name || '')}" placeholder="Например, платье в цветочек" maxlength="120" autocomplete="off" required>
          <p class="field-error" id="title-error" role="alert" hidden></p>
        </div>
      </section>

      <section class="form-card">
        <fieldset class="field">
          <legend class="field__label">Категория</legend>
          <p class="field__hint">Выберите одну категорию.</p>
          <div class="choice-grid">
            ${CATEGORIES.map((category) => `<label class="choice">
              <input type="radio" name="category" value="${category.slug}" ${product?.category === category.slug ? 'checked' : ''}>
              <span class="choice__box">
                ${categoryIcon(category.slug, 'choice__icon')}
                <span>${e(category.label)}</span>
              </span>
            </label>`).join('')}
          </div>
          <p class="field-error" id="category-error" role="alert" hidden></p>
        </fieldset>
      </section>

      <section class="form-card">
        <fieldset class="field">
          <legend class="field__label">Размеры <span class="field__optional">необязательно</span></legend>
          <p class="field__hint">Нажмите на нужные размеры. Если размеров нет, оставьте всё пустым — товар будет с пометкой «Нет в наличии».</p>
          <div class="size-options">
            ${PRESET_SIZES.map((size) => `<label class="size-option">
              <input type="checkbox" name="sizePreset" value="${size}" ${sizes.includes(size) ? 'checked' : ''}>
              <span class="size-option__box">${size}</span>
            </label>`).join('')}
          </div>
          <div class="field field--custom">
            <label for="custom-sizes">Свои размеры</label>
            <input class="input" id="custom-sizes" name="customSizes" type="text" value="${e(customSizes)}" placeholder="Например: S, M, L или 3 года" maxlength="240" autocomplete="off">
            <p class="field__hint">Пишите через запятую.</p>
            <p class="field-error" id="sizes-error" role="alert" hidden></p>
          </div>
        </fieldset>
      </section>

      <div class="save-bar">
        <button class="btn btn-primary save-button" type="submit" id="save-button">Сохранить</button>
      </div>
    </form>
  </div>`;

  return adminShell({
    shopName,
    active: 'products',
    session,
    title: `${isEdit ? 'Изменение товара' : 'Новый товар'} — ${shopName}`,
    body,
    bodyClass: 'has-save-bar',
  });
}

export function bulkProductFormPage({ shopName, session }) {
  const body = `<div class="container">
    <a class="back-link admin-back" href="/admin">
      ${icon('arrow-left')}
      <span>К товарам</span>
    </a>

    <div class="admin-page-head">
      <div>
        <h1>Несколько товаров</h1>
        <p>Выберите фотографии — каждое фото станет отдельной карточкой. Название и категория будут общими. Размеры можно добавить позже: пока их нет, карточка будет с пометкой «Нет в наличии».</p>
      </div>
    </div>

    <form class="admin-form product-form" id="bulk-form" novalidate data-photo-field="photos">
      <div class="form-error" id="bulk-form-error" role="alert" hidden></div>

      <section class="form-card">
        <h2 class="form-card__title">Фото товаров</h2>
        <p class="form-card__hint">Можно выбрать сразу несколько фотографий. Фото автоматически уменьшатся. Каждое фото станет отдельным товаром.</p>

        <div class="photo-picker">
          <input class="visually-hidden" id="bulk-photo-input" type="file" accept="image/*" multiple>
          <label class="photo-picker__label" for="bulk-photo-input">
            <span class="photo-picker__icon" aria-hidden="true">${icon('camera')}</span>
            <span class="photo-picker__title">Выбрать фотографии</span>
            <span class="photo-picker__hint">Можно выбрать сразу несколько</span>
          </label>
        </div>

        <p class="photo-count" id="bulk-photo-count">0 из 30</p>
        <div class="photo-grid" id="bulk-photo-grid"></div>
        <p class="photo-status" id="bulk-photo-status" role="status"></p>
        <p class="field-error" id="bulk-photo-error" role="alert" hidden></p>
        <p class="photo-tip">У каждого товара будет по одному фото. Порядок выбора не важен.</p>
      </section>

      <section class="form-card">
        <div class="field">
          <label for="bulk-name">Название для всех товаров</label>
          <input class="input" id="bulk-name" name="title" type="text" placeholder="Например, Платье" maxlength="120" autocomplete="off" required>
          <p class="field__hint">Потом название можно поменять в каждой карточке отдельно.</p>
          <p class="field-error" id="bulk-title-error" role="alert" hidden></p>
        </div>
      </section>

      <section class="form-card">
        <fieldset class="field">
          <legend class="field__label">Категория для всех товаров</legend>
          <p class="field__hint">Все товары попадут в выбранную категорию. Потом категорию можно поменять у каждого товара.</p>
          <div class="choice-grid">
            ${CATEGORIES.map((category) => `<label class="choice">
              <input type="radio" name="category" value="${category.slug}">
              <span class="choice__box">
                ${categoryIcon(category.slug, 'choice__icon')}
                <span>${e(category.label)}</span>
              </span>
            </label>`).join('')}
          </div>
          <p class="field-error" id="bulk-category-error" role="alert" hidden></p>
        </fieldset>
      </section>

      <div class="save-bar">
        <button class="btn btn-primary save-button" type="submit" id="bulk-save-button">Добавить товары</button>
      </div>
    </form>
  </div>`;

  return adminShell({
    shopName,
    active: 'products',
    session,
    title: `Несколько товаров — ${shopName}`,
    body,
    bodyClass: 'has-save-bar',
  });
}

function statCard({ title, hint, iconName, values }) {
  return `<article class="stat-card">
    <div class="stat-card__head">
      <span class="stat-card__icon" aria-hidden="true">${icon(iconName)}</span>
      <div>
        <h2>${e(title)}</h2>
        <p>${e(hint)}</p>
      </div>
    </div>
    <dl class="stat-periods">
      <div class="stat-period">
        <dt>Сегодня</dt>
        <dd>${e(formatNumber(values.today))}</dd>
      </div>
      <div class="stat-period">
        <dt>7 дней</dt>
        <dd>${e(formatNumber(values.week))}</dd>
      </div>
      <div class="stat-period">
        <dt>30 дней</dt>
        <dd>${e(formatNumber(values.month))}</dd>
      </div>
    </dl>
    <p class="stat-total">За всё время: <strong>${e(formatNumber(values.allTime))}</strong></p>
  </article>`;
}

export function statsPage({ shopName, session, stats }) {
  const body = `<div class="container">
    <div class="admin-page-head">
      <div>
        <h1>Статистика</h1>
        <p>Простые цифры о том, как покупатели смотрят каталог.</p>
      </div>
    </div>

    <div class="stats-grid">
      ${statCard({
    title: 'Посетители',
    hint: 'Уникальные люди на сайте',
    iconName: 'users',
    values: {
      today: stats.today.visitors,
      week: stats.week.visitors,
      month: stats.month.visitors,
      allTime: stats.allTime.visitors,
    },
  })}
      ${statCard({
    title: 'Просмотры страниц',
    hint: 'Каталог и карточки товаров',
    iconName: 'pages',
    values: {
      today: stats.today.pageViews,
      week: stats.week.pageViews,
      month: stats.month.pageViews,
      allTime: stats.allTime.pageViews,
    },
  })}
      ${statCard({
    title: 'Клики по кнопке WhatsApp',
    hint: 'Сколько раз нажали «Узнать»',
    iconName: 'chat',
    values: {
      today: stats.today.whatsappClicks,
      week: stats.week.whatsappClicks,
      month: stats.month.whatsappClicks,
      allTime: stats.allTime.whatsappClicks,
    },
  })}
      ${statCard({
    title: 'Просмотры карточек товаров',
    hint: 'Сколько раз открывали товары',
    iconName: 'eye',
    values: {
      today: stats.today.productViews,
      week: stats.week.productViews,
      month: stats.month.productViews,
      allTime: stats.allTime.productViews,
    },
  })}
    </div>

    <p class="stats-note">«7 дней» — последние 7 дней, «30 дней» — последние 30 дней. Один и тот же посетитель считается один раз за выбранный период.</p>
  </div>`;

  return adminShell({
    shopName,
    active: 'stats',
    session,
    title: `Статистика — ${shopName}`,
    body,
  });
}

export function settingsPage({
  shopName,
  session,
  settings,
  adminLogin,
  saved = false,
  error = null,
}) {
  const body = `<div class="container">
    <div class="admin-page-head">
      <div>
        <h1>Настройки</h1>
        <p>Название магазина, номер WhatsApp и вход в админку.</p>
      </div>
    </div>

    ${saved ? successNotice('Настройки сохранены.') : ''}
    ${error ? alertBox(error) : ''}

    <div class="settings-grid">
      <section class="form-card">
        <h2 class="form-card__title">Магазин</h2>
        <form class="admin-form" method="post" action="/admin/settings" novalidate>
          <input type="hidden" name="_csrf" value="${e(session.csrfToken)}">
          <input type="hidden" name="form" value="shop">
          <div class="field">
            <label for="settings-shop-name">Название магазина</label>
            <input class="input" id="settings-shop-name" name="shopName" type="text" value="${e(settings.shopName)}" maxlength="60" autocomplete="organization" required>
            <p class="field__hint">Оно показывается вверху сайта.</p>
          </div>
          <div class="field">
            <label for="settings-whatsapp">Номер WhatsApp</label>
            <input class="input" id="settings-whatsapp" name="whatsapp" type="tel" inputmode="tel" value="${e(settings.whatsappNumber ? formatPhone(settings.whatsappNumber) : '')}" placeholder="+7 999 123-45-67" autocomplete="tel" required>
            <p class="field__hint">На этот номер будут писать покупатели. Номер можно поменять в любой момент.</p>
          </div>
          <button class="btn btn-primary" type="submit">Сохранить</button>
        </form>
      </section>

      <section class="form-card">
        <h2 class="form-card__title">Вход в админку</h2>
        <form class="admin-form" method="post" action="/admin/settings" novalidate>
          <input type="hidden" name="_csrf" value="${e(session.csrfToken)}">
          <input type="hidden" name="form" value="login">
          <div class="field">
            <label for="settings-login">Логин</label>
            <input class="input" id="settings-login" name="login" type="text" value="${e(adminLogin)}" maxlength="40" autocomplete="username" autocapitalize="none" required>
          </div>
          <div class="field">
            <label for="settings-password">Новый пароль</label>
            <input class="input" id="settings-password" name="newPassword" type="password" autocomplete="new-password" minlength="8" maxlength="200">
            <p class="field__hint">Оставьте пустым, если пароль менять не нужно.</p>
          </div>
          <div class="field">
            <label for="settings-password2">Повторите новый пароль</label>
            <input class="input" id="settings-password2" name="newPassword2" type="password" autocomplete="new-password" minlength="8" maxlength="200">
          </div>
          <button class="btn btn-primary" type="submit">Сохранить</button>
        </form>
      </section>
    </div>
  </div>`;

  return adminShell({
    shopName,
    active: 'settings',
    session,
    title: `Настройки — ${shopName}`,
    body,
  });
}
