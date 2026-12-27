'use strict';
// «Что меняет мод»: список заменяемых файлов и 3D-просмотр. Использует $, t, esc, api, post, errMsg из app.js
Object.assign(I18N.ru, {
  insBtn: 'Что меняет', insH: 'Что меняет мод', insLoad: 'Скачиваю мод для проверки…', insUnpack: 'Распаковываю…',
  insCount: 'Файлов внутри: ', insMore: 'Показаны первые 3000.', insView: 'Посмотреть', insWait: 'Готовлю просмотр…',
  insNeed: 'Чтобы смотреть 3D-модели и текстуры, нужен конвертер Source 2 Viewer (MIT). Он скачается один раз, около 65 МБ.',
  insGet: 'Скачать конвертер', insGetting: 'Скачиваю конвертер: ', insFail: 'Не получилось: ',
  insNoModels: 'Этот мод не меняет модели и текстуры, смотреть в 3D нечего.',
  insHint: 'Крути модель мышью, колесо приближает. Если модель белая или серая, значит мод берёт текстуры из игры, а папка Deadlock не найдена.',
  it_model: 'Модели', it_texture: 'Текстуры', it_effect: 'Эффекты', it_sound: 'Звуки', it_ui: 'Интерфейс', it_material: 'Материалы', it_other: 'Прочее',
  ik_soul: 'души', ik_urn: 'урна', ik_bag: 'мешок', ik_trooper: 'трупер', ik_boss: 'страж/босс', ik_crate: 'ящик', ik_weapon: 'оружие',
});
Object.assign(I18N.en, {
  insBtn: 'What it changes', insH: 'What the mod changes', insLoad: 'Downloading the mod to inspect…', insUnpack: 'Unpacking…',
  insCount: 'Files inside: ', insMore: 'Showing the first 3000.', insView: 'View', insWait: 'Preparing preview…',
  insNeed: 'Viewing 3D models and textures needs the Source 2 Viewer converter (MIT). It downloads once, about 65 MB.',
  insGet: 'Download converter', insGetting: 'Downloading converter: ', insFail: 'Failed: ',
  insNoModels: 'This mod changes no models or textures, so there is nothing to view in 3D.',
  insHint: 'Drag to rotate, scroll to zoom. A white or grey model means the mod uses game textures and the Deadlock folder was not found.',
  it_model: 'Models', it_texture: 'Textures', it_effect: 'Effects', it_sound: 'Sounds', it_ui: 'Interface', it_material: 'Materials', it_other: 'Other',
  ik_soul: 'souls', ik_urn: 'urn', ik_bag: 'money bag', ik_trooper: 'trooper', ik_boss: 'guardian/boss', ik_crate: 'crate', ik_weapon: 'weapon',
});

const Inspect = (() => {
  let run = 0; // новый просмотр отменяет старый
  let key = '';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const mb = (n) => (n / 1048576).toFixed(0) + ' MB';
  const alive = (id) => id === run && !$('#modal').hidden;

  function loadViewer() {
    if (customElements.get('model-viewer')) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'vendor/model-viewer.min.js';
      s.onload = resolve;
      s.onerror = () => { s.remove(); reject(new Error('model-viewer')); };
      document.head.appendChild(s);
    });
  }

  async function open(src) {
    const id = ++run;
    $('#modal').hidden = false;
    $('#modal .mdl').classList.add('wide');
    const body = $('#mbody');
    body.innerHTML = `<h2>${esc(t('insH'))}</h2><div class="meta" id="ins-state">${esc(t('insLoad'))}</div>`;
    try {
      key = (await post('/api/inspect-start', src)).key;
      for (;;) {
        const d = await api('/api/inspect?k=' + key);
        if (!alive(id)) return;
        if (d.stage === 'error') throw new Error(d.error);
        if (d.stage === 'done') return paint(d, id);
        $('#ins-state').textContent = d.stage === 'extracting' ? t('insUnpack') : t('insLoad') + (d.total ? ` ${mb(d.done)} / ${mb(d.total)}` : '');
        await sleep(400);
      }
    } catch (e) {
      if (alive(id)) body.innerHTML = `<h2>${esc(t('insH'))}</h2><div class="err">${esc(t('insFail') + e.message)}</div>`;
    }
  }

  function row(it, n) {
    const tag = [it.hero, it.thing && t('ik_' + it.thing)].filter(Boolean).join(' · ');
    const view = it.type === 'model' || it.type === 'texture';
    return `<div class="insrow"><div><b>${esc(it.name)}</b>${tag ? ` <span class="ntag">${esc(tag)}</span>` : ''}<small>${esc(it.path)}</small></div>
      ${view ? `<button type="button" class="pill sm" data-n="${n}">${esc(t('insView'))}</button>` : ''}</div>`;
  }

  async function paint(d, id) {
    const body = $('#mbody');
    const groups = new Map();
    d.items.forEach((it, n) => { if (!groups.has(it.type)) groups.set(it.type, []); groups.get(it.type).push(n); });
    const viewable = groups.has('model') || groups.has('texture');
    body.innerHTML = `<h2>${esc(d.name)}</h2><div class="meta">${esc(t('insCount') + d.count)}${d.count > d.items.length ? ' ' + esc(t('insMore')) : ''} · ${
      [...groups].map(([k, v]) => `${esc(t('it_' + k))}: ${v.length}`).join(' · ')}</div>
      <div id="ins-tool"></div><div id="ins-stage" hidden></div>
      ${viewable ? '' : `<div class="note">${esc(t('insNoModels'))}</div>`}
      <div id="ins-list">${[...groups].map(([k, v]) => `<details${k === 'model' || !groups.has('model') ? ' open' : ''}><summary>${esc(t('it_' + k))} (${v.length})</summary>${
        v.slice(0, 200).map((n) => row(d.items[n], n)).join('')}</details>`).join('')}</div>`;
    let ready = false;
    async function toolBox() {
      let s = await api('/api/s2v');
      while (s.stage === 'downloading' && alive(id)) {
        $('#ins-tool').innerHTML = `<div class="note">${esc(t('insGetting') + mb(s.done) + (s.total ? ' / ' + mb(s.total) : ''))}</div>`;
        await sleep(500);
        s = await api('/api/s2v');
      }
      if (!alive(id)) return;
      ready = s.ready;
      $('#ins-tool').innerHTML = ready || !viewable || !s.supported ? ''
        : `<div class="note">${esc(t('insNeed'))}${s.error ? `<br><span class="err">${esc(t('insFail') + s.error)}</span>` : ''}
          <div class="row" style="justify-content:flex-start;margin:8px 0 0"><button type="button" class="pill pri" id="ins-get">${esc(t('insGet'))}</button></div></div>`;
      $('#ins-get')?.addEventListener('click', async () => { await post('/api/s2v-install', {}); toolBox(); });
      if (ready) {
        const first = groups.get('model')?.[0];
        if (first !== undefined && $('#ins-stage').hidden) show(first);
      }
    }
    async function show(n) {
      const box = $('#ins-stage');
      box.hidden = false;
      box.dataset.n = n;
      box.innerHTML = `<div class="meta">${esc(t('insWait'))}</div>`;
      try {
        const r = await post('/api/inspect-view', { k: key, n });
        if (r.type === 'model') await loadViewer();
        if (!alive(id) || box.dataset.n !== String(n)) return;
        box.innerHTML = `<b>${esc(d.items[n].name)}</b>` + (r.type === 'model'
          ? `<model-viewer src="${r.url}" camera-controls auto-rotate shadow-intensity="0.6" exposure="1.1" interaction-prompt="none"></model-viewer><div class="meta">${esc(t('insHint'))}</div>`
          : `<img class="ins-tex" src="${r.url}" alt="">`);
      } catch (e) {
        if (alive(id) && box.dataset.n === String(n)) box.innerHTML = `<div class="err">${esc(t('insFail') + errMsg(e))}</div>`;
      }
    }
    $('#ins-list').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-n]');
      if (!b) return;
      if (!ready) return $('#ins-get')?.scrollIntoView({ block: 'center' });
      show(+b.dataset.n);
      $('.mdl').scrollTop = 0;
    });
    toolBox();
  }
  return { open };
})();
