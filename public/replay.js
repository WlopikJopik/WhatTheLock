'use strict';
// Повтор на F10: пока запись включена, в памяти лежат последние 60 секунд экрана (и звука, где его можно
// захватить). F10 сохраняет их в один webm, посмотреть можно в «Профиле».
// Видео кодируется один раз (VP8), старое выбрасывается целыми кусками от ключевого кадра до ключевого.
(() => {
  'use strict';
  const WINDOW_US = 60e6;
  const KEY_EVERY_US = 2e6;

  // убрать из начала всё, что не нужно для последних windowUs; клип всегда начинается с ключевого кадра
  function trim(ring, windowUs) {
    if (!ring.length) return ring;
    const from = ring[ring.length - 1].ts - windowUs;
    let cut = 0;
    for (let i = 1; i < ring.length && ring[i].ts <= from; i++) if (ring[i].key) cut = i;
    if (cut) ring.splice(0, cut);
    return ring;
  }
  const shouldRecord = (mode, game) => mode === 'always' || (mode === 'game' && game);
  if (typeof module !== 'undefined') { module.exports = { trim, shouldRecord, WINDOW_US }; return; }

  const RU = {
    repH: 'Повтор на F10', repSub: 'Лаунчер держит в памяти последние 60 секунд экрана. F10 сохраняет их в видео — смотри в «Профиле».',
    repOff: 'Выкл', repGame: 'Во время игры', repAlways: 'Всегда', repNote: 'Записывается весь главный экран, вместе с уведомлениями и чатами. Запись может немного снизить FPS.',
    repNoApp: 'Повтор работает только в приложении, не в браузере.', repBusy: 'F10 занята другой программой.', repFail: 'Не удалось начать запись экрана: ',
    repRec: 'Идёт запись, F10 сохранит повтор', repWait: 'Запись начнётся, когда запустится Deadlock', repSaved: 'Повтор сохранён', repNothing: 'Сохранять пока нечего: запись не идёт',
    repListH: 'Повторы', repEmpty: 'Пока нет повторов. Включи запись в «Настройках» и нажми F10 во время игры.', repFolder: 'Открыть папку', repDel: 'Удалить', repSure: 'Точно удалить?',
  };
  const EN = {
    repH: 'Instant replay (F10)', repSub: 'The launcher keeps the last 60 seconds of your screen in memory. F10 saves them as a video — watch it in Profile.',
    repOff: 'Off', repGame: 'While playing', repAlways: 'Always', repNote: 'The whole main screen is recorded, notifications and chats included. Recording may cost some FPS.',
    repNoApp: 'Replay works only in the app, not in a browser.', repBusy: 'F10 is taken by another program.', repFail: 'Could not start screen capture: ',
    repRec: 'Recording, F10 saves a replay', repWait: 'Recording starts when Deadlock runs', repSaved: 'Replay saved', repNothing: 'Nothing to save yet: not recording',
    repListH: 'Replays', repEmpty: 'No replays yet. Turn recording on in Settings and press F10 in game.', repFolder: 'Open folder', repDel: 'Delete', repSure: 'Really delete?',
  };
  Object.assign(I18N.ru, RU); Object.assign(I18N.en, EN);

  const KEY = 'wtl_replay';
  const app = window.wtlWindow && window.wtlWindow.replayMode ? window.wtlWindow : null;
  let mode = 'off';
  try { const m = localStorage.getItem(KEY); if (['off', 'game', 'always'].includes(m)) mode = m; } catch (e) {}
  let game = false;
  let rec = null;       // текущая запись
  let starting = false;
  let problem = '';
  let failed = false;   // после неудачи не переспрашиваем, пока не перезапустят игру или не переключат режим

  function toast(text) {
    const el = $('#toast');
    el.textContent = text; el.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 4000);
  }
  // в игре плашку не видно, поэтому подтверждаем звуком
  function beep() {
    try {
      const c = new AudioContext(); const o = c.createOscillator(); const g = c.createGain();
      o.frequency.value = 1040; g.gain.value = 0.12; o.connect(g).connect(c.destination);
      o.start(); o.stop(c.currentTime + 0.14); o.onended = () => c.close();
    } catch (e) {}
  }

  // общие часы для видео и звука: у дорожек захвата отсчёт времени может различаться
  const clock = () => { let off = null; return (ts) => { if (off === null) off = performance.now() * 1000 - ts; return ts + off; }; };

  async function pump(track, onData, r) {
    const reader = new MediaStreamTrackProcessor({ track }).readable.getReader();
    r.readers.push(reader);
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      try { if (rec === r) onData(value); } finally { value.close(); }
    }
  }

  function videoInput(r) {
    const now = clock();
    let lastKey = -Infinity;
    return (frame) => {
      const w = frame.displayWidth & ~1; const h = frame.displayHeight & ~1;
      if (w !== r.width || h !== r.height) { // сменилось разрешение: начинаем клип заново
        r.width = w; r.height = h; r.video.length = 0; r.vmeta = null; lastKey = -Infinity;
        r.venc.configure({ codec: 'vp8', width: w, height: h, bitrate: 5e6, framerate: 30, latencyMode: 'realtime' });
      }
      if (r.venc.encodeQueueSize > 4) return; // не успеваем: пропускаем кадр, а не копим
      const ts = now(frame.timestamp);
      const key = ts - lastKey >= KEY_EVERY_US;
      if (key) lastKey = ts;
      const copy = new VideoFrame(frame, { timestamp: Math.round(ts) });
      r.venc.encode(copy, { keyFrame: key });
      copy.close();
    };
  }

  function audioInput(r) {
    const now = clock();
    return (data) => {
      if (!r.aconf) {
        r.aconf = { sampleRate: data.sampleRate, numberOfChannels: Math.min(2, data.numberOfChannels) };
        r.aenc.configure({ codec: 'opus', bitrate: 128000, ...r.aconf });
      }
      r.at.push(now(data.timestamp) - data.timestamp);
      r.aenc.encode(data);
    };
  }

  const fail = (e) => { failed = true; problem = t('repFail') + (e && e.message || e); stop(); toast(problem); paint(); };

  // вызывается из main.js: захват экрана требует «жеста пользователя»
  async function begin() {
    if (rec || !shouldRecord(mode, game)) { starting = false; return; }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30, width: { max: 1280 }, height: { max: 720 } }, audio: true });
      // пока ждали, повтор могли выключить
      if (!shouldRecord(mode, game)) { stream.getTracks().forEach((x) => x.stop()); starting = false; return paint(); }
      const r = { stream, readers: [], video: [], audio: [], at: [], width: 0, height: 0, vmeta: null, ameta: null, aconf: null };
      r.venc = new VideoEncoder({
        output: (chunk, meta) => {
          if (meta && meta.decoderConfig) r.vmeta = meta;
          r.video.push({ chunk, ts: chunk.timestamp, key: chunk.type === 'key' });
          trim(r.video, WINDOW_US);
        },
        error: fail,
      });
      r.aenc = new AudioEncoder({
        output: (chunk, meta) => {
          if (meta && meta.decoderConfig) r.ameta = meta;
          const shift = r.at.length ? r.at[0] : 0;
          r.audio.push({ chunk, ts: chunk.timestamp + shift, key: true });
          trim(r.audio, WINDOW_US + KEY_EVERY_US);
        },
        error: () => { r.audio.length = 0; }, // без звука лучше, чем совсем без повтора
      });
      rec = r;
      const v = stream.getVideoTracks()[0];
      v.addEventListener('ended', () => { if (rec === r) { stop(); paint(); } });
      pump(v, videoInput(r), r).catch(fail);
      const a = stream.getAudioTracks()[0];
      if (a) pump(a, audioInput(r), r).catch(() => {});
      problem = '';
    } catch (e) { fail(e); }
    starting = false;
    paint();
  }

  function stop() {
    const r = rec; rec = null; starting = false;
    if (!r) return;
    r.readers.forEach((x) => x.cancel().catch(() => {}));
    r.stream.getTracks().forEach((x) => x.stop());
    for (const enc of [r.venc, r.aenc]) if (enc.state !== 'closed') enc.close();
  }

  function mux(r) {
    const video = r.video.slice();
    const start = video[0].ts;
    const audio = r.ameta ? r.audio.filter((x) => x.ts >= start) : [];
    const muxer = new WebMMuxer.Muxer({
      target: new WebMMuxer.ArrayBufferTarget(),
      video: { codec: 'V_VP8', width: r.width, height: r.height, frameRate: 30 },
      ...(audio.length && { audio: { codec: 'A_OPUS', ...r.aconf } }),
      firstTimestampBehavior: 'permissive',
    });
    let i = 0; let j = 0; // дорожки добавляются вперемешку по времени
    while (i < video.length || j < audio.length) {
      const takeVideo = j >= audio.length || (i < video.length && video[i].ts <= audio[j].ts);
      if (takeVideo) { muxer.addVideoChunk(video[i].chunk, i ? undefined : r.vmeta, video[i].ts - start); i++; }
      else { muxer.addAudioChunk(audio[j].chunk, j ? undefined : r.ameta, audio[j].ts - start); j++; }
    }
    muxer.finalize();
    return muxer.target.buffer;
  }

  let saving = false;
  async function save() {
    if (saving) return;
    if (!rec || !rec.video.length || !rec.vmeta) return toast(t('repNothing'));
    saving = true;
    try {
      const res = await fetch('/api/replay-save', { method: 'POST', headers: { 'X-WTL-Token': TOKEN, 'Content-Type': 'video/webm' }, body: mux(rec) });
      if (!res.ok) throw new Error((await res.json()).error);
      beep(); toast(t('repSaved'));
      await renderList();
    } catch (e) { toast(t('errPrefix') + e.message); } finally { saving = false; }
  }

  function sync() {
    if (!app) return;
    if (!shouldRecord(mode, game)) { failed = false; stop(); paint(); return; }
    if (!rec && !starting && !failed) { starting = true; app.replayBegin(); }
    paint();
  }

  async function setMode(next) {
    mode = next; problem = ''; failed = false;
    try { localStorage.setItem(KEY, mode); } catch (e) {}
    if (app && !(await app.replayMode(mode !== 'off'))) problem = t('repBusy');
    await poll();
  }

  async function poll() {
    if (mode === 'game') { try { game = Boolean((await api('/api/game')).running); } catch (e) {} }
    sync();
  }

  // ── настройки и профиль ──
  function paint() {
    const box = $('#rep-panel');
    if (!box) return;
    const state = !app ? t('repNoApp') : problem || (mode === 'off' ? '' : rec ? t('repRec') : t('repWait'));
    box.innerHTML = `<h3>${esc(t('repH'))}</h3><div class="setrow"><div><span>${esc(t('repSub'))}</span><small>${esc(t('repNote'))}</small><small>${esc(state)}</small></div>
      <div class="seg">${[['off', 'repOff'], ['game', 'repGame'], ['always', 'repAlways']].map(([v, k]) => `<button type="button" data-rep="${v}" class="${mode === v ? 'on' : ''}"${app ? '' : ' disabled'}>${esc(t(k))}</button>`).join('')}</div></div>`;
  }

  const title = (n) => { const m = n.match(/^replay-(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)/); return m ? `${m[3]}.${m[2]}.${m[1]} ${m[4]}:${m[5]}:${m[6]}` : n; };
  async function renderList() {
    const box = $('#p-replays');
    if (!box) return;
    let items = [];
    try { items = (await api('/api/replays')).items; } catch (e) {}
    box.innerHTML = `<div class="panel"><div class="th-row"><h3>${esc(t('repListH'))}</h3><button type="button" class="pill" data-rep-folder>${esc(t('repFolder'))}</button></div>${items.length
      ? `<div class="replays">${items.map((x) => `<div class="replay"><video controls preload="metadata" src="/replay?name=${esc(x.name)}"></video><div class="th-row"><span>${esc(title(x.name))} · ${fmtSize(x.size)}</span><button type="button" class="pill sm" data-rep-del="${esc(x.name)}">${esc(t('repDel'))}</button></div></div>`).join('')}</div>`
      : `<div class="meta">${esc(t('repEmpty'))}</div>`}</div>`;
  }

  document.addEventListener('click', (e) => {
    const m = e.target.closest('[data-rep]');
    if (m) return setMode(m.dataset.rep);
    if (e.target.closest('[data-rep-folder]')) return fetch('/api/open-replays');
    const d = e.target.closest('[data-rep-del]');
    if (d) {
      if (!d.dataset.armed) { d.dataset.armed = '1'; d.textContent = t('repSure'); return; }
      post('/api/replay-delete', { name: d.dataset.repDel }).then(renderList);
    }
    if (e.target.closest('#apidot')) renderList();
  });
  $('#seg-lang').addEventListener('click', () => { paint(); renderList(); });
  if (app) app.onReplayKey(save);
  window.Replay = { begin, save, stop, renderList, get recording() { return Boolean(rec); } };
  paint(); renderList();
  if (mode !== 'off') setMode(mode);
  setInterval(() => { if (mode === 'game') poll(); }, 5000);
})();
