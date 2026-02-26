/* Cross-browser dynamic favicon injector.
   - Generates PNG favicons at 16x16, 32x32, and 180x180 (Apple touch) via Canvas
   - Adds Safari pinned-tab mask icon link if not present
   - Safe to include on any page. No external dependencies. */
(function setupDynamicFavicon() {
  try {
    const head = document.head || document.getElementsByTagName('head')[0];
    if (!head) return;

    function ensureLink(rel, attrs) {
      let link = head.querySelector(`link[rel="${rel}"]${attrs.sizes ? `[sizes="${attrs.sizes}"]` : ''}`);
      if (!link) { link = document.createElement('link'); link.rel = rel; head.appendChild(link); }
      Object.keys(attrs || {}).forEach(k => { if (attrs[k] != null) link.setAttribute(k, attrs[k]); });
      return link;
    }

    function drawIcon(size) {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const ctx = c.getContext('2d');
      // Background rounded rect with gradient
      const r = Math.round(size * 0.22);
      const grd = ctx.createLinearGradient(0, 0, size, size);
      grd.addColorStop(0, '#4a90e2');
      grd.addColorStop(1, '#8b5cf6');
      ctx.fillStyle = grd;
      const w = size, h = size; const x = 0, y = 0; const rr = r;
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
      ctx.fill();

      // Monogram "YS" (Yes Sir)
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `bold ${Math.round(size * 0.44)}px Inter, -apple-system, system-ui, Segoe UI, Roboto, sans-serif`;
      ctx.fillText('ET', size / 2, size / 2 + Math.round(size * 0.02));
      return c.toDataURL('image/png');
    }

    // Install standard PNG favicons (Safari respects these for page icons)
    const sizes = [16, 32];
    sizes.forEach(sz => {
      const data = drawIcon(sz);
      ensureLink('icon', { type: 'image/png', sizes: `${sz}x${sz}`, href: data });
    });

    // Apple touch icon (for pinned to Dock / iOS)
    const appleData = drawIcon(180);
    ensureLink('apple-touch-icon', { href: appleData, sizes: '180x180' });

    // Also set shortcut icon for legacy paths
    const data32 = drawIcon(32);
    ensureLink('shortcut icon', { type: 'image/png', href: data32 });

    // Safari pinned tab (monochrome); ensure presence if file exists
    const mask = head.querySelector('link[rel="mask-icon"]');
    if (!mask) {
      const link = document.createElement('link');
      link.rel = 'mask-icon';
      link.href = 'safari-pinned-tab.svg';
      link.setAttribute('color', '#4a90e2');
      head.appendChild(link);
    }

    // Re-apply on theme switch or zoom events (rarely needed, but cheap)
    let t; window.addEventListener('resize', () => {
      clearTimeout(t); t = setTimeout(() => {
        sizes.forEach(sz => { head.querySelector(`link[rel="icon"][sizes="${sz}x${sz}"]`)?.setAttribute('href', drawIcon(sz)); });
        head.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', drawIcon(180));
      }, 200);
    });
  } catch (e) {
    try { console.warn('Dynamic favicon skipped:', e.message || e); } catch (_) { }
  }
})();
