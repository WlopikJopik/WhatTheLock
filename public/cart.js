'use strict';
// Корзина: отметил моды в их карточках — скачаешь потом из «Загрузок». Лежит в localStorage.
// Использует $, t, esc, api, post, fmtSize, errText, openMod, CUR из app.js
const Cart = (() => {
  const KEY = 'wtl_cart';
  let items = [];
  try { items = (JSON.parse(localStorage.getItem(KEY)) || []).filter((x) => x && Number(x.id) && typeof x.file === 'string').slice(0, 100); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {} paint(); };
  const find = (id, file) => items.findIndex((x) => x.id === id && x.file === file);
  const has = (id, file) => find(id, file) >= 0;

  function toggle(i, btn) {
    const f = CUR && CUR.files[i];
    if (!f) return;
    const at = find(CUR.id, f.name);
    if (at >= 0) items.splice(at, 1);
    else items.push({ id: CUR.id, file: f.name, name: CUR.name, size: f.size || 0, thumb: (CUR.images[0] && CUR.images[0].thumb) || '' });
    save();
    if (btn) btn.textContent = t(has(CUR.id, f.name) ? 'cartIn' : 'cartAdd');
  }

  let busy = false;
  // номер файла на странице мода мог измениться, поэтому ищем по имени
  async function download(list) {
    if (busy) return;
    busy = true;
    paint();
    const failed = [];
    for (const it of list) {
      try {
        const m = await api('/api/mod?id=' + it.id);
        const i = m.files.findIndex((f) => f.name === it.file && f.url);
        if (i < 0) throw new Error(t('cartGone'));
        await post('/api/mod-install', { id: it.id, file: i });
        const at = find(it.id, it.file);
        if (at >= 0) items.splice(at, 1);
      } catch (e) { failed.push(`${it.name}: ${errText(e.data && e.data.code, e.message)}`); }
    }
    busy = false;
    save();
    $('#cart-msg') && ($('#cart-msg').textContent = failed.join('; '));
    Downloads.open();
  }

  function paint() {
    const count = $('#dlbtn .cart');
    if (count) count.textContent = items.length ? '🛒' + items.length : '';
    const out = $('#cart-out');
    if (!out) return;
    const msg = $('#cart-msg')?.textContent || '';
    out.innerHTML = items.length ? `<div class="panel"><div class="th-row"><h3>${esc(t('cartH'))} (${items.length})</h3><button type="button" class="pill pri" data-cart="all"${busy ? ' disabled' : ''}>${esc(t('cartAll'))}</button></div>
      ${items.map((x, i) => `<div class="dlrow">${/^https:\/\//.test(x.thumb) ? `<img class="cart-im" src="${esc(x.thumb)}" alt="" referrerpolicy="no-referrer">` : ''}<div class="dli"><b>${esc(x.name)}</b><small>${esc(x.file)}${x.size ? ' · ' + fmtSize(x.size) : ''}</small></div>
      <button type="button" class="pill" data-cart="one" data-i="${i}"${busy ? ' disabled' : ''}>${esc(t('cartGet'))}</button><button type="button" class="pill" data-cart="mod" data-i="${i}">${esc(t('dlOpen'))}</button><button type="button" class="pill" data-cart="del" data-i="${i}" aria-label="${esc(t('uninstall'))}">✕</button></div>`).join('')}
      <div class="meta err" id="cart-msg">${esc(msg)}</div></div>` : (msg ? `<div class="meta err" id="cart-msg">${esc(msg)}</div>` : '');
  }

  $('#cart-out').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cart]');
    if (!b) return;
    const it = items[Number(b.dataset.i)];
    if (b.dataset.cart === 'all') download([...items]);
    else if (b.dataset.cart === 'one' && it) download([it]);
    else if (b.dataset.cart === 'mod' && it) openMod(it.id);
    else if (b.dataset.cart === 'del' && it) { items.splice(Number(b.dataset.i), 1); save(); }
  });
  paint();
  return { toggle, has, paint };
})();
