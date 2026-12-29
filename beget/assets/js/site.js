(() => {
  const gallery = document.querySelector('[data-gallery]');

  if (gallery) {
    const track = gallery.querySelector('[data-gallery-track]');
    const slides = track ? Array.from(track.children) : [];
    const counter = gallery.querySelector('[data-gallery-counter]');
    const prev = gallery.querySelector('[data-gallery-prev]');
    const next = gallery.querySelector('[data-gallery-next]');
    const dots = Array.from(gallery.querySelectorAll('[data-gallery-dot]'));
    let currentIndex = 0;

    const setActive = (index) => {
      const nextIndex = Math.max(0, Math.min(slides.length - 1, index));
      currentIndex = nextIndex;

      if (counter) counter.textContent = `${nextIndex + 1} / ${slides.length}`;
      dots.forEach((dot, dotIndex) => {
        if (dotIndex === nextIndex) dot.setAttribute('aria-current', 'true');
        else dot.removeAttribute('aria-current');
      });
      if (prev) prev.disabled = nextIndex === 0;
      if (next) next.disabled = nextIndex === slides.length - 1;
    };

    const scrollToIndex = (index) => {
      if (!track || slides.length === 0) return;
      const safeIndex = Math.max(0, Math.min(slides.length - 1, index));
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      track.scrollTo({
        left: safeIndex * track.clientWidth,
        behavior: reduceMotion ? 'auto' : 'smooth',
      });
      setActive(safeIndex);
    };

    if (slides.length > 1 && track) {
      let ticking = false;

      track.addEventListener('scroll', () => {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(() => {
          ticking = false;
          const width = track.clientWidth;
          if (!width) return;
          setActive(Math.round(track.scrollLeft / width));
        });
      }, { passive: true });

      if (prev) prev.addEventListener('click', () => scrollToIndex(currentIndex - 1));
      if (next) next.addEventListener('click', () => scrollToIndex(currentIndex + 1));

      dots.forEach((dot, dotIndex) => {
        dot.addEventListener('click', () => scrollToIndex(dotIndex));
      });

      track.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          scrollToIndex(currentIndex - 1);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          scrollToIndex(currentIndex + 1);
        }
      });

      window.addEventListener('resize', () => {
        if (!track.clientWidth) return;
        track.scrollTo({ left: currentIndex * track.clientWidth, behavior: 'auto' });
      });
    }

    setActive(0);
  }

  const whatsappButton = document.querySelector('[data-whatsapp]');

  if (whatsappButton) {
    whatsappButton.addEventListener('click', () => {
      const href = whatsappButton.getAttribute('href');
      if (!href || href === '#') return;

      const productId = Number(whatsappButton.dataset.productId);
      if (!Number.isInteger(productId)) return;

      const payload = JSON.stringify({ productId });
      const blob = new Blob([payload], { type: 'application/json' });
      let sent = false;

      if (navigator.sendBeacon) {
        sent = navigator.sendBeacon('/api/events/whatsapp', blob);
      }

      if (!sent && window.fetch) {
        window.fetch('/api/events/whatsapp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true,
          credentials: 'same-origin',
        }).catch(() => {});
      }
    });
  }
})();
