'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.WTL_DATA_DIR = process.env.APPDATA = process.env.XDG_CONFIG_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'wtl-rep-'));

const { trim, shouldRecord } = require('../public/replay.js');
const { startServer } = require('../server');

test('повтор: остаётся 60 секунд, клип начинается с ключевого кадра', () => {
  const ring = [];
  for (let s = 0; s <= 200; s++) { ring.push({ ts: s * 1e6, key: s % 2 === 0 }); trim(ring, 60e6); }
  assert.ok(ring[0].key);
  const len = ring.at(-1).ts - ring[0].ts;
  assert.ok(len >= 60e6 && len <= 62e6, String(len));
  assert.ok(shouldRecord('always', false) && shouldRecord('game', true));
  assert.ok(!shouldRecord('game', false) && !shouldRecord('off', true));
});

test('повтор: сохранить, посмотреть, удалить', async () => {
  const { server, url } = await startServer(0);
  try {
    const token = (await (await fetch(url)).text()).match(/wtl-token" content="(\w+)"/)[1];
    const body = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4]);
    const send = (b, t = token) => fetch(url + 'api/replay-save', { method: 'POST', headers: { 'X-WTL-Token': t }, body: b });
    assert.equal((await send(body, 'x')).status, 403);
    assert.equal((await send(Buffer.from('not a video'))).status, 502);
    const { name } = await (await send(body)).json();
    assert.equal((await (await fetch(url + 'api/replays')).json()).items[0].name, name);
    const r = await fetch(url + 'replay?name=' + name, { headers: { range: 'bytes=0-3' } });
    assert.equal(r.status, 206);
    assert.equal((await fetch(url + 'replay?name=..%2Fpresets.json')).status, 404);
    await fetch(url + 'api/replay-delete', { method: 'POST', headers: { 'X-WTL-Token': token }, body: JSON.stringify({ name }) });
    assert.equal((await (await fetch(url + 'api/replays')).json()).items.length, 0);
    assert.equal((await fetch(url + 'webm-muxer.js')).status, 200);
  } finally { server.close(); }
});
