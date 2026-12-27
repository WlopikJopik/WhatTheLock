'use strict';
// Портреты героев для их тем (public/art). Использует Theme из winter.js и HeroThemes
(() => {
  const img = document.getElementById('heroart');
  const box = img.parentNode;
  img.addEventListener('load', () => box.classList.add('has-hero'));
  img.addEventListener('error', () => box.classList.remove('has-hero'));
  const art = (id) => `art/${id}.webp`;

  const WOLF_CHANCE = 0.2; // с таким шансом вместо Silver выходит волк

  function paint() {
    const hero = HeroThemes.byTheme(Theme.name);
    let src = hero ? art(hero.id) : '';
    if (hero && hero.id === 'silver' && Math.random() < WOLF_CHANCE) src = art('silver_wolf');
    if (src !== (img.getAttribute('src') || '')) {
      box.classList.remove('has-hero');
      if (src) img.src = src; else img.removeAttribute('src');
    }
  }
  // кубик бросается при запуске, выборе темы и каждом возврате на главную
  document.querySelector('.nav[data-v="home"]').addEventListener('click', paint);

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
