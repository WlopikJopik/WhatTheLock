'use strict';
// Material 3: выбор основного цвета и светлый вариант. Использует Theme из winter.js
(() => {
  const root = document.documentElement;
  const rd = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const wr = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  let seed = rd('wtl_m3_seed') || 'violet';
  let light = rd('wtl_m3_light') === '1';
  const opts = document.getElementById('m3-opts');
  function paint() {
    root.dataset.m3 = seed;
    if (light) root.dataset.m3light = '1'; else delete root.dataset.m3light;
    opts.hidden = Theme.name !== 'material';
    opts.querySelectorAll('[data-seed]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.seed === seed));
    document.getElementById('m3-light').setAttribute('aria-pressed', light);
  }
  opts.addEventListener('click', (e) => {
    const b = e.target.closest('[data-seed]');
    if (b) { seed = b.dataset.seed; wr('wtl_m3_seed', seed); }
    else if (e.target.closest('#m3-light')) { light = !light; wr('wtl_m3_light', light ? '1' : '0'); }
    else return;
    paint();
    dispatchEvent(new Event('wtl-theme'));
  });
  addEventListener('wtl-theme', paint);
  paint();
})();
