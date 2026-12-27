'use strict';
// Темы героев: один список на интерфейс и сервер. Цвета оформления лежат в herothemes.css,
// здесь — имя, цвета эквалайзера (верх, середина, низ, свечение) и название песни.
const HeroThemes = (() => {
  const PREFIX = 'hero-';
  const LIST = [
    { id: 'shiv', name: 'Shiv', eq: ['#ffe3e3', '#ff4d5e', '#7a0f1d', '#ff2e44'] },
    { id: 'drifter', name: 'Drifter', eq: ['#ffd9cf', '#d9462f', '#4a0d0a', '#ff5a36'] },
    { id: 'seven', name: 'Seven', eq: ['#fffbe0', '#ffd60a', '#a87b00', '#ffe347'] },
    { id: 'graves', name: 'Graves', eq: ['#eafff0', '#6ee7a0', '#1d6b52', '#7dffb0'] },
    { id: 'silver', name: 'Silver', eq: ['#ffffff', '#c4d0e8', '#5b6890', '#dce6ff'] },
    { id: 'venator', name: 'Venator', eq: ['#fff6d8', '#e8bc55', '#8a5a14', '#ffd873'] },
    { id: 'victor', name: 'Victor', eq: ['#f7ffd6', '#b6e33a', '#3f6b12', '#cbff4d'] },
    { id: 'vindicta', name: 'Vindicta', eq: ['#f1e6ff', '#b07cff', '#2f8fae', '#a96bff'] },
    { id: 'rem', name: 'Rem', eq: ['#fff0d6', '#f5b971', '#7b8cde', '#f5b971'] },
  ].map((h) => ({ ...h, theme: PREFIX + h.id, file: h.id + '.opus', track: h.name + '’s Theme' }));

  // 'hero-shiv' → запись героя; для обычных тем — null
  const byTheme = (theme) => LIST.find((h) => h.theme === theme) || null;

  const api = { LIST, byTheme };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})();
