'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

// два «компьютера»: у каждого своя папка настроек и свой порт, второй живёт в отдельном процессе
test('Mod Link: привязка по коду, предложение, отказ, повтор и согласие', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wtl_link_'));
  const { fork } = require('child_process');
  const agent = path.join(tmp, 'agent.js');
  fs.writeFileSync(agent, `const lib=${JSON.stringify(path.join(__dirname, '..', 'lib'))};
    const phone=require(lib+'/phone'), link=require(lib+'/link');
    process.on('message', async ([id, mod, fn, args]) => {
      try { process.send([id, await (mod === 'phone' ? phone : link)[fn](...args)]); }
      catch (e) { process.send([id, { error: e.message }]); }
    });`);
  let n = 0;
  const peer = (name, port) => {
    const dir = path.join(tmp, name);
    const p = fork(agent, { env: { ...process.env, HOME: dir, XDG_CONFIG_HOME: dir, APPDATA: dir, WTL_PHONE_PORT: String(port) } });
    return { p, port, run: (mod, fn, ...args) => new Promise((resolve) => {
      const id = ++n;
      const on = ([got, value]) => { if (got === id) { p.off('message', on); resolve(value); } };
      p.on('message', on);
      p.send([id, mod, fn, args]);
    }) };
  };
  // порты берём у системы: на Windows часть диапазона зарезервирована и не открывается
  const freePort = () => new Promise((resolve) => {
    const s = require('net').createServer().listen(0, '0.0.0.0', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
  const a = peer('a', await freePort());
  const b = peer('b', await freePort());
  t.after(() => { a.p.kill(); b.p.kill(); fs.rmSync(tmp, { recursive: true, force: true }); });

  await a.run('phone', 'linkSet', true);
  await b.run('phone', 'linkSet', true);
  const { code } = await a.run('phone', 'linkCode');
  // порт друга по умолчанию совпадает с нашим, здесь он задан явно
  const joined = await b.run('phone', 'linkConnect', '127.0.0.1:' + a.port, code);
  assert.equal(joined.error, undefined);
  assert.equal(joined.peers.length, 1);
  assert.equal((await a.run('phone', 'linkStatus')).peers.length, 1);

  await a.run('link', 'installed', { id: 7, idx: 0, name: 'Asbest Rem' });
  let inbox = (await b.run('link', 'state')).inbox;
  assert.equal(inbox[0].mod.name, 'Asbest Rem');
  await b.run('link', 'answer', inbox[0].oid, false);
  let out = (await a.run('link', 'state')).outbox;
  assert.equal(out[0].state, 'declined');
  await a.run('link', 'resend', out[0].oid);
  inbox = (await b.run('link', 'state')).inbox;
  await b.run('link', 'answer', inbox[0].oid, true);
  assert.equal((await a.run('link', 'state')).outbox[0].state, 'accepted');
  // принятый мод не отправляется обратно
  await b.run('link', 'installed', { id: 7, idx: 0, name: 'Asbest Rem' });
  assert.equal((await a.run('link', 'state')).inbox.length, 0);
});
