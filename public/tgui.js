'use strict';
// Панель «Телефон через Telegram». Использует $, t, api, post из app.js
(() => {
  let timer = 0;
  function paint(s) {
    $('#tg-setup').hidden = s.on;
    if (document.activeElement !== $('#tg-proxy') && !$('#tg-proxy').value) $('#tg-proxy').value = s.proxy || '';
    $('#tg-body').hidden = !s.on;
    clearTimeout(timer);
    if (!s.on) return;
    $('#tg-bot').textContent = '@' + s.bot;
    $('#tg-state').textContent = s.error ? t('tgErr') : s.linked ? t('tgLinked') : s.code ? t('tgSend') : t('tgNeedCode');
    $('#tg-num').textContent = s.code;
    $('#tg-left').textContent = s.code ? t('phLeft') + s.left : '';
    $('#tg-test').hidden = !s.linked;
    if (s.code || s.error) timer = setTimeout(refresh, 1000);
  }
  const refresh = () => api('/api/tg').then(paint).catch(() => {});
  const act = (url, body = {}) => post(url, body).then((s) => { $('#tg-msg').textContent = ''; paint(s); }).catch((e) => { $('#tg-msg').textContent = e.message; });
  $('#tg-save').addEventListener('click', () => {
    const token = $('#tg-token').value;
    $('#tg-token').value = '';
    act('/api/tg-token', { token });
  });
  $('#tg-proxy-save').addEventListener('click', () => act('/api/tg-proxy', { proxy: $('#tg-proxy').value }));
  $('#tg-new').addEventListener('click', () => act('/api/tg-code'));
  $('#tg-test').addEventListener('click', () => act('/api/tg-test'));
  $('#tg-forget').addEventListener('click', () => act('/api/tg-forget'));
  document.querySelector('.nav[data-v="settings"]').addEventListener('click', refresh);
  refresh();
})();
