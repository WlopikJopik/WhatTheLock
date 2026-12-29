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
})();
