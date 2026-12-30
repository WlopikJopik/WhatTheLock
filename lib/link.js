'use strict';
// Mod Link: два лаунчера. Скачал мод — другу придёт предложение.
// Передаётся только номер мода на GameBanana, сами файлы друг качает оттуда же.
// Три пути: по одному коду через ntfy.sh (lib/ntfy.js), по ссылке через свой сервер
// Bolthole (lib/remote.js) и напрямую по адресу в своей сети.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const sys = require('./system');
const ntfy = require('./ntfy');
const remote = require('./remote');

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const rnd = (n = 24) => crypto.randomBytes(n).toString('hex');
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, n);
const file = () => path.join(sys.appDataDir(), 'link.json');

function load() {
  let c = {};
  try { c = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { /* первый запуск */ }
  return { on: Boolean(c.on), name: c.name || clean(os.userInfo().username, 32) || 'WTL', peers: c.peers || [], inbox: c.inbox || [], outbox: c.outbox || [], got: c.got || [], since: c.since || 0, seen: c.seen || [] };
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
  if (url.includes('#k=')) return remote.post(url, pathname, body, key);
  const r = await fetch(url + pathname, {
    method: 'POST', body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(5000),
    headers: { 'Content-Type': 'application/json', ...(key && { Authorization: 'Bearer ' + key }) },
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

// ── входящие запросы от друга. takeCode проверяет и сжигает одноразовый код ──
function incoming(route, body, auth, from, takeCode) {
  const c = load();
  if (!c.on) return [403, { error: 'off' }];
  if (route === 'pair') {
    if (!takeCode(body.code)) return [403, { error: 'bad_code' }];
    // через свой сервер друг присылает обратную ссылку, в локальной сети берём его адрес
    const back = typeof body.back === 'string' && /^https?:\/\/[^\s#]{1,200}#k=[A-Za-z0-9_-]{43}$/.test(body.back) ? body.back : '';
    const url = back && remote.relayUrl(back.split('#')[0]) ? back : peerUrl(from.replace(/^::ffff:/, ''), Number(body.port) || 0);
    const theirs = clean(body.key, 64);
    if (!url || !/^[0-9a-f]{48}$/.test(theirs)) return [400, { error: 'bad_request' }];
    const key = rnd();
    c.peers = [...c.peers.filter((p) => p.url !== url), { id: rnd(8), name: clean(body.name, 32) || url, url, sendKey: theirs, recvHash: sha(key) }].slice(-5);
    save(c);
    return [200, { key, name: c.name }];
  }
  const peer = c.peers.find((p) => p.recvHash === sha(auth));
  if (!peer) return [401, { error: 'not_paired' }];
  return apply(c, peer, route, body);
}

// предложение мода или ответ на него, уже от проверенного друга
function apply(c, peer, route, body) {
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

const addPeer = (c, peer) => { c.peers = [...c.peers.filter((p) => p.name !== peer.name || p.kind !== peer.kind), peer].slice(-5); };

// address: пусто — через ntfy по одному коду; ссылка — через свой сервер; иначе адрес в сети
async function connect(address, code, port, opts = {}) {
  address = String(address || '').trim();
  if (!address) return connectNtfy(code, opts);
  const bolt = address.includes('#k=');
  if (bolt && !(await remote.parseLink(address))) throw new Error('Ссылка друга неполная или неверная');
  const url = bolt ? address : peerUrl(address, port);
  if (!url) throw new Error('Неверный адрес');
  const key = rnd();
  let d;
  try { d = await call(url, 'link/pair', { code, port, name: load().name, key, ...(bolt && { back: opts.back }) }); } catch (e) {
    throw new Error(/403/.test(e.message) ? 'Код не подошёл или уже сгорел' : 'Друг не отвечает: проверь адрес и что у него включён Mod Link');
  }
  change((c) => {
    c.peers = c.peers.filter((p) => p.url !== url);
    addPeer(c, { id: rnd(8), name: clean(d.name, 32) || 'WTL', kind: bolt ? 'bolt' : 'lan', url, sendKey: clean(d.key, 64), recvHash: sha(key) });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const digits = (code) => String(code || '').replace(/\D/g, '');

// я ввёл код друга: здороваюсь в топике этого кода и жду ответ
async function connectNtfy(code, { wait = 20000, every = 1500 } = {}) {
  code = digits(code);
  if (code.length !== 8) throw new Error('В коде восемь цифр');
  const topic = ntfy.pairTopic(code);
  const ck = ntfy.codeKey(code);
  const mine = ntfy.keyPair();
  try { await ntfy.publish(topic, ntfy.seal(ck, topic, { t: 'hello', name: load().name, pub: mine.pub })); } catch {
    throw new Error('ntfy.sh не отвечает: проверь интернет или VPN');
  }
  for (const end = Date.now() + wait; Date.now() < end;) {
    await sleep(every);
    const list = await ntfy.read([topic], '2m').catch(() => []);
    for (const m of list) {
      const d = ntfy.open(ck, topic, m.message);
      if (!d || d.t !== 'welcome') continue;
      const key = ntfy.shared(mine.privateKey, d.pub);
      change((c) => addPeer(c, { id: rnd(8), name: clean(d.name, 32) || 'WTL', kind: 'ntfy', key, side: 'a' }));
      return;
    }
  }
  throw new Error('Друг не ответил: проверь код и что у него открыт лаунчер с включённым Mod Link');
}

// я показываю код: жду друга, пока код жив. alive() говорит, не сменили ли код
async function host(code, alive, { every = 2000 } = {}) {
  const topic = ntfy.pairTopic(code);
  const ck = ntfy.codeKey(code);
  while (alive()) {
    await sleep(every);
    const list = await ntfy.read([topic], '2m').catch(() => []);
    for (const m of list) {
      const d = ntfy.open(ck, topic, m.message);
      if (!d || d.t !== 'hello' || !alive()) continue;
      let key;
      const mine = ntfy.keyPair();
      try { key = ntfy.shared(mine.privateKey, d.pub); } catch { continue; }
      await ntfy.publish(topic, ntfy.seal(ck, topic, { t: 'welcome', name: load().name, pub: mine.pub }));
      change((c) => addPeer(c, { id: rnd(8), name: clean(d.name, 32) || 'WTL', kind: 'ntfy', key, side: 'b' }));
      return true;
    }
  }
  return false;
}

const other = (side) => (side === 'a' ? 'b' : 'a');
async function send(peer, route, body) {
  if (peer.kind !== 'ntfy') return call(peer.url, 'link/' + route, body, peer.sendKey);
  const topic = ntfy.inbox(peer.key, other(peer.side));
  return ntfy.publish(topic, ntfy.seal(Buffer.from(peer.key, 'hex'), topic, { route, ...body }));
}

// забрать то, что друзья прислали через ntfy
async function poll() {
  const c0 = load();
  const peers = c0.peers.filter((p) => p.kind === 'ntfy');
  if (!c0.on || !peers.length) return;
  const byTopic = new Map(peers.map((p) => [ntfy.inbox(p.key, p.side), p.id]));
  const list = await ntfy.read([...byTopic.keys()], c0.since || '12h');
  if (!list.length) return;
  change((c) => {
    for (const m of list) {
      c.since = Math.max(c.since, Number(m.time) || 0);
      const peer = c.peers.find((p) => p.id === byTopic.get(m.topic));
      if (!peer || c.seen.includes(m.id)) continue;
      c.seen = [...c.seen, m.id].slice(-100);
      const d = ntfy.open(Buffer.from(peer.key, 'hex'), m.topic, m.message);
      if (d && (d.route === 'offer' || d.route === 'answer')) apply(c, peer, d.route, d);
    }
  });
}

async function deliver(oid) {
  const c = load();
  const o = c.outbox.find((x) => x.oid === oid);
  const peer = o && c.peers.find((p) => p.id === o.peer);
  if (!peer) return;
  let state = 'sent';
  try { await send(peer, 'offer', { oid, mod: o.mod }); } catch { state = 'failed'; }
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
  if (peer) await send(peer, 'answer', { oid, accepted }).catch(() => {});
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

module.exports = { incoming, host, poll, connect, installed, answer, resend, dismiss, unlink, setOn, setName, state, peerUrl };
