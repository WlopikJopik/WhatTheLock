'use strict';
// Портреты героев для их тем (public/art). Использует Theme из winter.js и HeroThemes
(() => {
  const img = document.getElementById('heroart');
  const box = img.parentNode;
  img.addEventListener('load', () => box.classList.add('has-hero'));
  img.addEventListener('error', () => box.classList.remove('has-hero'));
  const art = (id) => `art/${id}.webp`;

  function paint() {
    const hero = HeroThemes.byTheme(Theme.name);
    const src = hero ? art(hero.id) : '';
    if (src !== (img.getAttribute('src') || '')) {
      box.classList.remove('has-hero');
      if (src) img.src = src; else img.removeAttribute('src');
    }
  }
  // у Silver под курсором показывается волчья форма
  img.addEventListener('mouseenter', () => { if (img.getAttribute('src') === art('silver')) img.src = art('silver_wolf'); });
  img.addEventListener('mouseleave', () => { if (img.getAttribute('src') === art('silver_wolf')) img.src = art('silver'); });

  for (const h of HeroThemes.LIST) {
    const sw = document.querySelector(`[data-theme-btn="${h.theme}"] .hsw`);
    if (!sw) continue;
    const pic = document.createElement('img');
    pic.alt = '';
    pic.onerror = () => pic.remove();
    pic.src = art(h.id);
    sw.append(pic);
  }
  addEventListener('wtl-theme', paint);
  paint();
})();
