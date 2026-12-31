'use strict';
// Музыка (песни из папки пользователя; встроенный плейлист ставится по клику на замок) и замок из палочек.
// Анализатор стоит ДО регулятора громкости: замок реагирует даже при громкости 0.
const Music = (() => {
  const canvas = document.getElementById('lock');
  const g = canvas.getContext('2d');
  const nameEl = document.getElementById('m-name');
  const COLS = 27;
  const levels = new Float32Array(COLS);
  let ac, analyser, gain, data, audio, fileName = '', t = (k) => k;
  let tracks = [], track = 0, picked = false, request = 0;
  let playing = true;
  let volume = 0;
  let loopOne = false;   // «зациклить» текущую песню
  let bgMusic = false;   // не ставить на паузу, когда окно свёрнуто
  let eqView = 'lock';   // 'lock' — замок, 'bars' — обычные палочки
  const BARS = 44;
  const barLv = new Float32Array(BARS);
  try { loopOne = localStorage.getItem('wtl_loop') === '1'; bgMusic = localStorage.getItem('wtl_bgmusic') === '1'; eqView = localStorage.getItem('wtl_eqview') === 'bars' ? 'bars' : 'lock'; } catch (e) {}
  try { volume = Math.min(100, Math.max(0, Number(localStorage.getItem('wtl_volume')) || 0)); } catch (e) {}

  function ensureAudio() {
    if (ac) return true;
    const AC = window.AudioContext;
    if (!AC) return false;
    ac = new AC();
    analyser = ac.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.6;
    data = new Uint8Array(analyser.frequencyBinCount);
    gain = ac.createGain();
    analyser.connect(gain).connect(ac.destination);
    applyVolume();
    return true;
  }

  // квадратичная шкала: ползунок ощущается равномернее
  function applyVolume() {
    if (gain) gain.gain.setTargetAtTime((volume / 100) ** 2, ac.currentTime, 0.03);
  }
  function setVolume(v) {
    volume = Number(v);
    try { localStorage.setItem('wtl_volume', volume); } catch (e) {}
    document.querySelectorAll('[data-vol]').forEach((el) => { el.value = volume; });
    document.querySelectorAll('[data-volout]').forEach((el) => { el.textContent = volume + '%'; });
    applyVolume();
  }

  function sync() {
    const hidden = document.hidden && !bgMusic;
    if (ac) {
      if (playing && !hidden) ac.resume(); else ac.suspend();
    }
    if (audio) {
      if (playing && !hidden) audio.play().catch(() => {}); else audio.pause();
    }
    paintControls();
    document.getElementById('m-play').innerHTML = playing && hasMusic()
      ? '<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><path d="M2 1h3v10H2zM7 1h3v10H7z"/></svg>'
      : '<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><path d="M2.5 1l8 5-8 5z"/></svg>';
  }
  function hasMusic() { return Boolean(audio && audio.src); }

  // кнопки «назад / дальше / зациклить»
  function paintControls() {
    const many = tracks.length > 1 && !picked;
    for (const id of ['m-prev', 'm-next']) {
      const b = document.getElementById(id);
      if (b) { b.disabled = !many; b.style.opacity = many ? '' : '.4'; }
    }
    const lp = document.getElementById('m-loop');
    if (lp) {
      lp.setAttribute('aria-pressed', loopOne);
      lp.classList.toggle('on', loopOne);
      const one = document.getElementById('m-loop1');
      if (one) one.setAttribute('visibility', loopOne ? 'visible' : 'hidden');
    }
  }
  function next() { if (tracks.length > 1 && !picked) play(track + 1); }
  // в первые секунды «назад» — предыдущая песня, позже — начало текущей
  function prev() {
    if (!tracks.length || picked || !audio) return;
    if (audio.currentTime > 3 || tracks.length < 2) { audio.currentTime = 0; return; }
    play(track - 1);
  }
  function toggleLoop() {
    loopOne = !loopOne;
    try { localStorage.setItem('wtl_loop', loopOne ? '1' : '0'); } catch (e) {}
    if (audio && !picked) audio.loop = tracks.length === 1 || loopOne;
    paintControls();
  }
  function setBg(on) {
    bgMusic = Boolean(on);
    try { localStorage.setItem('wtl_bgmusic', bgMusic ? '1' : '0'); } catch (e) {}
    if (window.wtlWindow && wtlWindow.setBgMusic) wtlWindow.setBgMusic(bgMusic);
    sync();
  }
  function setView(v) {
    eqView = v === 'bars' ? 'bars' : 'lock';
    try { localStorage.setItem('wtl_eqview', eqView); } catch (e) {}
  }
  function toggle() {
    if (!hasMusic()) return offer(); // песен нет: предлагаем встроенные
    playing = !playing; ensureAudio(); sync();
  }

  function label() {
    nameEl.textContent = fileName ? Tracks.info(fileName).title : t('noTrack');
    nameEl.title = nameEl.textContent;
  }

  function player() {
    if (audio) return true;
    if (!ensureAudio()) return false;
    audio = new Audio();
    audio.addEventListener('ended', () => play(track + 1));
    ac.createMediaElementSource(audio).connect(analyser);
    return true;
  }

  // песни из папки играют по кругу
  function play(n) {
    if (!player()) return;
    track = ((n % tracks.length) + tracks.length) % tracks.length;
    fileName = tracks[track].name;
    audio.loop = tracks.length === 1 || loopOne;
    audio.src = tracks[track].url;
    label();
    cover(tracks[track]);
    mediaSession();
    sync();
    if (volume && playing) announce(tracks[track]);
  }

  function announce(tr) {
    const q = new URLSearchParams((tr.url || '').split('?')[1] || '');
    dispatchEvent(new CustomEvent('wtl-track', { detail: { name: tr.name, hero: Boolean(HeroThemes.byTheme(q.get('theme'))), cover: '' } }));
  }

  // обложка рядом с названием и в системной плашке
  function cover(tr) {
    const img = document.getElementById('m-cover');
    const q = new URLSearchParams((tr && tr.url || '').split('?')[1] || '');
    img.hidden = true;
    img.onload = () => { img.hidden = false; mediaSession(img.src); };
    img.onerror = () => { img.hidden = true; };
    if (q.get('name')) img.src = '/api/cover?' + q; else img.removeAttribute('src');
  }

  // системные медиа-клавиши и плашка в Windows
  function mediaSession(art) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: Tracks.info(fileName).title, artist: 'WhatTheLock', ...(art && { artwork: [{ src: art }] }) });
      navigator.mediaSession.setActionHandler('previoustrack', prev);
      navigator.mediaSession.setActionHandler('nexttrack', next);
    } catch (e) {}
  }

  // свои песни из папки заменяют встроенные
  async function loadFolder() {
    const id = ++request;
    let list = [];
    try {
      const r = await fetch('/api/music?theme=' + Theme.name);
      if (r.ok) list = await r.json();
    } catch (e) {}
    if (id !== request || picked) return;
    if (JSON.stringify(list) === JSON.stringify(tracks)) return label();
    tracks = list;
    checkOwnSongs();
    if (tracks.length) return play(0);
    if (audio) { audio.pause(); audio = null; }
    fileName = '';
    label();
    sync();
  }

  // свои песни = всё, чего нет во встроенном плейлисте (для достижения «Меломан»)
  let bundledNames = null;
  async function checkOwnSongs() {
    if (!tracks.length || HeroThemes.byTheme(Theme.name)) return; // песни тем героев — не «свои»
    try {
      if (!bundledNames) bundledNames = new Set(((await (await fetch('/api/music-bundled')).json()).items || []).map((x) => x.name));
    } catch (e) { return; }
    if (bundledNames.size && tracks.some((x) => !bundledNames.has(x.name))) dispatchEvent(new CustomEvent('wtl-ach', { detail: 'melomaniac' }));
  }

  function useFile(file) {
    if (!file || !player()) return;
    dispatchEvent(new CustomEvent('wtl-ach', { detail: 'melomaniac' }));
    picked = true; // выбранный кнопкой файл играет до перезапуска
    if (audio.src.startsWith('blob:')) URL.revokeObjectURL(audio.src);
    audio.loop = true;
    audio.src = URL.createObjectURL(file);
    fileName = file.name;
    playing = true;
    label();
    sync();
  }

  // ── замок из палочек ──
  function spectrum(now) {
    const live = ac && ac.state === 'running' && audio && !audio.paused;
    if (live) analyser.getByteFrequencyData(data);
    for (let i = 0; i < COLS; i++) {
      // басы в центре, высокие по краям
      const d = Math.abs(i - (COLS - 1) / 2) / ((COLS - 1) / 2);
      let v = 0;
      if (live) {
        const lo = Math.floor(2 * (150 ** d));
        const hi = Math.max(lo + 1, Math.floor(2 * (150 ** Math.min(1, d + 0.08))));
        for (let k = lo; k < hi; k++) v = Math.max(v, data[k] / 255);
        v = Math.min(1, v ** 1.7 * (1 + d * 0.5));
      } else v = 0.1 + 0.05 * Math.sin(now / 700 + i * 0.45); // песен нет: замок просто дышит
      levels[i] += (v - levels[i]) * (v > levels[i] ? 0.55 : 0.12);
    }
    if (eqView === 'bars') {
      // обычный эквалайзер: басы слева, высокие справа
      for (let i = 0; i < BARS; i++) {
        const d = i / (BARS - 1);
        let v = 0;
        if (live) {
          const lo = Math.floor(2 * (150 ** d));
          const hi = Math.max(lo + 1, Math.floor(2 * (150 ** Math.min(1, d + 0.04))));
          for (let k = lo; k < hi; k++) v = Math.max(v, data[k] / 255);
          v = Math.min(1, v ** 1.5 * (1 + d * 0.6));
        } else v = 0.1 + 0.05 * Math.sin(now / 700 + i * 0.45);
        barLv[i] += (v - barLv[i]) * (v > barLv[i] ? 0.55 : 0.12);
      }
    }
  }

  function draw(now) {
    requestAnimationFrame(draw);
    if (document.hidden || !canvas.offsetParent) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const k = devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) {
      canvas.width = Math.round(w * k);
      canvas.height = Math.round(h * k);
    }
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, w, h);
    spectrum(now);

    const size = Math.min(w * 0.8, h * 0.8, 330); // высота замка (с запасом на прыжки дужки)
    const bodyW = size * 0.82;
    const pitch = bodyW / COLS;
    const bar = pitch * 0.62;
    const bodyH = size * 0.52;
    const bodyTop = h - size * 0.04 - bodyH; // снизу вплотную, запас — сверху
    const R = bodyW * 0.36; // внешний радиус дужки
    const r = R * 0.62;
    const bass = levels[(COLS - 1) / 2];
    const arcY = bodyTop - size * 0.48 + R - bass * size * 0.035; // дужка подпрыгивает от басов

    // цвета палочек по теме: верх, середина, низ, свечение
    const customPal = () => { const c = CustomTheme.load(); return [CustomTheme.mix(c.accent, '#ffffff', 0.7), CustomTheme.mix(c.accent, '#ffffff', 0.15), c.accent2, c.accent]; };
    const pal = {
      amoled: ['#ffffff', '#e6e6e6', '#8c8c8c', '#ffffff'],
      space: ['#e6ecff', '#9db4ff', '#5a45d6', '#8fa8ff'],
      dos: ['#ffffff', '#55ffff', '#00a8a8', '#55ffff'],
      dosforest: ['#ffffff', '#d02020', '#8a1010', '#e8e8e8'],
      normal: ['#e9ddff', '#a97dff', '#4f6bf0', '#8b5cf6'],
      winter: ['#ffffff', '#8fdcff', '#2f86d6', '#7fd4ff'],
      light: ['#b79cff', '#7c4ae8', '#3b3fc4', '#7c4ae8'],
      deadlock: ['#ffe2b0', '#f0a23a', '#9a5a14', '#f0a23a'],
      dlmm: ['#ffe7c2', '#e0a458', '#8a5a22', '#e0a458'], vscode: ['#9cdcfe', '#007acc', '#0b4f7a', '#007acc'],
      terminal: ['#c8ffb8', '#4af626', '#17660a', '#4af626'], claude: ['#e8a58c', '#c96442', '#8a3f26', '#c96442'], claudedark: ['#f0b9a3', '#d97757', '#8a3f26', '#d97757'],
      vscodelight: ['#9cdcfe', '#007acc', '#0b4f7a', '#007acc'], terminalamber: ['#ffe2a0', '#ffb000', '#7a5400', '#ffb000'],
      nothing: ['#ffffff', '#f2f2f2', '#d71921', '#ffffff'], nothingglass: ['#ffffff', '#e8e8f0', '#d71921', '#ffffff'],
      steam: ['#c7e8ff', '#66c0f4', '#2a5f85', '#66c0f4'],
      oil: ['#54d6c4', '#b18cff', '#ff8fb4', '#b18cff'],
      material: ['--m3p', '--m3p', '--m3c', '--m3p'].map((v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || '#d0bcff'),
    }[Theme.name] || HeroThemes.byTheme(Theme.name)?.eq || (Theme.name === 'custom' ? customPal() : ['#e9ddff', '#a97dff', '#4f6bf0', '#8b5cf6']);
    const grad = g.createLinearGradient(0, h - size, 0, h);
    grad.addColorStop(0, pal[0]);
    grad.addColorStop(0.5, pal[1]);
    grad.addColorStop(1, pal[2]);
    g.fillStyle = grad;
    g.shadowColor = pal[3];

    const stick = (x, y1, y2, lv) => {
      if (y2 - y1 < 1) return;
      g.shadowBlur = 4 + lv * 16;
      g.beginPath();
      g.roundRect(x - bar / 2, y1, bar, y2 - y1, bar / 2);
      g.fill();
    };

    if (eqView === 'bars') {
      const bw = Math.min(w * 0.86, 640);
      const bp = bw / BARS;
      const bb = bp * 0.64;
      const maxH = Math.min(h * 0.82, 300);
      const base = h - 12;
      const gr = g.createLinearGradient(0, base - maxH, 0, base);
      gr.addColorStop(0, pal[0]); gr.addColorStop(0.5, pal[1]); gr.addColorStop(1, pal[2]);
      g.fillStyle = gr;
      for (let i = 0; i < BARS; i++) {
        const hgt = Math.max(bb, 6 + barLv[i] * maxH);
        g.shadowBlur = 4 + barLv[i] * 16;
        g.beginPath();
        g.roundRect(w / 2 - bw / 2 + bp * (i + 0.5) - bb / 2, base - hgt, bb, hgt, bb / 2);
        g.fill();
      }
      g.shadowBlur = 0;
      return;
    }

    for (let i = 0; i < COLS; i++) {
      const dx = (i - (COLS - 1) / 2) * pitch;
      const x = w / 2 + dx;
      const lv = levels[i];
      // корпус: палочки растут и сжимаются от середины; в центре — замочная скважина
      const edge = Math.abs(dx) / (bodyW / 2);
      const round = edge > 0.82 ? ((edge - 0.82) / 0.18) ** 2 * bodyH * 0.14 : 0;
      const mid = bodyTop + bodyH / 2;
      const half = (bodyH / 2 - round) * (0.68 + 0.32 * lv);
      const hole = size * 0.075;
      const cy = mid - bodyH * 0.08;
      let cut = null;
      if (Math.abs(dx) < hole) {
        const dy = Math.sqrt(hole * hole - dx * dx);
        cut = [cy - dy, Math.abs(dx) < hole * 0.45 ? cy + bodyH * 0.27 : cy + dy];
      }
      if (cut) {
        stick(x, mid - half, cut[0], lv);
        stick(x, cut[1], mid + half, lv);
      } else stick(x, mid - half, mid + half, lv);
      // дужка
      if (Math.abs(dx) < R) {
        const top = arcY - Math.sqrt(R * R - dx * dx) - lv * size * 0.09;
        const bottom = Math.abs(dx) < r ? arcY - Math.sqrt(r * r - dx * dx) : bodyTop - bodyH * 0.03 - pitch * 0.4;
        stick(x, top, bottom, lv);
      }
    }
    g.shadowBlur = 0;
  }

  // ── предложение встроенных песен ──
  const modal = () => document.getElementById('songs');
  const fmtMb = (b) => (b / 1048576).toFixed(1) + (LANG === 'ru' ? ' МБ' : ' MB');
  async function offer() {
    const box = modal();
    box.hidden = false;
    const body = box.querySelector('.sbody');
    body.innerHTML = `<div class="meta">${esc(t('metaLoading'))}</div>`;
    let items = [];
    try { items = (await api('/api/music-bundled')).items; } catch (e) {}
    const total = items.reduce((s, x) => s + x.size, 0);
    body.innerHTML = items.length
      ? `<p class="meta" style="margin:0 0 10px">${esc(t('songsText', items.length, fmtMb(total)))}</p>
         <div class="slist">${grouped(items)}</div>`
      : `<p class="meta">${esc(t('songsNone'))}</p>`;
    box._items = items;
    box.querySelector('#songs-add').hidden = !items.length;
  }
  // встроенные песни по разделам; номер data-n остаётся номером в общем списке
  function grouped(items) {
    const row = (x, i) => `<label class="srow2"><input type="checkbox" data-n="${i}" ${x.installed ? '' : 'checked'}><span>${esc(Tracks.info(x.name).title)}</span><small>${x.installed ? esc(t('songsHave')) : fmtMb(x.size)}</small></label>`;
    return [...Tracks.CATS, null].map((c) => {
      const rows = items.map((x, i) => (Tracks.info(x.name).cat === c ? row(x, i) : '')).join('');
      return rows && `<h4 style="margin:12px 0 4px">${esc(c ? c[LANG] : '…')}</h4>${rows}`;
    }).join('');
  }
  async function installSongs() {
    const box = modal();
    const names = [...box.querySelectorAll('input[data-n]:checked')].map((c) => box._items[+c.dataset.n].name);
    if (!names.length) return;
    try {
      await post('/api/music-install', { names });
      let first = true;
      try { first = localStorage.getItem('wtl_volume') === null || volume === 0; } catch (e) {}
      if (first) setVolume(40); // первый раз: звук включаем сами, иначе песни «молчат»
      playing = true;
      box.hidden = true;
      picked = false;
      await loadFolder();
    } catch (e) { box.querySelector('.sbody').insertAdjacentHTML('beforeend', `<div class="err" style="margin-top:8px">${esc(e.message)}</div>`); }
  }

  // Выбрали тему героя: включаем его песню. Если громкость на нуле, поднимаем, иначе «тишина».
  // Только по щелчку: при запуске лаунчера громкость и пауза остаются как были.
  function pickTheme(name) {
    const hero = HeroThemes.byTheme(name);
    if (!hero && !HeroThemes.byTheme(lastTheme)) return; // обычные темы не трогают выбранный вручную файл
    picked = false;
    if (!hero) return;
    ensureAudio();
    if (!volume) setVolume(40);
    playing = true;
    if (hasMusic()) sync();
  }
  let lastTheme = Theme.name;

  function init(translate) {
    t = translate;
    document.getElementById('m-play').addEventListener('click', toggle);
    document.getElementById('m-prev').addEventListener('click', prev);
    document.getElementById('m-next').addEventListener('click', next);
    document.getElementById('m-loop').addEventListener('click', toggleLoop);
    if (bgMusic && window.wtlWindow && wtlWindow.setBgMusic) wtlWindow.setBgMusic(true);
    document.getElementById('lockbox').addEventListener('click', () => {
      if (hasMusic() && ac && ac.state !== 'running' && playing) sync(); else toggle();
    });
    document.getElementById('m-file').addEventListener('click', () => document.getElementById('m-input').click());
    document.getElementById('m-input').addEventListener('change', (e) => useFile(e.target.files[0]));
    document.addEventListener('input', (e) => {
      if (e.target.matches('[data-vol]')) { ensureAudio(); setVolume(e.target.value); if (playing) sync(); }
    });
    // обычный браузер включает звук только после первого клика
    const wake = () => { if (playing) sync(); };
    addEventListener('pointerdown', wake, { once: true, capture: true });
    document.addEventListener('visibilitychange', sync);
    addEventListener('wtl-theme', () => { label(); loadFolder(); lastTheme = Theme.name; });
    // в фазе перехвата: должно сработать раньше, чем Theme переключит тему
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-theme-btn]');
      if (b) pickTheme(b.dataset.themeBtn);
    }, true);
    addEventListener('focus', loadFolder); // подхватываем новые файлы без перезапуска
    document.getElementById('songs-add').addEventListener('click', installSongs);
    document.getElementById('songs-folder').addEventListener('click', () => fetch('/api/open-music'));
    document.getElementById('songs-close').addEventListener('click', () => { modal().hidden = true; });
    modal().addEventListener('click', (e) => { if (e.target === modal()) modal().hidden = true; });
    setVolume(volume);
    ensureAudio();
    sync();
    label();
    loadFolder();
    requestAnimationFrame(draw);
  }

  return { init, label, offer, next, prev, setBg, setView, get bg() { return bgMusic; }, get view() { return eqView; }, get loop() { return loopOne; } };
})();
