'use strict';
// Переключатель темы и снегопад. Список тем героев — herothemes.js
const Theme = (() => {
  const root = document.documentElement;
  const canvas = document.getElementById('snow');
  const ctx = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let flakes = [];
  let raf = 0;
  let last = 0;
  const NAMES = ['normal', 'light', 'deadlock', 'winter', 'amoled', 'space', 'dos', 'dosforest', 'custom', 'material', 'dlmm', 'vscode', 'vscodelight', 'terminal', 'terminalamber', 'claude', 'claudedark', 'nothing', 'nothingglass', 'oil', 'steam', ...HeroThemes.LIST.map((h) => h.theme)];
  // «типы»: у темы из общей сетки могут быть свои варианты (первый — сама тема)
  const TYPES = {
    normal: ['normal', 'light', 'winter', 'amoled'],
    space: ['space', 'dos', 'dosforest'],
    claude: ['claude', 'claudedark'],
    vscode: ['vscode', 'vscodelight'],
    terminal: ['terminal', 'terminalamber'],
    nothing: ['nothing', 'nothingglass'],
  };
  // эти варианты — то же оформление с другой палитрой (data-variant)
  const VARIANTS = { claudedark: 'claude', vscodelight: 'vscode', terminalamber: 'terminal' };
  const NO_GLASS = ['dos', 'dosforest', 'deadlock', 'material', 'dlmm', 'vscode', 'vscodelight', 'terminal', 'terminalamber', 'claude', 'claudedark', 'nothing', 'nothingglass', 'oil', 'steam']; // в этих темах стеклянного варианта нет (обычный космос — со стеклом можно)
  let glass = false;
  try { glass = localStorage.getItem('wtl_glass') === '1'; } catch (e) {}
  let current = 'normal';
  try { const saved = localStorage.getItem('wtl_theme'); if (NAMES.includes(saved)) current = saved; } catch (e) {}

  // сугроб: высота снега по столбикам у нижнего края; растёт от упавших снежинок
  const COL = 8;
  const DEEP = 64;
  let heap = [];
  const pile = (x, add) => {
    const i = Math.floor(x / COL);
    for (let d = -2; d <= 2; d++) {
      const j = i + d;
      if (j >= 0 && j < heap.length) heap[j] = Math.min(DEEP, heap[j] + add * (3 - Math.abs(d)) / 9);
    }
  };
  // смести снег вокруг точки x (keep — сколько оставить)
  function sweep(x, radius, keep = 0) {
    for (let j = Math.max(0, Math.floor((x - radius) / COL)); j <= Math.min(heap.length - 1, (x + radius) / COL); j++) {
      const k = 1 - Math.abs(j * COL + COL / 2 - x) / (radius + COL);
      if (heap[j] > keep && k > 0) heap[j] = Math.max(keep, heap[j] - DEEP * k * 0.6);
    }
  }
  function drawHeap() {
    ctx.globalAlpha = 0.93;
    ctx.beginPath();
    ctx.moveTo(0, innerHeight);
    heap.forEach((h, j) => ctx.lineTo(j * COL + COL / 2, innerHeight - h));
    ctx.lineTo(innerWidth, innerHeight - (heap[heap.length - 1] || 0));
    ctx.lineTo(innerWidth, innerHeight);
    ctx.fill();
  }

  function resize() {
    const k = devicePixelRatio || 1;
    canvas.width = innerWidth * k;
    canvas.height = innerHeight * k;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    heap = Array.from({ length: Math.ceil(innerWidth / COL) }, (_, j) => heap[j] ?? 4);
    const n = Math.min(170, Math.round((innerWidth * innerHeight) / 7500));
    flakes = Array.from({ length: n }, () => ({
      x: Math.random() * innerWidth, y: Math.random() * innerHeight,
      r: Math.random() ** 2 * 2.6 + 0.7, p: Math.random() * 6.28,
    }));
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.fillStyle = '#eef8ff';
    for (const f of flakes) {
      f.y += (14 + f.r * 14) * dt;
      f.p += dt * 0.9;
      f.x += Math.sin(f.p) * 12 * dt;
      const col = Math.floor(f.x / COL);
      if (f.y > innerHeight - (heap[col] || 0)) { pile(f.x, f.r * 3.5); f.y = -4; f.x = Math.random() * innerWidth; }
      ctx.globalAlpha = 0.25 + f.r / 5;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, 6.29);
      ctx.fill();
    }
    drawHeap();
    raf = requestAnimationFrame(frame);
  }

  function snow() {
    cancelAnimationFrame(raf);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (current === 'winter' && !calm.matches && !document.hidden) raf = requestAnimationFrame(frame);
  }

  const glassOn = () => glass && !NO_GLASS.includes(current);
  function paintGlass() {
    if (glassOn()) root.dataset.glass = '1'; else delete root.dataset.glass;
  }
  function setGlass(on) {
    glass = Boolean(on);
    try { localStorage.setItem('wtl_glass', glass ? '1' : '0'); } catch (e) {}
    paintGlass();
    dispatchEvent(new Event('wtl-theme'));
  }

  function set(name) {
    current = NAMES.includes(name) ? name : 'normal';
    // «DOS лес» — это DOS-тема с другим фоном: оформление общее, фон рисует FX
    // темы героев — тоже одна тема оформления («hero»), герой задаётся отдельным атрибутом
    const hero = HeroThemes.byTheme(current);
    root.dataset.theme = hero ? 'hero' : current === 'dosforest' ? 'dos' : VARIANTS[current] || current;
    if (VARIANTS[current]) root.dataset.variant = current; else delete root.dataset.variant;
    if (hero) root.dataset.hero = hero.id; else delete root.dataset.hero;
    if (current === 'dosforest') root.dataset.bg = 'forest'; else delete root.dataset.bg;
    if (current === 'custom') CustomTheme.apply(CustomTheme.load()); else CustomTheme.clear();
    try { localStorage.setItem('wtl_theme', current); } catch (e) {}
    paintGlass();
    const family = Object.keys(TYPES).find((k) => TYPES[k].includes(current)) || '';
    const types = document.getElementById('ttypes');
    if (types) {
      types.hidden = !family;
      types.querySelectorAll('[data-types]').forEach((g) => { g.hidden = g.dataset.types !== family; });
    }
    document.querySelectorAll('[data-theme-btn]').forEach((b) => {
      // карточка в общей сетке горит для всей семьи, а в «Типах» — только выбранный тип
      const on = b.closest('#tgrid') && TYPES[b.dataset.themeBtn] ? family === b.dataset.themeBtn : b.dataset.themeBtn === current;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
    });
    snow();
    dispatchEvent(new Event('wtl-theme'));
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-theme-btn]');
    if (!b) return;
    // плавная смена: старый вид растворяется в новом
    if (document.startViewTransition && !calm.matches) document.startViewTransition(() => set(b.dataset.themeBtn));
    else set(b.dataset.themeBtn);
  });
  addEventListener('pointermove', (e) => {
    if (current !== 'winter') return;
    if (e.clientY > innerHeight - (heap[Math.floor(e.clientX / COL)] || 0) - 16) sweep(e.clientX, 34);
  });
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', snow);
  calm.addEventListener('change', snow);
  resize();
  set(current);
  return { get name() { return current; }, set, sweep, depth: (x) => heap[Math.floor(x / COL)] || 0, setGlass, get glass() { return glass; }, glassAllowed: () => !NO_GLASS.includes(current), NAMES };
})();
