'use strict';
// Фон из игры (круг с гексаграммой): темы героев. Видео на чёрном,
// накладывается «экраном», так что видны только линии; в темах героев они в цвет героя.
(() => {
  const box = document.getElementById('rings');
  const vid = box.firstElementChild;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  function sync() {
    const on = Boolean(HeroThemes.byTheme(Theme.name));
    box.hidden = !on;
    if (!on) { vid.pause(); return; }
    // в самом видео 2 с вперёд и 2 с назад: вдвое медленнее движение выглядит спокойнее
    if (!vid.getAttribute('src')) { vid.src = 'rings.webm'; vid.defaultPlaybackRate = 0.5; vid.playbackRate = 0.5; }
    if (calm.matches || document.hidden) vid.pause();
    else { const p = vid.play(); if (p && p.catch) p.catch(() => {}); }
  }
  addEventListener('wtl-theme', sync);
  document.addEventListener('visibilitychange', sync);
  calm.addEventListener('change', sync);
  sync();
})();
