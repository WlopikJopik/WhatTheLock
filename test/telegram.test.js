'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

test('Telegram: бот слушается только чата, приславшего одноразовый код', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wtl_tg_'));
  const env = { ...process.env };
  process.env.XDG_CONFIG_HOME = tmp;
  process.env.APPDATA = tmp;
  const { net } = require('../lib/util');
  const real = net.fetch;
  const sent = [];
  net.fetch = async (url, opts) => {
    const method = url.split('/').pop();
    if (method === 'getUpdates') await new Promise((r, no) => opts.signal.addEventListener('abort', () => no(new Error('abort'))));
    if (method === 'sendMessage') sent.push(JSON.parse(opts.body));
    return { json: async () => ({ ok: true, result: method === 'getMe' ? { username: 'wtl_test_bot' } : true }) };
  };
  const tg = require('../lib/telegram');
  t.after(() => { tg.forget(); net.fetch = real; process.env = env; fs.rmSync(tmp, { recursive: true, force: true }); });

  await assert.rejects(tg.setToken('не токен'));
  const s = await tg.setToken('123456:' + 'A'.repeat(35));
  assert.equal(s.bot, 'wtl_test_bot');
  assert.equal(s.linked, false);
  assert.ok(!JSON.stringify(s).includes('AAAA'), 'токен не отдаётся в интерфейс');
  const msg = (id, text) => tg.handle({ message: { chat: { id, type: 'private' }, text } });
  const wrong = s.code === '0000-0000' ? '1111-1111' : '0000-0000';
  await msg(5, wrong);
  await msg(5, 'привет');
  assert.equal(sent.length, 0, 'чужим не отвечаем');
  await msg(7, s.code);
  assert.equal(tg.state().linked, true);
  assert.equal(sent.at(-1).chat_id, 7);
  await msg(8, s.code); // код одноразовый
  await msg(8, '/start');
  assert.equal(sent.length, 1);
  await tg.notify('Матч начался!');
  assert.equal(sent.at(-1).chat_id, 7);
});

test('Linux: игра узнаётся по запущенному файлу, обёртки Steam не считаются', () => {
  const { isGameCmd } = require('../lib/game');
  assert.ok(isGameCmd('Z:\\home\\u\\Deadlock\\game\\bin\\win64\\deadlock.exe\0-steam\0'));
  assert.ok(isGameCmd('/games/project8.exe'));
  assert.ok(!isGameCmd('/usr/bin/reaper\0SteamLaunch\0/games/deadlock.exe\0'));
});
