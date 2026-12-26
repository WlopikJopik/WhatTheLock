'use strict';
// Портреты героев для их тем: картинки берутся из того же списка героев, что и остальной интерфейс
// (deadlock-api.com), в репозитории не лежат. Нет сети — остаются обычный значок и цветные карточки.
// Использует S из app.js, Theme из winter.js, HeroThemes
(() => {
  const img = document.getElementById('heroart');
  const box = img.parentNode;
  const find = (name) => (S.heroes.find((h) => h.name === name) || {}).image || '';
  img.addEventListener('load', () => box.classList.add('has-hero'));
  img.addEventListener('error', () => box.classList.remove('has-hero'));

  function paint() {
    const hero = HeroThemes.byTheme(Theme.name);
    const src = hero ? find(hero.name) : '';
    if (src !== (img.getAttribute('src') || '')) {
      box.classList.remove('has-hero');
      if (src) img.src = src; else img.removeAttribute('src');
    }
    for (const h of HeroThemes.LIST) {
      const sw = document.querySelector(`[data-theme-btn="${h.theme}"] .hsw`);
      const url = find(h.name);
      if (!sw || !url || sw.querySelector('img')) continue;
      const pic = document.createElement('img');
      pic.alt = '';
      pic.onerror = () => pic.remove();
      pic.src = url;
      sw.append(pic);
    }
  }

  addEventListener('wtl-theme', paint);
  addEventListener('wtl-heroes', paint);
  paint();
})();
