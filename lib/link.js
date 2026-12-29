'use strict';
// Mod Link: два лаунчера в одной сети (или в общей VPN). Скачал мод — другу придёт предложение.
// Передаётся только номер мода на GameBanana, сами файлы друг качает оттуда же.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const sys = require('./system');

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const rnd = (n = 24) => crypto.randomBytes(n).toString('hex');
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, n);
const file = () => path.join(sys.appDataDir(), 'link.json');

function load() {
  let c = {};
  try { c = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { /* первый запуск */ }
  return { on: Boolean(c.on), name: c.name || clean(os.userInfo().username, 32) || 'WTL', peers: c.peers || [], inbox: c.inbox || [], outbox: c.outbox || [], got: c.got || [] };
}
function save(c) {
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file(), JSON.stringify(c), { mode: 0o600 });
}
const change = (fn) => { const c = load(); const r = fn(c); save(c); return r; };

// адрес друга: «192.168.0.5» или «192.168.0.5:47800»
function peerUrl(address, port) {
  const m = String(address || '').trim().replace(/^https?:\/\//, '').replace(/\/$/, '').match(/^([a-z0-9.-]{1,253})(?::(\d{2,5}))?$/i);
  return m ? `http://${m[1]}:${m[2] || port}/` : '';
}

async function call(url, pathname, body, key) {
  const r = await fetch(url + pathname, {
    method: 'POST', body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(5000),
    headers: { 'Content-Type': 'application/json', ...(key && { Authorization: 'Bearer ' + key }) },
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

// ── входящие запросы от друга. takeCode проверяет и сжигает одноразовый код ──
function incoming(route, body, auth, remote, takeCode) {
  const c = load();
  if (!c.on) return [403, { error: 'off' }];
  if (route === 'pair') {
    if (!takeCode(body.code)) return [403, { error: 'bad_code' }];
    const url = peerUrl(remote.replace(/^::ffff:/, ''), Number(body.port) || 0);
    const theirs = clean(body.key, 64);
    if (!url || !/^[0-9a-f]{48}$/.test(theirs)) return [400, { error: 'bad_request' }];
    const key = rnd();
    c.peers = [...c.peers.filter((p) => p.url !== url), { id: rnd(8), name: clean(body.name, 32) || url, url, sendKey: theirs, recvHash: sha(key) }].slice(-5);
    save(c);
    return [200, { key, name: c.name }];
  }
  const peer = c.peers.find((p) => p.recvHash === sha(auth));
  if (!peer) return [401, { error: 'not_paired' }];
  const oid = clean(body.oid, 32);
  if (route === 'offer') {
    const id = Number(body.mod && body.mod.id);
    const idx = Number(body.mod && body.mod.idx);
    if (!oid || !(id > 0) || !(idx >= 0 && idx < 100)) return [400, { error: 'bad_request' }];
    c.inbox = [...c.inbox.filter((o) => !(o.peer === peer.id && o.mod.id === id)), { oid, peer: peer.id, mod: { id, idx, name: clean(body.mod.name, 120) } }].slice(-20);
    save(c);
    return [200, { ok: true }];
  }
  if (route === 'answer') {
    const o = c.outbox.find((x) => x.oid === oid && x.peer === peer.id);
    if (o) { o.state = body.accepted === true ? 'accepted' : 'declined'; save(c); }
    return [200, { ok: true }];
  }
  return [404, { error: 'not_found' }];
}

async function connect(address, code, port) {
  const url = peerUrl(address, port);
  if (!url) throw new Error('Неверный адрес');
  const key = rnd();
  let d;
  try { d = await call(url, 'link/pair', { code, port, name: load().name, key }); } catch (e) {
    throw new Error(/403/.test(e.message) ? 'Код не подошёл или уже сгорел' : 'Друг не отвечает: проверь адрес и что у него включён Mod Link');
  }
  change((c) => { c.peers = [...c.peers.filter((p) => p.url !== url), { id: rnd(8), name: clean(d.name, 32) || url, url, sendKey: clean(d.key, 64), recvHash: sha(key) }].slice(-5); });
}

async function deliver(oid) {
  const c = load();
  const o = c.outbox.find((x) => x.oid === oid);
  const peer = o && c.peers.find((p) => p.id === o.peer);
  if (!peer) return;
  let state = 'sent';
  try { await call(peer.url, 'link/offer', { oid, mod: o.mod }, peer.sendKey); } catch { state = 'failed'; }
  change((n) => { const x = n.outbox.find((y) => y.oid === oid); if (x && x.state === 'sending') x.state = state; });
}

// я поставил мод: предложить всем друзьям (кроме тех модов, что сами пришли от друга)
function installed(mod) {
  const c = load();
  if (!c.on || !c.peers.length || c.got.includes(mod.id)) return Promise.resolve();
  const fresh = c.peers.map((p) => ({ oid: rnd(12), peer: p.id, mod, state: 'sending' }));
  c.outbox = [...c.outbox.filter((o) => o.mod.id !== mod.id), ...fresh].slice(-30);
  save(c);
  return Promise.all(fresh.map((o) => deliver(o.oid)));
}

async function answer(oid, accepted) {
  const c = load();
  const o = c.inbox.find((x) => x.oid === oid);
  if (!o) return null;
  const peer = c.peers.find((p) => p.id === o.peer);
  c.inbox = c.inbox.filter((x) => x !== o);
  if (accepted) c.got = [...c.got, o.mod.id].slice(-200);
  save(c);
  if (peer) await call(peer.url, 'link/answer', { oid, accepted }, peer.sendKey).catch(() => {});
  return o.mod;
}

function resend(oid) {
  change((c) => { const o = c.outbox.find((x) => x.oid === oid); if (o) o.state = 'sending'; });
  return deliver(oid);
}
const dismiss = (oid) => change((c) => { c.outbox = c.outbox.filter((o) => o.oid !== oid); });
const unlink = (id) => change((c) => {
  c.peers = c.peers.filter((p) => p.id !== id);
  c.inbox = c.inbox.filter((o) => o.peer !== id);
  c.outbox = c.outbox.filter((o) => o.peer !== id);
});
const setOn = (on) => change((c) => { c.on = Boolean(on); });
const setName = (name) => change((c) => { c.name = clean(name, 32) || c.name; });

function state() {
  const c = load();
  const nameOf = (id) => (c.peers.find((p) => p.id === id) || {}).name || '?';
  return {
    on: c.on, name: c.name, peers: c.peers.map(({ id, name }) => ({ id, name })),
    inbox: c.inbox.map((o) => ({ oid: o.oid, from: nameOf(o.peer), mod: o.mod })),
    outbox: c.outbox.map((o) => ({ oid: o.oid, to: nameOf(o.peer), mod: o.mod, state: o.state })),
  };
}

module.exports = { incoming, connect, installed, answer, resend, dismiss, unlink, setOn, setName, state, peerUrl };
