'use strict';
// Фон из игры (круг с гексаграммой): тема «Deadlock» и темы героев. Видео на чёрном,
// накладывается «экраном», так что видны только линии; в темах героев они в цвет героя.
(() => {
  const box = document.getElementById('rings');
  const vid = box.firstElementChild;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  function sync() {
    const on = Theme.name === 'deadlock' || Boolean(HeroThemes.byTheme(Theme.name));
    box.hidden = !on;
    if (!on) { vid.pause(); return; }
    if (!vid.getAttribute('src')) vid.src = 'rings.webm';
    if (calm.matches || document.hidden) vid.pause();
    else { const p = vid.play(); if (p && p.catch) p.catch(() => {}); }
  }
  addEventListener('wtl-theme', sync);
  document.addEventListener('visibilitychange', sync);
  calm.addEventListener('change', sync);
  sync();
})();
