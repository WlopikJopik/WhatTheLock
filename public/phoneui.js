'use strict';
// Панель «Телефон» в настройках. Использует $, t, esc, api, post из app.js
(() => {
  let timer = 0;
  function paint(s) {
    $('#sw-phone').setAttribute('aria-pressed', s.on);
    $('#ph-body').hidden = !s.on;
    clearTimeout(timer);
    if (!s.on) return;
    $('#ph-state').textContent = s.error ? t('phErr') + s.error : t('phCount') + s.phones;
    $('#ph-url').textContent = s.urls[0] || t('phNoNet');
    const box = $('#ph-code');
    box.hidden = !s.code;
    if (s.code) {
      if (box.dataset.code !== s.code && s.urls[0]) {
        const qr = qrcode(0, 'M');
        qr.addData(s.urls[0] + '#' + s.code.replace('-', ''));
        qr.make();
        $('#ph-qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 8, scalable: false });
        box.dataset.code = s.code;
      }
      $('#ph-num').textContent = s.code;
      $('#ph-left').textContent = t('phLeft') + s.left;
      timer = setTimeout(refresh, 1000);
    }
  }
  const refresh = () => api('/api/phone').then(paint).catch(() => {});
  const act = (url, body = {}) => post(url, body).then(paint).catch(() => {});
  $('#sw-phone').addEventListener('click', () => act('/api/phone-set', { on: $('#sw-phone').getAttribute('aria-pressed') !== 'true' }));
  $('#ph-new').addEventListener('click', () => act('/api/phone-code'));
  $('#ph-test').addEventListener('click', () => act('/api/phone-test'));
  $('#ph-forget').addEventListener('click', () => act('/api/phone-forget'));
  document.querySelector('.nav[data-v="settings"]').addEventListener('click', refresh);
  refresh();

  // ── через интернет ──
  let link = '';
  let wait = 0;
  function paintRemote(s) {
    clearTimeout(wait);
    if (document.activeElement !== $('#rm-relay')) $('#rm-relay').value = s.relay;
    link = s.link;
    $('#rm-state').textContent = s.error || t('rm_' + (s.relay ? s.state : 'off'));
    $('#rm-acts').hidden = !link;
    if (link && $('#rm-qr').dataset.link !== link) {
      const qr = qrcode(0, 'M');
      qr.addData(link);
      qr.make();
      $('#rm-qr').innerHTML = qr.createSvgTag({ cellSize: 3, margin: 8, scalable: false });
    } else if (!link) $('#rm-qr').innerHTML = '';
    $('#rm-qr').dataset.link = link;
    if (s.relay && s.state !== 'connected') wait = setTimeout(remoteRefresh, 2000);
  }
  const remoteRefresh = () => api('/api/remote').then(paintRemote).catch(() => {});
  const remoteAct = (url, body = {}) => post(url, body).then((s) => { $('#rm-msg').textContent = ''; paintRemote(s); }).catch((e) => { $('#rm-msg').textContent = e.message; });
  $('#rm-save').addEventListener('click', () => { const auth = $('#rm-auth').value; $('#rm-auth').value = ''; remoteAct('/api/remote-set', { relay: $('#rm-relay').value, auth }); });
  $('#rm-reset').addEventListener('click', () => remoteAct('/api/remote-reset'));
  $('#rm-copy').addEventListener('click', () => navigator.clipboard.writeText(link).then(() => { $('#rm-msg').textContent = t('copied'); }));
  document.querySelector('.nav[data-v="settings"]').addEventListener('click', remoteRefresh);
  $('#sw-phone').addEventListener('click', () => setTimeout(remoteRefresh, 500));
  remoteRefresh();
})();
