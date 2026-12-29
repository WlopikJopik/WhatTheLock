'use strict';
// WTL Companions: гуляют по низу лаунчера, радуются встрече или бодаются,
// удивляются смене темы и вкладки, их можно погладить. Использует $, t, Theme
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

  const enabled = () => { const v = rd('wtl_helpers'); return v === null ? Theme.name === 'hero-rem' : v === '1'; };
  let crew = [];
  let raf = 0;
  let last = 0;

  function say(h, emoji) {
    h.emo.textContent = emoji;
    h.emo.classList.remove('on');
    void h.emo.offsetWidth; // перезапуск анимации
    h.emo.classList.add('on');
  }
  function act(h, cls, ms) {
    h.el.classList.remove('jump', 'oof');
    void h.el.offsetWidth;
    h.el.classList.add(cls);
    clearTimeout(h.timer);
    h.timer = setTimeout(() => h.el.classList.remove(cls), ms);
  }

  function spawn() {
    box.textContent = '';
    const pic = rd('wtl_helper_pic') || 'art/helper.webp';
    crew = Array.from({ length: 4 }, (_, i) => {
      const el = document.createElement('div');
      el.className = 'helper';
      el.innerHTML = '<div class="flip"><span class="body"><img alt="" draggable="false"></span></div><b></b>';
      const body = el.querySelector('.body');
      body.style.animationDelay = `-${i * 0.23}s`;
      el.querySelector('img').src = pic;
      box.append(el);
      const h = { el, flip: el.firstChild, emo: el.querySelector('b'), x: Math.random() * Math.max(1, box.clientWidth - 48), dir: Math.random() < 0.5 ? -1 : 1, speed: 18 + Math.random() * 26, rest: 0, cool: 0, strokes: 0 };
      // гладить: поводить мышкой или пальцем по спутнику
      body.addEventListener('pointermove', () => {
        h.rest = Math.max(h.rest, 1.2);
        if (++h.strokes < 6) return;
        h.strokes = 0;
        act(h, 'petted', 900);
        say(h, pick(['♥️', '♥️', '😊']));
      });
      body.addEventListener('pointerdown', () => { h.rest = 1.5; act(h, 'petted', 900); say(h, '♥️'); });
      body.addEventListener('pointerleave', () => { h.strokes = 0; });
      return h;
    });
  }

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

  function step(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    const max = Math.max(0, box.clientWidth - 48);
    for (const h of crew) {
      h.cool -= dt;
      if (h.rest > 0) h.rest -= dt;
      else {
        h.x += h.dir * h.speed * dt;
        if (h.x <= 0 || h.x >= max) { h.x = Math.min(max, Math.max(0, h.x)); h.dir = -h.dir; }
        const r = Math.random();
        if (r < dt * 0.1) h.rest = 1 + Math.random() * 3; // присел отдохнуть
        else if (r < dt * 0.18) h.dir = -h.dir;
      }
      h.el.classList.toggle('rest', h.rest > 0);
      h.el.style.transform = `translateX(${h.x}px)`;
      h.flip.style.transform = `scaleX(${h.dir})`;
    }
    for (let i = 0; i < crew.length; i++) {
      for (let j = i + 1; j < crew.length; j++) {
        const a = crew[i];
        const b = crew[j];
        if (a.cool <= 0 && b.cool <= 0 && Math.abs(a.x - b.x) < 30) meet(a, b);
      }
    }
    raf = requestAnimationFrame(step);
  }

  function run() {
    cancelAnimationFrame(raf);
    const on = enabled();
    $('#sw-helpers').setAttribute('aria-pressed', on);
    box.hidden = !on;
    if (!on) return;
    if (!crew.length) spawn();
    last = performance.now();
    step(last);
    if (calm.matches || document.hidden) cancelAnimationFrame(raf);
  }
  const wow = () => { if (!box.hidden) for (const h of crew) { h.rest = 0.8; say(h, pick(WOW)); } };

  $('#sw-helpers').addEventListener('click', () => { wr('wtl_helpers', enabled() ? '0' : '1'); run(); });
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
      crew = [];
      run();
    };
    r.readAsDataURL(file);
  });
  $('#lh-pick').addEventListener('click', () => $('#lh-file').click());
  $('#lh-reset').addEventListener('click', () => {
    try { localStorage.removeItem('wtl_helper_pic'); } catch (e) {}
    crew = [];
    run();
  });
  addEventListener('wtl-theme', () => { run(); wow(); });
  document.querySelectorAll('.nav').forEach((n) => n.addEventListener('click', wow));
  document.addEventListener('visibilitychange', run);
  calm.addEventListener('change', run);
  run();
})();
