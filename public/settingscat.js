'use strict';
// Категории настроек: показываем панели только выбранной. Панель без data-cat считается «Приложением».
(() => {
  const page = document.querySelector('#v-settings .page');
  const bar = document.getElementById('set-cats');
  const input = document.querySelector('#set-q input');
  const none = document.getElementById('set-none');
  let cur = 'look';
  function paint() {
    const q = input.value.trim().toLowerCase();
    let hits = 0;
    for (const p of page.querySelectorAll(':scope > .panel')) {
      // при поиске категории не важны: показываем всё, где встретился запрос
      const found = Boolean(q) && p.textContent.toLowerCase().includes(q);
      p.classList.toggle('found', found);
      p.classList.toggle('cat-off', q ? !found : (p.dataset.cat || 'app') !== cur);
      if (found) hits++;
    }
    none.hidden = !q || hits > 0;
    bar.classList.toggle('searching', Boolean(q));
    for (const b of bar.children) {
      b.classList.toggle('on', b.dataset.c === cur);
      b.setAttribute('aria-selected', b.dataset.c === cur);
    }
  }
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-c]');
    if (b) { cur = b.dataset.c; input.value = ''; paint(); }
  });
  input.addEventListener('input', paint);
  // панели, добавленные позже другими модулями, тоже раскладываем
  new MutationObserver(paint).observe(page, { childList: true });
  paint();
})();
