'use strict';
// Портреты героев для их тем (public/art). Использует Theme из winter.js и HeroThemes
(() => {
  const img = document.getElementById('heroart');
  const box = img.parentNode;
  img.addEventListener('load', () => box.classList.add('has-hero'));
  img.addEventListener('error', () => box.classList.remove('has-hero'));
  const art = (id) => `art/${id}.webp`;

  // тычки по портрету: gloat → card → critical; состояние живёт до перезапуска
  const TAPS = { card: 5, critical: 10 };
  const taps = {};
  const WOLF_CHANCE = 0.2; // с таким шансом вместо Silver выходит волк

  let form = ''; // Silver или волк

  function paint(reroll) {
    const hero = HeroThemes.byTheme(Theme.name);
    let src = '';
    if (hero) {
      if (hero.id === 'silver' && (reroll || !form)) form = Math.random() < WOLF_CHANCE ? 'silver_wolf' : 'silver';
      const id = hero.id === 'silver' ? form : hero.id;
      const n = taps[hero.id] || 0;
      src = art(n >= TAPS.critical ? `${id}_critical` : n >= TAPS.card ? `${id}_card` : id);
    }
    if (src !== (img.getAttribute('src') || '')) {
      box.classList.remove('has-hero');
      if (src) img.src = src; else img.removeAttribute('src');
    }
  }
  // кубик бросается при запуске, выборе темы и каждом возврате на главную
  document.querySelector('.nav[data-v="home"]').addEventListener('click', () => paint(true));
  img.addEventListener('click', () => {
    const hero = HeroThemes.byTheme(Theme.name);
    if (!hero) return;
    taps[hero.id] = (taps[hero.id] || 0) + 1;
    img.classList.remove('tap');
    void img.offsetWidth;
    img.classList.add('tap');
    paint(false);
    if (taps[hero.id] === TAPS.critical) dispatchEvent(new Event('wtl-offend'));
  });

  for (const h of HeroThemes.LIST) {
    const sw = document.querySelector(`[data-theme-btn="${h.theme}"] .hsw`);
    if (!sw) continue;
    const pic = document.createElement('img');
    pic.alt = '';
    pic.onerror = () => pic.remove();
    pic.src = art(h.id);
    sw.append(pic);
  }
  addEventListener('wtl-theme', () => paint(true));
  paint(true);
})();
