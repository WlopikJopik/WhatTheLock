'use strict';
// Дрём: крутящиеся звёзды на его теме
(() => {
  // ── звёзды: [слева %, сверху %, размер px]; портрет посередине не закрываем ──
  const STARS = {
    c1: [[6, 8, 16], [17, 22, 10], [84, 30, 14], [92, 12, 11], [9, 44, 9], [90, 52, 17], [14, 63, 13], [80, 68, 10]],
    c2: [[8, 7, 19], [25, 19, 16], [38, 4, 11], [68, 8, 19], [90, 4, 11], [82, 19, 16], [12, 36, 11], [86, 37, 13], [22, 49, 15], [92, 50, 17], [10, 74, 9], [88, 72, 10]],
  };
  for (const [card, list] of Object.entries(STARS)) {
    const layer = document.createElement('div');
    layer.className = 'rem-stars';
    layer.setAttribute('aria-hidden', 'true');
    list.forEach(([x, y, s], i) => {
      const star = document.createElement('i');
      star.style.cssText = `left:${x}%;top:${y}%;width:${s}px;height:${s}px;animation-duration:${9 + (i % 5) * 2.5}s,${3 + (i % 4)}s;animation-delay:-${i}s,-${i * 0.7}s;animation-direction:${i % 2 ? 'reverse' : 'normal'},alternate`;
      layer.append(star);
    });
    document.querySelector('#v-home .card.' + card).prepend(layer);
  }

})();
