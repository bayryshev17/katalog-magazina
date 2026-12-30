(() => {
  const MAX_PHOTOS = 10;
  const MAX_BULK_PHOTOS = 30;
  const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content || '';

  const iconClose = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  const iconStar = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3Z"/></svg>';

  const toast = document.getElementById('toast');
  let toastTimer = null;

  const hideToast = () => {
    if (toastTimer) window.clearTimeout(toastTimer);
    if (toast) toast.hidden = true;
  };

  const showToast = (message) => {
    if (!toast) return;
    if (toastTimer) window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    toastTimer = window.setTimeout(() => {
      toast.hidden = true;
    }, 3200);
  };

  const requestJson = async (url, options = {}) => {
    const headers = new Headers(options.headers || {});
    if (csrfToken) headers.set('X-CSRF-Token', csrfToken);

    let response;
    try {
      response = await window.fetch(url, {
        ...options,
        headers,
        credentials: 'same-origin',
      });
    } catch {
      throw new Error('Не получилось связаться с сайтом. Проверьте интернет и попробуйте ещё раз.');
    }

    if (response.status === 401) {
      window.location.assign('/admin');
      throw new Error('Вход закончился. Войдите в админку заново.');
    }

    const contentType = response.headers.get('content-type') || '';
    let data = null;
    if (contentType.includes('application/json')) {
      data = await response.json().catch(() => null);
    }

    if (!response.ok) {
      throw new Error(data?.error || 'Не получилось выполнить действие. Попробуйте ещё раз.');
    }

    return data;
  };

  const setFieldError = (id, message) => {
    const element = document.getElementById(id);
    if (!element) return;
    element.textContent = message || '';
    element.hidden = !message;
  };

  const clearFieldError = (id) => setFieldError(id, '');

  const plural = (count, one, few, many) => {
    const mod100 = Math.abs(count) % 100;
    const mod10 = mod100 % 10;
    if (mod100 > 10 && mod100 < 20) return many;
    if (mod10 > 1 && mod10 < 5) return few;
    if (mod10 === 1) return one;
    return many;
  };

  /* Форма товара */

  const productForm = document.getElementById('product-form');

  if (productForm) {
    const photoInput = document.getElementById('photo-input');
    const photoGrid = document.getElementById('photo-grid');
    const photoCount = document.getElementById('photo-count');
    const photoStatus = document.getElementById('photo-status');
    const photoPicker = document.querySelector('.photo-picker');
    const photoError = document.getElementById('photo-error');
    const titleInput = document.getElementById('product-name');
    const titleError = document.getElementById('title-error');
    const categoryError = document.getElementById('category-error');
    const sizesError = document.getElementById('sizes-error');
    const customSizesInput = document.getElementById('custom-sizes');
    const formError = document.getElementById('form-error');
    const saveButton = document.getElementById('save-button');
    const mode = productForm.dataset.mode || 'create';
    const productId = productForm.dataset.productId || '';
    const photoField = productForm.dataset.photoField || 'photos';
    const newFiles = new Map();
    const removedExistingIds = new Set();
    let processing = false;

    const photoTiles = () => Array.from(photoGrid.querySelectorAll('.photo-tile'));

    const updatePhotoUi = () => {
      const count = photoTiles().length;
      photoCount.textContent = `${count} из ${MAX_PHOTOS}`;
      const full = count >= MAX_PHOTOS;
      if (photoPicker) photoPicker.classList.toggle('is-disabled', full || processing);
      if (photoInput) photoInput.disabled = processing || full;
      if (saveButton) saveButton.disabled = processing;
    };

    const removeButton = () => {
      const button = document.createElement('button');
      button.className = 'photo-tile__remove';
      button.type = 'button';
      button.dataset.removePhoto = '';
      button.setAttribute('aria-label', 'Убрать фото');
      button.title = 'Убрать фото';
      button.innerHTML = iconClose;
      return button;
    };

    const addPhotoTile = (file) => {
      const uid = `new-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const previewUrl = URL.createObjectURL(file);
      const tile = document.createElement('div');
      tile.className = 'photo-tile';
      tile.dataset.newUid = uid;

      const image = document.createElement('img');
      image.src = previewUrl;
      image.alt = 'Новое фото';
      image.loading = 'lazy';
      image.decoding = 'async';

      tile.append(image, removeButton());
      newFiles.set(uid, { file, previewUrl });
      photoGrid.appendChild(tile);
    };

    const refreshPhotoControls = () => {
      const tiles = photoTiles();

      tiles.forEach((tile, index) => {
        const isMain = index === 0;
        const badge = tile.querySelector('.photo-tile__main');
        const star = tile.querySelector('.photo-tile__star');

        if (isMain) {
          if (star) star.remove();
          if (!badge) {
            const mainBadge = document.createElement('span');
            mainBadge.className = 'photo-tile__main';
            mainBadge.textContent = 'Главное';
            tile.insertAdjacentElement('afterbegin', mainBadge);
          }
        } else {
          if (badge) badge.remove();
          if (!star) {
            const starButton = document.createElement('button');
            starButton.className = 'photo-tile__star';
            starButton.type = 'button';
            starButton.dataset.makeMain = '';
            starButton.setAttribute('aria-label', 'Сделать фото главным');
            starButton.title = 'Сделать главным';
            starButton.innerHTML = iconStar;
            tile.appendChild(starButton);
          }
        }
      });
    };

    const decodeImage = async (file) => {
      if ('createImageBitmap' in window) {
        try {
          return await window.createImageBitmap(file, { imageOrientation: 'from-image' });
        } catch {
          // Ниже попробуем обычный способ — он тоже умеет открывать фото с телефона.
        }
      }

      return new Promise((resolve, reject) => {
        const image = new Image();
        const objectUrl = URL.createObjectURL(file);
        image.onload = () => {
          URL.revokeObjectURL(objectUrl);
          resolve(image);
        };
        image.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Не удалось открыть фото.'));
        };
        image.src = objectUrl;
      });
    };

    const compressImage = async (file) => {
      const image = await decodeImage(file);
      const width = image.width || image.naturalWidth;
      const height = image.height || image.naturalHeight;
      if (!width || !height) throw new Error('Не удалось понять размер фото.');

      const maxSide = 1600;
      const ratio = Math.min(1, maxSide / Math.max(width, height));
      const targetWidth = Math.max(1, Math.round(width * ratio));
      const targetHeight = Math.max(1, Math.round(height * ratio));

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Не удалось подготовить фото.');

      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, targetWidth, targetHeight);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, targetWidth, targetHeight);
      if (typeof image.close === 'function') image.close();

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
      if (!blob) throw new Error('Не удалось сжать фото.');

      const baseName = (file.name || 'photo').replace(/\.[^.]+$/, '') || 'photo';
      return new File([blob], `${baseName}.jpg`, {
        type: 'image/jpeg',
        lastModified: Date.now(),
      });
    };

    const setProcessing = (value) => {
      processing = value;
      productForm.setAttribute('aria-busy', value ? 'true' : 'false');
      updatePhotoUi();
    };

    const handlePhotoSelection = async (fileList) => {
      if (processing) return;

      const files = Array.from(fileList || []);
      photoInput.value = '';
      if (files.length === 0) return;

      clearFieldError('photo-error');
      clearFieldError('form-error');

      const remaining = MAX_PHOTOS - photoTiles().length;
      if (remaining <= 0) {
        setFieldError('photo-error', `Можно добавить не больше ${MAX_PHOTOS} фото.`);
        return;
      }

      const filesToProcess = files.slice(0, remaining);
      const skipped = files.length - filesToProcess.length;
      let failed = 0;
      let added = 0;

      setProcessing(true);

      for (let index = 0; index < filesToProcess.length; index += 1) {
        const file = filesToProcess[index];
        photoStatus.textContent = `Готовим фото ${index + 1} из ${filesToProcess.length}…`;

        if (!file.type || !file.type.startsWith('image/')) {
          failed += 1;
          continue;
        }

        try {
          const compressed = await compressImage(file);
          addPhotoTile(compressed);
          refreshPhotoControls();
          added += 1;
          updatePhotoUi();
        } catch {
          failed += 1;
        }
      }

      setProcessing(false);
      photoStatus.textContent = added > 0
        ? 'Фото готовы и уменьшены для быстрой загрузки.'
        : '';

      const messages = [];
      if (added === 0) messages.push('Не получилось открыть выбранные фото. Попробуйте выбрать другие.');
      else if (failed > 0) messages.push('Некоторые фото не удалось открыть. Попробуйте добавить их ещё раз.');
      if (skipped > 0) messages.push(`Можно добавить не больше ${MAX_PHOTOS} фото — лишние не добавлены.`);
      if (messages.length) setFieldError('photo-error', messages.join(' '));
    };

    photoInput.addEventListener('change', () => {
      handlePhotoSelection(photoInput.files);
    });

    photoGrid.addEventListener('click', (event) => {
      if (processing || !(event.target instanceof Element)) return;

      const remove = event.target.closest('[data-remove-photo]');
      if (remove) {
        const tile = remove.closest('.photo-tile');
        if (!tile) return;

        if (tile.dataset.existingImageId) removedExistingIds.add(String(tile.dataset.existingImageId));
        if (tile.dataset.newUid) {
          const entry = newFiles.get(tile.dataset.newUid);
          if (entry) URL.revokeObjectURL(entry.previewUrl);
          newFiles.delete(tile.dataset.newUid);
        }

        tile.remove();
        refreshPhotoControls();
        updatePhotoUi();
        clearFieldError('photo-error');
        return;
      }

      const makeMain = event.target.closest('[data-make-main]');
      if (makeMain) {
        const tile = makeMain.closest('.photo-tile');
        if (!tile) return;
        photoGrid.insertAdjacentElement('afterbegin', tile);
        refreshPhotoControls();
      }
    });

    titleInput.addEventListener('input', () => {
      if (titleInput.value.trim()) {
        clearFieldError('title-error');
        titleInput.removeAttribute('aria-invalid');
      }
    });

    customSizesInput.addEventListener('input', () => clearFieldError('sizes-error'));

    productForm.querySelectorAll('input[name="category"]').forEach((radio) => {
      radio.addEventListener('change', () => clearFieldError('category-error'));
    });

    const collectSizes = () => {
      const selected = Array.from(productForm.querySelectorAll('input[name="sizePreset"]:checked'))
        .map((input) => input.value);
      const custom = customSizesInput.value
        .split(/[,;\n]+/)
        .map((size) => size.replace(/\s+/g, ' ').trim())
        .filter(Boolean);
      const result = [];
      const seen = new Set();

      for (const size of [...selected, ...custom]) {
        if (size.length > 24) {
          return { error: 'Слишком длинный размер. Сократите его до 24 символов.' };
        }
        const key = size.toLocaleLowerCase('ru-RU');
        if (!seen.has(key)) {
          seen.add(key);
          result.push(size);
        }
      }

      if (result.length > 20) return { error: 'Укажите не больше 20 размеров.' };
      return { sizes: result };
    };

    const scrollAndFocus = (element) => {
      if (!element) return;
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      element.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      if (typeof element.focus === 'function') element.focus({ preventScroll: true });
    };

    productForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (processing) return;

      clearFieldError('title-error');
      clearFieldError('category-error');
      clearFieldError('sizes-error');
      clearFieldError('photo-error');
      clearFieldError('form-error');
      titleInput.removeAttribute('aria-invalid');

      const title = titleInput.value.replace(/\s+/g, ' ').trim();
      const categoryInput = productForm.querySelector('input[name="category"]:checked');
      const sizesResult = collectSizes();
      const tiles = photoTiles();
      let firstInvalid = null;

      if (!title) {
        setFieldError('title-error', 'Введите название товара.');
        titleInput.setAttribute('aria-invalid', 'true');
        firstInvalid = firstInvalid || titleInput;
      }

      if (!categoryInput) {
        setFieldError('category-error', 'Выберите категорию товара.');
        firstInvalid = firstInvalid || productForm.querySelector('input[name="category"]');
      }

      if (tiles.length === 0) {
        setFieldError('photo-error', 'Добавьте хотя бы одно фото.');
        firstInvalid = firstInvalid || photoError;
      }

      if (sizesResult.error) {
        setFieldError('sizes-error', sizesResult.error);
        firstInvalid = firstInvalid || customSizesInput;
      }

      if (firstInvalid) {
        scrollAndFocus(firstInvalid);
        return;
      }

      const orderedFiles = [];
      const orderTokens = [];

      for (const tile of tiles) {
        if (tile.dataset.existingImageId) {
          orderTokens.push(`existing:${tile.dataset.existingImageId}`);
        } else if (tile.dataset.newUid) {
          const entry = newFiles.get(tile.dataset.newUid);
          if (!entry) continue;
          orderedFiles.push(entry.file);
          orderTokens.push(`new:${orderedFiles.length - 1}`);
        }
      }

      const formData = new FormData();
      formData.append('title', title);
      formData.append('category', categoryInput.value);
      formData.append('sizes', JSON.stringify(sizesResult.sizes));
      formData.append('removeImageIds', JSON.stringify(Array.from(removedExistingIds)));
      formData.append('order', JSON.stringify(orderTokens));
      orderedFiles.forEach((file) => formData.append(photoField, file, file.name));

      const originalLabel = saveButton.textContent;
      saveButton.disabled = true;
      saveButton.textContent = 'Сохраняю…';
      productForm.setAttribute('aria-busy', 'true');

      try {
        const url = mode === 'edit'
          ? `/api/admin/products/${productId}`
          : '/api/admin/products';
        await requestJson(url, { method: 'POST', body: formData });
        window.location.assign('/admin?saved=1');
      } catch (error) {
        formError.textContent = error.message || 'Не получилось сохранить товар. Попробуйте ещё раз.';
        formError.hidden = false;
        saveButton.disabled = false;
        saveButton.textContent = originalLabel;
        productForm.setAttribute('aria-busy', 'false');

        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        formError.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      }
    });

    updatePhotoUi();
  }

  /* Групповое добавление: одно фото = один товар */

  const bulkForm = document.getElementById('bulk-form');

  if (bulkForm) {
    const photoInput = document.getElementById('bulk-photo-input');
    const photoGrid = document.getElementById('bulk-photo-grid');
    const photoCount = document.getElementById('bulk-photo-count');
    const photoStatus = document.getElementById('bulk-photo-status');
    const photoPicker = bulkForm.querySelector('.photo-picker');
    const photoError = document.getElementById('bulk-photo-error');
    const titleInput = document.getElementById('bulk-name');
    const categoryError = document.getElementById('bulk-category-error');
    const formError = document.getElementById('bulk-form-error');
    const saveButton = document.getElementById('bulk-save-button');
    const photoField = bulkForm.dataset.photoField || 'photos';
    const newFiles = new Map();
    let processing = false;

    const photoTiles = () => Array.from(photoGrid.querySelectorAll('.photo-tile'));

    const updateSaveLabel = () => {
      const count = photoTiles().length;
      saveButton.textContent = count > 0
        ? `Добавить ${count} ${plural(count, 'товар', 'товара', 'товаров')}`
        : 'Добавить товары';
    };

    const updatePhotoUi = () => {
      const count = photoTiles().length;
      photoCount.textContent = `${count} из ${MAX_BULK_PHOTOS}`;
      const full = count >= MAX_BULK_PHOTOS;
      if (photoPicker) photoPicker.classList.toggle('is-disabled', full || processing);
      if (photoInput) photoInput.disabled = processing || full;
      if (saveButton) saveButton.disabled = processing;
      if (titleInput) titleInput.disabled = processing;
      bulkForm.querySelectorAll('input[name="category"]').forEach((radio) => {
        radio.disabled = processing;
      });
      if (!processing) updateSaveLabel();
    };

    const addPhotoTile = (file) => {
      const uid = `bulk-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const previewUrl = URL.createObjectURL(file);
      const tile = document.createElement('div');
      tile.className = 'photo-tile';
      tile.dataset.newUid = uid;

      const image = document.createElement('img');
      image.src = previewUrl;
      image.alt = 'Фото нового товара';
      image.loading = 'lazy';
      image.decoding = 'async';

      const remove = document.createElement('button');
      remove.className = 'photo-tile__remove';
      remove.type = 'button';
      remove.dataset.removePhoto = '';
      remove.setAttribute('aria-label', 'Убрать фото');
      remove.title = 'Убрать фото';
      remove.innerHTML = iconClose;

      tile.append(image, remove);
      newFiles.set(uid, { file, previewUrl });
      photoGrid.appendChild(tile);
    };

    const decodeImage = async (file) => {
      if ('createImageBitmap' in window) {
        try {
          return await window.createImageBitmap(file, { imageOrientation: 'from-image' });
        } catch {
          // Ниже попробуем обычный способ — он тоже умеет открывать фото с телефона.
        }
      }

      return new Promise((resolve, reject) => {
        const image = new Image();
        const objectUrl = URL.createObjectURL(file);
        image.onload = () => {
          URL.revokeObjectURL(objectUrl);
          resolve(image);
        };
        image.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Не удалось открыть фото.'));
        };
        image.src = objectUrl;
      });
    };

    const compressImage = async (file) => {
      const image = await decodeImage(file);
      const width = image.width || image.naturalWidth;
      const height = image.height || image.naturalHeight;
      if (!width || !height) throw new Error('Не удалось понять размер фото.');

      const maxSide = 1600;
      const ratio = Math.min(1, maxSide / Math.max(width, height));
      const targetWidth = Math.max(1, Math.round(width * ratio));
      const targetHeight = Math.max(1, Math.round(height * ratio));

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Не удалось подготовить фото.');

      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, targetWidth, targetHeight);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, targetWidth, targetHeight);
      if (typeof image.close === 'function') image.close();

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
      if (!blob) throw new Error('Не удалось сжать фото.');

      const baseName = (file.name || 'photo').replace(/\.[^.]+$/, '') || 'photo';
      return new File([blob], `${baseName}.jpg`, {
        type: 'image/jpeg',
        lastModified: Date.now(),
      });
    };

    const setProcessing = (value) => {
      processing = value;
      bulkForm.setAttribute('aria-busy', value ? 'true' : 'false');
      updatePhotoUi();
    };

    const handlePhotoSelection = async (fileList) => {
      if (processing) return;

      const files = Array.from(fileList || []);
      photoInput.value = '';
      if (files.length === 0) return;

      clearFieldError('bulk-photo-error');
      clearFieldError('bulk-form-error');

      const remaining = MAX_BULK_PHOTOS - photoTiles().length;
      if (remaining <= 0) {
        setFieldError('bulk-photo-error', `Можно добавить не больше ${MAX_BULK_PHOTOS} фото за раз.`);
        return;
      }

      const filesToProcess = files.slice(0, remaining);
      const skipped = files.length - filesToProcess.length;
      let failed = 0;
      let added = 0;

      setProcessing(true);

      for (let index = 0; index < filesToProcess.length; index += 1) {
        const file = filesToProcess[index];
        photoStatus.textContent = `Готовим фото ${index + 1} из ${filesToProcess.length}…`;

        if (!file.type || !file.type.startsWith('image/')) {
          failed += 1;
          continue;
        }

        try {
          const compressed = await compressImage(file);
          addPhotoTile(compressed);
          added += 1;
          updatePhotoUi();
        } catch {
          failed += 1;
        }
      }

      setProcessing(false);
      photoStatus.textContent = added > 0
        ? 'Фото готовы и уменьшены для быстрой загрузки.'
        : '';

      const messages = [];
      if (added === 0) messages.push('Не получилось открыть выбранные фото. Попробуйте выбрать другие.');
      else if (failed > 0) messages.push('Некоторые фото не удалось открыть. Попробуйте добавить их ещё раз.');
      if (skipped > 0) messages.push(`За один раз можно добавить не больше ${MAX_BULK_PHOTOS} фото — лишние не добавлены.`);
      if (messages.length) setFieldError('bulk-photo-error', messages.join(' '));
    };

    photoInput.addEventListener('change', () => {
      handlePhotoSelection(photoInput.files);
    });

    photoGrid.addEventListener('click', (event) => {
      if (processing || !(event.target instanceof Element)) return;

      const remove = event.target.closest('[data-remove-photo]');
      if (!remove) return;

      const tile = remove.closest('.photo-tile');
      if (!tile) return;

      if (tile.dataset.newUid) {
        const entry = newFiles.get(tile.dataset.newUid);
        if (entry) URL.revokeObjectURL(entry.previewUrl);
        newFiles.delete(tile.dataset.newUid);
      }

      tile.remove();
      updatePhotoUi();
      clearFieldError('bulk-photo-error');
    });

    titleInput.addEventListener('input', () => {
      if (titleInput.value.trim()) {
        clearFieldError('bulk-title-error');
        titleInput.removeAttribute('aria-invalid');
      }
    });

    bulkForm.querySelectorAll('input[name="category"]').forEach((radio) => {
      radio.addEventListener('change', () => clearFieldError('bulk-category-error'));
    });

    const scrollAndFocus = (element) => {
      if (!element) return;
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      element.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      if (typeof element.focus === 'function') element.focus({ preventScroll: true });
    };

    bulkForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (processing) return;

      clearFieldError('bulk-form-error');
      clearFieldError('bulk-title-error');
      clearFieldError('bulk-category-error');
      clearFieldError('bulk-photo-error');
      titleInput.removeAttribute('aria-invalid');

      const title = titleInput.value.replace(/\s+/g, ' ').trim();
      const categoryInput = bulkForm.querySelector('input[name="category"]:checked');
      const tiles = photoTiles();
      let firstInvalid = null;

      if (!title) {
        setFieldError('bulk-title-error', 'Введите название для всех товаров.');
        titleInput.setAttribute('aria-invalid', 'true');
        firstInvalid = firstInvalid || titleInput;
      }

      if (!categoryInput) {
        setFieldError('bulk-category-error', 'Выберите категорию для товаров.');
        firstInvalid = firstInvalid || bulkForm.querySelector('input[name="category"]');
      }

      if (tiles.length === 0) {
        setFieldError('bulk-photo-error', 'Добавьте хотя бы одно фото.');
        firstInvalid = firstInvalid || photoError;
      }

      if (firstInvalid) {
        scrollAndFocus(firstInvalid);
        return;
      }

      const entries = [];
      for (const tile of tiles) {
        if (!tile.dataset.newUid) continue;
        const entry = newFiles.get(tile.dataset.newUid);
        if (!entry) continue;
        entries.push({ tile, uid: tile.dataset.newUid, ...entry });
      }

      if (entries.length === 0) return;

      const total = entries.length;
      let success = 0;
      let failed = 0;
      let firstError = '';

      setProcessing(true);

      for (let index = 0; index < entries.length; index += 1) {
        const entry = entries[index];
        photoStatus.textContent = `Добавляю ${index + 1} из ${total}…`;
        saveButton.textContent = `Добавляю ${index + 1} из ${total}…`;

        const formData = new FormData();
        formData.append('title', title);
        formData.append('category', categoryInput.value);
        formData.append('sizes', '[]');
        formData.append('removeImageIds', '[]');
        formData.append('order', JSON.stringify(['new:0']));
        formData.append(photoField, entry.file, entry.file.name);

        try {
          await requestJson('/api/admin/products', { method: 'POST', body: formData });
          success += 1;
          entry.tile.remove();
          URL.revokeObjectURL(entry.previewUrl);
          newFiles.delete(entry.uid);
          updatePhotoUi();
        } catch (error) {
          failed += 1;
          if (!firstError) firstError = error.message || 'Не получилось добавить товар.';
        }
      }

      if (failed === 0 && success === total) {
        window.location.assign(`/admin?added=${success}`);
        return;
      }

      if (success > 0) {
        formError.textContent = `Добавлено ${success} ${plural(success, 'товар', 'товара', 'товаров')}. Не получилось добавить ${failed} ${plural(failed, 'товар', 'товара', 'товаров')}. Оставшиеся фото можно попробовать ещё раз.`;
        photoStatus.textContent = `Готово: добавлено ${success} из ${total}.`;
      } else {
        formError.textContent = firstError || 'Не получилось добавить товары. Попробуйте ещё раз.';
        photoStatus.textContent = '';
      }

      formError.hidden = false;
      setProcessing(false);
      scrollAndFocus(formError);
    });

    updatePhotoUi();
  }

  /* Список товаров: удаление и перемещение */

  const deleteDialog = document.getElementById('delete-dialog');
  const moveDialog = document.getElementById('move-dialog');
  const adminProducts = document.getElementById('admin-products');
  const adminEmpty = document.getElementById('admin-empty');

  const updateProductCount = () => {
    if (!adminProducts) return;
    const cards = adminProducts.querySelectorAll('.admin-card');
    const listHead = document.querySelector('.admin-list-head span');
    if (listHead) {
      listHead.textContent = `${cards.length} ${plural(cards.length, 'товар', 'товара', 'товаров')}`;
    }
    if (adminEmpty) adminEmpty.hidden = cards.length !== 0;
  };

  const closeOnBackdrop = (dialog) => {
    if (!dialog) return;
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  };

  closeOnBackdrop(deleteDialog);
  closeOnBackdrop(moveDialog);

  [deleteDialog, moveDialog].forEach((dialog) => {
    dialog?.querySelector('form')?.addEventListener('submit', (event) => event.preventDefault());
  });

  let deleteProductId = null;
  let moveProductId = null;
  let moveCard = null;

  const openDeleteDialog = (button) => {
    const card = button.closest('.admin-card');
    if (!card || !deleteDialog) return;
    hideToast();
    deleteProductId = card.dataset.productId;
    const name = card.dataset.productName || '';

    const nameElement = document.getElementById('delete-product-name');
    if (nameElement) nameElement.textContent = `«${name}»`;

    const error = document.getElementById('delete-error');
    if (error) {
      error.hidden = true;
      error.textContent = '';
    }

    const confirm = document.getElementById('confirm-delete');
    if (confirm) {
      confirm.disabled = false;
      confirm.textContent = 'Да, удалить';
    }

    deleteDialog.showModal();
  };

  const openMoveDialog = (button) => {
    const card = button.closest('.admin-card');
    if (!card || !moveDialog) return;
    hideToast();
    moveProductId = card.dataset.productId;
    moveCard = card;

    const nameElement = document.getElementById('move-product-name');
    if (nameElement) nameElement.textContent = `«${card.dataset.productName || ''}»`;

    const currentCategory = card.dataset.category;
    moveDialog.querySelectorAll('input[name="move-category"]').forEach((radio) => {
      radio.checked = radio.value === currentCategory;
    });

    const error = document.getElementById('move-error');
    if (error) {
      error.hidden = true;
      error.textContent = '';
    }

    moveDialog.showModal();
  };

  if (adminProducts) {
    adminProducts.addEventListener('click', (event) => {
      if (!(event.target instanceof Element)) return;
      const deleteButton = event.target.closest('.js-delete-product');
      if (deleteButton) {
        openDeleteDialog(deleteButton);
        return;
      }
      const moveButton = event.target.closest('.js-move-product');
      if (moveButton) openMoveDialog(moveButton);
    });
  }

  const cancelDelete = document.getElementById('cancel-delete');
  if (cancelDelete) {
    cancelDelete.addEventListener('click', () => deleteDialog?.close());
  }

  const cancelMove = document.getElementById('cancel-move');
  if (cancelMove) {
    cancelMove.addEventListener('click', () => moveDialog?.close());
  }

  const confirmDelete = document.getElementById('confirm-delete');
  if (confirmDelete) {
    confirmDelete.addEventListener('click', async () => {
      if (!deleteProductId || !deleteDialog) return;
      const error = document.getElementById('delete-error');
      if (error) error.hidden = true;

      confirmDelete.disabled = true;
      confirmDelete.textContent = 'Удаляю…';

      try {
        await requestJson(`/api/admin/products/${deleteProductId}`, { method: 'DELETE' });
        const card = Array.from(document.querySelectorAll('.admin-card'))
          .find((item) => item.dataset.productId === String(deleteProductId));
        if (card) card.remove();
        deleteDialog.close();
        updateProductCount();
        showToast('Товар удалён.');
      } catch (deleteError) {
        if (error) {
          error.textContent = deleteError.message || 'Не получилось удалить товар. Попробуйте ещё раз.';
          error.hidden = false;
        }
        confirmDelete.disabled = false;
        confirmDelete.textContent = 'Да, удалить';
      }
    });
  }

  const confirmMove = document.getElementById('confirm-move');
  if (confirmMove) {
    confirmMove.addEventListener('click', async () => {
      if (!moveProductId || !moveDialog || !moveCard) return;
      const error = document.getElementById('move-error');
      if (error) error.hidden = true;

      const selected = moveDialog.querySelector('input[name="move-category"]:checked');
      if (!selected) {
        if (error) {
          error.textContent = 'Выберите категорию.';
          error.hidden = false;
        }
        return;
      }

      confirmMove.disabled = true;
      confirmMove.textContent = 'Перемещаю…';

      try {
        const data = await requestJson(`/api/admin/products/${moveProductId}/category`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ category: selected.value }),
        });

        moveCard.dataset.category = data.category;
        const label = moveCard.querySelector('[data-category-label]');
        if (label) label.textContent = data.label;

        moveDialog.close();
        showToast(`Товар перемещён: ${data.label}.`);
      } catch (moveError) {
        if (error) {
          error.textContent = moveError.message || 'Не получилось переместить товар. Попробуйте ещё раз.';
          error.hidden = false;
        }
      } finally {
        confirmMove.disabled = false;
        confirmMove.textContent = 'Переместить';
      }
    });
  }
})();
