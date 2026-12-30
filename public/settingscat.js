'use strict';
// Категории настроек: показываем панели только выбранной. Панель без data-cat считается «Приложением».
(() => {
  const page = document.querySelector('#v-settings .page');
  const bar = document.getElementById('set-cats');
  let cur = 'look';
  function paint() {
    for (const p of page.querySelectorAll(':scope > .panel')) p.classList.toggle('cat-off', (p.dataset.cat || 'app') !== cur);
    for (const b of bar.children) {
      b.classList.toggle('on', b.dataset.c === cur);
      b.setAttribute('aria-selected', b.dataset.c === cur);
    }
  }
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-c]');
    if (b) { cur = b.dataset.c; paint(); }
  });
  // панели, добавленные позже другими модулями, тоже раскладываем
  new MutationObserver(paint).observe(page, { childList: true });
  paint();
})();
