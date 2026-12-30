'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { fork } = require('child_process');

// маленький поддельный ntfy: POST /топик и GET /топик,топик/json
function fakeNtfy() {
  const log = [];
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'POST') {
      let body = '';
      req.on('data', (d) => { body += d; });
      req.on('end', () => { log.push({ id: 'm' + log.length, event: 'message', time: Math.floor(Date.now() / 1000), topic: u.pathname.slice(1), message: body }); res.end('{}'); });
      return;
    }
    const topics = u.pathname.slice(1).replace(/\/json$/, '').split(',');
    res.end(log.filter((m) => topics.includes(m.topic)).map((m) => JSON.stringify(m)).join('\n'));
  });
  return { server, log };
}

function use(dir) { process.env.XDG_CONFIG_HOME = dir; process.env.APPDATA = dir; }

test('Mod Link через ntfy: знакомство по коду, мод и отказ доходят, на сервере только шифр', async (t) => {
  const a = fs.mkdtempSync(path.join(os.tmpdir(), 'wtl_a_'));
  const b = fs.mkdtempSync(path.join(os.tmpdir(), 'wtl_b_'));
  const { server, log } = fakeNtfy();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const env = { ...process.env };
  process.env.WTL_NTFY = `http://127.0.0.1:${server.address().port}`;
  use(a);
  const link = require('../lib/link');
  // друг Б живёт отдельным процессом со своими настройками
  const friend = fork(path.join(__dirname, 'ntfy-friend.js'), [], { env: { ...process.env, XDG_CONFIG_HOME: b, APPDATA: b } });
  const ask = (cmd, arg) => new Promise((r) => { friend.once('message', r); friend.send({ cmd, arg }); });
  t.after(() => { friend.kill(); server.close(); process.env = env; fs.rmSync(a, { recursive: true, force: true }); fs.rmSync(b, { recursive: true, force: true }); });

  link.setOn(true);
  link.setName('Алиса');
  await ask('on');
  const hosting = ask('host', '12345678');
  await link.connect('', '1234-5678', 47800);
  assert.equal(await hosting, true);
  assert.equal(link.state().peers.length, 1);

  await link.installed({ id: 42, idx: 0, name: 'Asbest Rem' });
  let s = await ask('poll');
  assert.equal(s.inbox.length, 1);
  assert.equal(s.inbox[0].from, 'Алиса');
  assert.equal(s.inbox[0].mod.name, 'Asbest Rem');
  await ask('decline', s.inbox[0].oid);
  await link.poll();
  assert.equal(link.state().outbox[0].state, 'declined');
  await link.poll(); // повторное чтение ничего не дублирует
  assert.equal(link.state().outbox.length, 1);
  assert.ok(!log.map((m) => m.message + m.topic).join(' ').includes('Asbest'));
});
