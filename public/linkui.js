'use strict';
// Mod Link: панель в настройках и всплывающие предложения. Использует $, t, esc, api, post, openMod, askInstall
(() => {
  let last = '';
  let invite = '';
  let timer = 0;
  const toast = document.createElement('div');
  toast.id = 'ml-pop';
  document.body.append(toast);

  const card = (text, buttons) => `<div class="mlcard"><div>${text}</div><div class="row" style="justify-content:flex-start;margin:8px 0 0">${
    buttons.map(([act, oid, label, pri]) => `<button type="button" class="pill sm${pri ? ' pri' : ''}" data-act="${act}" data-id="${oid}">${esc(label)}</button>`).join('')}</div></div>`;

  function paint(s) {
    $('#sw-link').setAttribute('aria-pressed', s.on);
    $('#ml-body').hidden = !s.on;
    if (document.activeElement !== $('#ml-name')) $('#ml-name').value = s.name;
    $('#ml-addr').textContent = (s.address || '').replace(/^http:\/\/|\/$/g, '') || t('phNoNet');
    invite = s.invite || '';
    $('#ml-bolt').hidden = !invite;
    $('#ml-num').textContent = s.code ? `${s.code} (${s.left})` : '';
    $('#ml-peers').innerHTML = s.peers.length ? s.peers.map((p) => `<div class="setrow"><span>${esc(p.name)}</span><button type="button" class="pill sm" data-act="unlink" data-id="${p.id}">${esc(t('mlUnlink'))}</button></div>`).join('') : `<div class="meta">${esc(t('mlNone'))}</div>`;
    const html = !s.on ? '' : s.inbox.map((o) => card(`<b>${esc(o.from)}</b> ${esc(t('mlGot'))} <b>${esc(o.mod.name)}</b>. ${esc(t('mlAsk'))}`,
      [['yes', o.oid, t('mlYes'), true], ['no', o.oid, t('mlNo')]]))
      .concat(s.outbox.filter((o) => o.state === 'declined' || o.state === 'failed').map((o) => card(`<b>${esc(o.to)}</b> ${esc(t(o.state === 'declined' ? 'mlDeclined' : 'mlFailed'))} <b>${esc(o.mod.name)}</b>`,
        [['resend', o.oid, t('mlResend'), true], ['dismiss', o.oid, t('mlDelete')]]))).join('');
    if (html !== last) { toast.innerHTML = html; last = html; }
    clearTimeout(timer);
    if (s.on) timer = setTimeout(refresh, s.code ? 1000 : 4000);
  }
  const refresh = () => api('/api/link').then(paint).catch(() => {});
  const act = (url, body = {}) => post(url, body).then((s) => { $('#ml-msg').textContent = ''; paint(s); return s; }).catch((e) => { $('#ml-msg').textContent = e.message; });

  async function click(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const oid = b.dataset.id;
    b.disabled = true;
    if (b.dataset.act === 'yes' || b.dataset.act === 'no') {
      const s = await act('/api/link-answer', { oid, accepted: b.dataset.act === 'yes' });
      // обычное окно установки: там проверка конфликтов и предупреждения
      if (s && s.mod) { await openMod(s.mod.id); askInstall(s.mod.idx); }
    } else if (b.dataset.act === 'unlink') act('/api/link-unlink', { id: oid });
    else act('/api/link-' + b.dataset.act, { oid });
  }
  $('#ml-copy').addEventListener('click', () => navigator.clipboard.writeText(invite).then(() => { $('#ml-msg').textContent = t('copied'); }));
  toast.addEventListener('click', click);
  $('#ml-peers').addEventListener('click', click);
  $('#sw-link').addEventListener('click', () => act('/api/link-set', { on: $('#sw-link').getAttribute('aria-pressed') !== 'true' }));
  $('#ml-new').addEventListener('click', () => act('/api/link-code'));
  $('#ml-name').addEventListener('change', (e) => act('/api/link-name', { name: e.target.value }));
  $('#ml-join').addEventListener('submit', (e) => {
    e.preventDefault();
    act('/api/link-connect', { address: $('#ml-to').value, code: $('#ml-code').value });
  });
  document.querySelector('.nav[data-v="settings"]').addEventListener('click', refresh);
  refresh();
})();
