'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wtl_phone_'));
process.env.XDG_CONFIG_HOME = process.env.APPDATA = process.env.HOME = tmp;
process.env.WTL_PHONE_PORT = String(48000 + (process.pid % 1000));
const phone = require('../lib/phone');
const url = (p) => `http://127.0.0.1:${phone.PORT}${p}`;
const pair = (code) => fetch(url('/pair'), { method: 'POST', body: JSON.stringify({ code }) });
const events = (key, q = '') => fetch(url('/events' + q), { headers: { Authorization: 'Bearer ' + key } });

test.after(() => { phone.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('телефон: одноразовый код, события и отключение', async (t) => {
  phone.setOn(true);
  const { code } = phone.newCode();
  assert.match(code, /^\d{4}-\d{4}$/);
  const ok = await pair(code);
  assert.equal(ok.status, 200);
  const { key } = await ok.json();
  assert.equal((await pair(code)).status, 403, 'код второй раз не работает');
  assert.equal((await events('foreign-key')).status, 401);
  const { last } = await (await events(key)).json();
  await fetch(url('/helper/match?match_id=123'));
  await fetch(url('/helper/match?match_id=123'));
  const got = await (await events(key, '?since=' + last)).json();
  assert.deepEqual(got.events.map((e) => [e.type, e.match]), [['match', '123']]);
  phone.forget();
  assert.equal((await events(key)).status, 401);
});

test('телефон: пять ошибок и минута сжигают код', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  phone.setOn(true);
  let { code } = phone.newCode();
  t.mock.timers.tick(61000);
  assert.equal((await pair(code)).status, 403);
  ({ code } = phone.newCode());
  for (let i = 0; i < 5; i++) await pair(code === '0000-0000' ? '11111111' : '00000000');
  assert.equal((await pair(code)).status, 403);
});
