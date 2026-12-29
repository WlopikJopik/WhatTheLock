'use strict';
// Ремчики: гуляют по лаунчеру, дружат и бодаются, их можно гладить, таскать и кормить душами (Q),
// а ещё они разгребают снег и могут обидеться до перезапуска. Использует $, t, Theme
(() => {
  const rd = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const wr = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const box = document.createElement('div');
  box.id = 'helpers';
  box.setAttribute('aria-hidden', 'true');
  document.querySelector('.win').append(box);

  // 🫪 есть не во всех системных шрифтах: берём, только если рисуется не «квадратиком»
  const drawn = (ch) => {
    const c = document.createElement('canvas');
    c.width = c.height = 20;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.font = '16px sans-serif';
    g.textBaseline = 'top';
    g.fillText(ch, 0, 0);
    return c.toDataURL();
  };
  const WOW = drawn('🫪') !== drawn('\u{10FFFD}') ? ['😯', '🫪'] : ['😯'];
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  const SIZE = 48;
  const BALL = 40;
  const G = 1500; // падение, px/с²
  const enabled = () => { const v = rd('wtl_helpers'); return v === null ? Theme.name === 'hero-rem' : v === '1'; };
  const count = () => Math.min(12, Math.max(1, Number(rd('wtl_helpers_n')) || 4));
  let crew = [];
  let souls = [];
  let gone = false; // обиделись — до перезапуска
  let raf = 0;
  let last = 0;
  const mouse = { x: null, y: null };

  // координаты внутри окна (с учётом масштаба интерфейса)
  function local(e) {
    const r = box.getBoundingClientRect();
    const k = r.width / box.clientWidth || 1;
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
  }
  const client = (x) => { const r = box.getBoundingClientRect(); return r.left + x * (r.width / box.clientWidth || 1); };
  const floor = (size) => box.clientHeight - size - 2;
  function leftEdge() { // боковое меню слева не загораживаем
    const side = document.querySelector('.side');
    const r = side && side.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    return r && r.left - b.left < 10 && r.height > r.width ? Math.min(100, r.width) : 0;
  }

  function say(h, emoji) {
    h.emo.textContent = emoji;
    h.emo.classList.remove('on');
    void h.emo.offsetWidth; // перезапуск анимации
    h.emo.classList.add('on');
  }
  function act(h, cls, ms) {
    h.el.classList.remove('jump', 'oof', 'petted');
    void h.el.offsetWidth;
    h.el.classList.add(cls);
    clearTimeout(h.timer);
    h.timer = setTimeout(() => h.el.classList.remove(cls), ms);
  }

  // перетаскивание с броском; tap — щелчок без движения
  function draggable(el, o, tap, drop) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      const p = local(e);
      o.grab = { dx: p.x - o.x, dy: p.y - o.y, sx: p.x, sy: p.y, px: p.x, py: p.y, t: e.timeStamp, moved: false };
      o.vx = o.vy = 0;
    });
    el.addEventListener('pointermove', (e) => {
      const g = o.grab;
      if (!g) return;
      const p = local(e);
      const dt = Math.max(0.008, (e.timeStamp - g.t) / 1000);
      if (Math.hypot(p.x - g.sx, p.y - g.sy) > 5) g.moved = true;
      if (!g.moved) return;
      o.vx = Math.max(-900, Math.min(900, (p.x - g.px) / dt));
      o.vy = Math.max(-900, Math.min(900, (p.y - g.py) / dt));
      Object.assign(g, { px: p.x, py: p.y, t: e.timeStamp });
      o.x = p.x - g.dx;
      o.y = p.y - g.dy;
    });
    const up = () => {
      const g = o.grab;
      if (!g) return;
      o.grab = null;
      if (!g.moved) { if (tap) tap(); } else if (drop) drop();
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  function addHelper(i) {
    const el = document.createElement('div');
    el.className = 'helper';
    el.innerHTML = '<div class="flip"><span class="body"><img alt="" draggable="false"></span></div><b></b><i class="count"></i><img class="snack" src="art/snack.webp" alt="">';
    const body = el.querySelector('.body');
    body.style.animationDelay = `-${i * 0.23}s`;
    body.firstChild.src = rd('wtl_helper_pic') || 'art/helper.webp';
    box.append(el);
    const h = { el, flip: el.firstChild, emo: el.querySelector('b'), tag: el.querySelector('.count'), x: leftEdge() + Math.random() * Math.max(1, box.clientWidth - leftEdge() - SIZE), y: floor(SIZE), vx: 0, vy: 0, dir: Math.random() < 0.5 ? -1 : 1, speed: 18 + Math.random() * 26, rest: 0, cool: 0, strokes: 0, eaten: 0, eating: 0, grab: null };
    // гладить: поводить мышкой по ремчику или щёлкнуть
    body.addEventListener('pointermove', () => {
      if (h.grab) return;
      h.rest = Math.max(h.rest, 1.2);
      if (++h.strokes < 6) return;
      h.strokes = 0;
      act(h, 'petted', 900);
      say(h, pick(['♥️', '♥️', '😊']));
    });
    body.addEventListener('pointerleave', () => { h.strokes = 0; });
    draggable(body, h, () => { h.rest = 1.5; act(h, 'petted', 900); say(h, '♥️'); }, () => say(h, pick(WOW)));
    return h;
  }

  function fill() {
    while (crew.length > count()) crew.pop().el.remove();
    while (crew.length < count()) crew.push(addHelper(crew.length));
  }
  function respawn() {
    for (const h of crew) h.el.remove();
    crew = [];
  }

  function spawnSoul() {
    if (souls.length >= 8) souls.shift().el.remove();
    const el = document.createElement('img');
    el.className = 'soul';
    el.src = 'art/soul.webp';
    el.alt = '';
    el.draggable = false;
    box.append(el);
    const inside = mouse.x !== null;
    const s = { el, x: (inside ? mouse.x : box.clientWidth / 2) - BALL / 2, y: (inside ? mouse.y : 80) - BALL / 2, vx: (Math.random() - 0.5) * 260, vy: -120, rot: 0, grab: null };
    draggable(el, s);
    souls.push(s);
  }

  function eat(h, s) {
    s.el.remove();
    souls = souls.filter((x) => x !== s);
    h.eating = 2.4;
    h.el.classList.add('eating');
  }
  function fed(h) {
    h.el.classList.remove('eating');
    h.eaten++;
    h.tag.innerHTML = `${h.eaten} <img src="art/soulicon.webp" alt="">`;
    h.el.classList.add('fed');
    act(h, 'jump', 900);
    say(h, '♥️');
  }
  const size = (h) => 1 + Math.min(h.eaten, 10) * 0.09;

  function meet(a, b) {
    a.cool = b.cool = 4;
    if (Math.random() < 0.5) {
      for (const h of [a, b]) { h.rest = 1.1; act(h, 'jump', 900); say(h, '♥️'); }
      return;
    }
    const [l, r] = a.x <= b.x ? [a, b] : [b, a];
    l.dir = -1;
    r.dir = 1;
    for (const h of [l, r]) { h.rest = 0.5; act(h, 'oof', 500); say(h, '💫'); }
  }

  function moveSoul(s, dt) {
    const max = box.clientWidth - BALL;
    if (!s.grab) {
      s.vy += G * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.x < 0 || s.x > max) { s.x = Math.min(max, Math.max(0, s.x)); s.vx *= -0.7; }
      if (s.y < 0) { s.y = 0; s.vy *= -0.5; }
      if (s.y > floor(BALL)) {
        s.y = floor(BALL);
        s.vy = s.vy > 90 ? -s.vy * 0.55 : 0;
        s.vx *= Math.max(0, 1 - 1.6 * dt);
        Theme.sweep(client(s.x + BALL / 2), 26, 3);
      }
    }
    s.rot += (s.vx * dt) / (BALL / 2);
    s.el.style.transform = `translate(${s.x}px, ${s.y}px) rotate(${s.rot}rad)`;
  }

  function moveHelper(h, dt, min, max) {
    h.cool -= dt;
    const ground = floor(SIZE);
    if (h.grab) {
      // в руке
    } else if (h.y < ground - 0.5 || h.vy < 0) { // падает после броска
      h.vy += G * dt;
      h.x += h.vx * dt;
      h.y = Math.min(ground, h.y + h.vy * dt);
      if (h.y >= ground) { h.vy = h.vx = 0; act(h, 'oof', 500); }
    } else {
      h.y = ground;
      h.vy = 0;
      const food = souls.filter((s) => !s.grab && s.y > floor(BALL) - 30);
      const meal = food.sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0];
      if (gone) {
        h.x += h.dir * 130 * dt;
      } else if (h.eating > 0) {
        h.eating -= dt;
        if (h.eating <= 0) fed(h);
      } else if (meal) { // бежит к душе
        h.rest = 0;
        h.dir = meal.x + BALL / 2 > h.x + SIZE / 2 ? 1 : -1;
        h.x += h.dir * h.speed * 3 * dt;
      } else if (h.rest > 0) h.rest -= dt;
      else if (!calm.matches) {
        h.x += h.dir * h.speed * dt;
        const r = Math.random();
        if (r < dt * 0.1) h.rest = 1 + Math.random() * 3; // присел отдохнуть
        else if (r < dt * 0.18) h.dir = -h.dir;
      }
      if (h.x >= min - 2 && h.x <= max + 2) Theme.sweep(client(h.x + SIZE / 2), 30, 3);
    }
    if (!gone) {
      if (h.x <= min) { h.x = min; h.dir = 1; h.vx = Math.abs(h.vx) * 0.6; }
      if (h.x >= max) { h.x = max; h.dir = -1; h.vx = -Math.abs(h.vx) * 0.6; }
    }
    if (h.y < 0) { h.y = 0; h.vy = 0; }
    // душу можно и поднести прямо ко рту
    if (!gone && h.eating <= 0) {
      const s = souls.find((x) => Math.hypot(x.x + BALL / 2 - h.x - SIZE / 2, x.y + BALL / 2 - h.y - SIZE / 2) < 30 * size(h));
      if (s) eat(h, s);
    }
    h.el.classList.toggle('rest', h.rest > 0);
    h.el.classList.toggle('held', Boolean(h.grab));
    h.el.style.transform = `translate(${h.x}px, ${h.y}px)`;
    h.el.style.setProperty('--size', size(h));
    h.flip.style.transform = `scale(${h.dir * size(h)}, ${size(h)})`;
  }

  function step(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    const min = leftEdge();
    const max = Math.max(min, box.clientWidth - SIZE);
    for (const s of souls) moveSoul(s, dt);
    for (const h of crew) moveHelper(h, dt, min, max);
    for (let i = 0; i < crew.length; i++) {
      for (let j = i + 1; j < crew.length; j++) {
        const a = crew[i];
        const b = crew[j];
        if (!gone && !a.grab && !b.grab && a.cool <= 0 && b.cool <= 0 && Math.abs(a.x - b.x) < 30 && Math.abs(a.y - b.y) < 10) meet(a, b);
      }
    }
    if (gone) { // ушли за край — их больше нет
      crew = crew.filter((h) => {
        const out = h.x < -80 || h.x > box.clientWidth + 30;
        if (out) h.el.remove();
        return !out;
      });
      if (!crew.length) { box.hidden = true; return; }
    }
    raf = requestAnimationFrame(step);
  }

  function run() {
    cancelAnimationFrame(raf);
    const on = enabled();
    $('#sw-helpers').setAttribute('aria-pressed', on && !gone);
    $('#lh-n').value = count();
    $('#lh-nout').textContent = count();
    if (gone) { $('#lh-msg').textContent = t('lhGone'); if (crew.length) { last = performance.now(); raf = requestAnimationFrame(step); } return; }
    box.hidden = !on;
    if (!on) return;
    fill();
    last = performance.now();
    if (!document.hidden) raf = requestAnimationFrame(step);
  }
  const wow = () => { if (!box.hidden && !gone) for (const h of crew) { h.rest = 0.8; say(h, pick(WOW)); } };

  function offend() {
    if (gone) return;
    gone = true;
    for (const s of souls) s.el.remove();
    souls = [];
    for (const h of crew) {
      h.grab = null;
      h.eating = 0;
      h.rest = 0;
      h.el.classList.remove('eating');
      h.dir = h.x + SIZE / 2 < box.clientWidth / 2 ? -1 : 1;
      say(h, '😠');
    }
    run();
  }

  $('#sw-helpers').addEventListener('click', () => { if (gone) return; wr('wtl_helpers', enabled() ? '0' : '1'); run(); });
  $('#lh-n').addEventListener('input', (e) => { wr('wtl_helpers_n', e.target.value); run(); });
  $('#lh-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const fail = () => { $('#lh-msg').textContent = t('lhBig'); };
    if (file.size > 1048576 || !file.type.startsWith('image/')) return fail();
    const r = new FileReader();
    r.onload = () => {
      if (!wr('wtl_helper_pic', r.result)) return fail();
      $('#lh-msg').textContent = '';
      wr('wtl_helpers', '1');
      respawn();
      run();
    };
    r.readAsDataURL(file);
  });
  $('#lh-pick').addEventListener('click', () => $('#lh-file').click());
  $('#lh-reset').addEventListener('click', () => {
    try { localStorage.removeItem('wtl_helper_pic'); } catch (e) {}
    respawn();
    run();
  });
  addEventListener('pointermove', (e) => { Object.assign(mouse, local(e)); });
  // Q (в русской раскладке — та же клавиша) — заспавнить душу; в полях ввода не мешаем
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyQ' || e.repeat || e.ctrlKey || e.altKey || e.metaKey || gone || box.hidden) return;
    const field = e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]');
    // поиск героя на главной всегда в фокусе: пока он пуст, Q — это душа (героев на Q нет)
    if (field && !(field.id === 'hero' && !field.value)) return;
    e.preventDefault();
    spawnSoul();
  });
  addEventListener('wtl-offend', offend);
  addEventListener('wtl-theme', () => { run(); wow(); });
  document.querySelectorAll('.nav').forEach((n) => n.addEventListener('click', wow));
  document.addEventListener('visibilitychange', run);
  run();
})();
