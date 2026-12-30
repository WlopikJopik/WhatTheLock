'use strict';
// Связь с телефоном по домашней сети. Отдельный маленький сервер: наружу торчат только
// привязка по одноразовому коду и лента событий, остальной лаунчер остаётся на 127.0.0.1.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const sys = require('./system');
const link = require('./link');
const telegram = require('./telegram');
const remote = require('./remote');
const { createApi } = require('./mobile');

const PORT = Number(process.env.WTL_PHONE_PORT) || 47800;
const CODE_TTL = 60000;
const MAX_TRIES = 5;
const MAX_PHONES = 5;

const cfgFile = () => path.join(sys.appDataDir(), 'phone.json');
function load() {
  try {
    const c = JSON.parse(fs.readFileSync(cfgFile(), 'utf8'));
    return { on: Boolean(c.on), phones: Array.isArray(c.phones) ? c.phones : [] };
  } catch { return { on: false, phones: [] }; }
}
function save(c) {
  fs.mkdirSync(path.dirname(cfgFile()), { recursive: true });
  fs.writeFileSync(cfgFile(), JSON.stringify(c), { mode: 0o600 });
}
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

let server = null;
let pending = null; // { code, until, tries }
let failed = '';
let linkPending = null; // отдельный код для Mod Link, чтобы телефонный не подошёл другу
let lastId = 0;
const events = [];
const seenMatches = new Set();

function push(type, data = {}) {
  events.push({ id: ++lastId, type, at: Date.now(), ...data });
  if (events.length > 20) events.shift();
}

// одноразовый код: живёт минуту, после привязки или пяти ошибок сгорает
function newCode() {
  const n = String(crypto.randomInt(1e8)).padStart(8, '0');
  pending = { code: n, until: Date.now() + CODE_TTL, tries: 0 };
  return status();
}
const liveCode = () => {
  if (pending && Date.now() >= pending.until) pending = null;
  return pending;
};

function pair(code) {
  const p = liveCode();
  if (!p) return null;
  if (String(code).replace(/\D/g, '') !== p.code) {
    if (++p.tries >= MAX_TRIES) pending = null;
    return null;
  }
  pending = null;
  const key = crypto.randomBytes(24).toString('hex');
  const c = load();
  c.phones = [...c.phones, { hash: sha(key), added: Date.now() }].slice(-MAX_PHONES);
  save(c);
  return key;
}

// лента событий для телефона; без since он только узнаёт, откуда читать: старые матчи не пищат заново
const feed = (since) => ({ last: lastId, events: since === null ? [] : events.filter((e) => e.id > since || since > lastId) });
const mobile = createApi(feed);

const isLoopback = (a) => a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
function reply(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

const format = (n) => n.slice(0, 4) + '-' + n.slice(4);
const freshCode = () => ({ code: String(crypto.randomInt(1e8)).padStart(8, '0'), until: Date.now() + CODE_TTL, tries: 0 });

function takeLinkCode(code) {
  const p = linkPending;
  if (!p || Date.now() >= p.until) return false;
  if (String(code).replace(/\D/g, '') !== p.code) {
    if (++p.tries >= MAX_TRIES) linkPending = null;
    return false;
  }
  linkPending = null;
  return true;
}

function handle(req, res) {
  const u = new URL(req.url, 'http://x');
  const route = u.pathname.match(/^\/link\/(pair|offer|answer)$/);
  if (req.method === 'POST' && route) {
    let body = '';
    req.on('data', (d) => { body += d; if (body.length > 2000) req.destroy(); });
    req.on('end', () => {
      let data = {};
      try { data = JSON.parse(body) || {}; } catch { /* пустое тело */ }
      const key = String(req.headers.authorization || '').replace(/^Bearer /, '');
      reply(res, ...link.incoming(route[1], data, key, req.socket.remoteAddress || '', takeLinkCode));
    });
    return;
  }
  if (req.method === 'GET' && u.pathname === '/') return reply(res, 200, fs.readFileSync(path.join(__dirname, '..', 'public', 'phone.html'), 'utf8'), 'text/html');
  // сигнал от хэлпера в игре: только с этого же ПК
  if (req.method === 'GET' && u.pathname === '/helper/match') {
    const id = u.searchParams.get('match_id') || '';
    if (!isLoopback(req.socket.remoteAddress) || !/^[1-9]\d{0,19}$/.test(id)) return reply(res, 403, '<title>WTL|no</title>', 'text/html');
    if (!seenMatches.has(id)) { seenMatches.add(id); push('match', { match: id }); telegram.notify('Матч начался!'); }
    return reply(res, 200, '<title>WTL|ok</title>', 'text/html');
  }
  if (req.method === 'POST' && u.pathname === '/pair') {
    let body = '';
    req.on('data', (d) => { body += d; if (body.length > 200) req.destroy(); });
    req.on('end', () => {
      let code = '';
      try { code = JSON.parse(body).code; } catch { /* пустой код */ }
      const key = pair(code);
      reply(res, key ? 200 : 403, key ? { key } : { error: 'bad_code' });
    });
    return;
  }
  if (req.method === 'GET' && u.pathname === '/events') {
    const key = String(req.headers.authorization || '').replace(/^Bearer /, '');
    if (!load().phones.some((p) => p.hash === sha(key))) return reply(res, 401, { error: 'not_paired' });
    return reply(res, 200, feed(u.searchParams.has('since') ? Number(u.searchParams.get('since')) : null));
  }
  if (u.pathname.startsWith('/m/') && (req.method === 'GET' || req.method === 'POST')) {
    const key = String(req.headers.authorization || '').replace(/^Bearer /, '');
    if (!load().phones.some((p) => p.hash === sha(key))) return reply(res, 401, { error: 'not_paired' });
    let body = '';
    req.on('data', (d) => { body += d; if (body.length > 4000) req.destroy(); });
    req.on('end', async () => {
      let data = {};
      try { data = JSON.parse(body) || {}; } catch { /* пустое тело */ }
      reply(res, ...(await mobile(req.method, u.pathname, u.searchParams, data)));
    });
    return;
  }
  return reply(res, 404, { error: 'not_found' });
}

function listen() {
  if (server) return;
  failed = '';
  const s = http.createServer(handle);
  s.on('error', (e) => { failed = e.code || e.message; server = null; });
  s.listen(PORT, '0.0.0.0');
  server = s;
}
function close() {
  if (server) { server.close(); server.closeAllConnections?.(); }
  server = null;
  pending = null;
  linkPending = null;
}
// порт открыт, только пока включён телефон, Mod Link или бот (ему нужен сигнал хэлпера)
let poller = null;
let remoteFailed = '';
const onLink = (route, data, key) => link.incoming(route, data, key, '', takeLinkCode);
function sync() {
  const phoneOn = load().on;
  const linkOn = link.state().on;
  if (phoneOn || linkOn || telegram.state().on) listen(); else close();
  clearInterval(poller);
  poller = linkOn && !process.env.NODE_TEST_CONTEXT ? setInterval(() => link.poll().catch(() => {}), 10000) : null;
  poller?.unref();
  remoteFailed = '';
  return remote.sync({ phoneOn, linkOn, api: mobile, onLink }).catch((e) => { remoteFailed = e.message; });
}

function linkStatus() {
  const s = link.state();
  if (linkPending && Date.now() >= linkPending.until) linkPending = null;
  return { ...s, address: s.on ? addresses()[0] || '' : '', error: failed, invite: remote.linkOf('friend'), remote: remote.stateOf('friend'),
    code: linkPending ? format(linkPending.code) : '', left: linkPending ? Math.ceil((linkPending.until - Date.now()) / 1000) : 0 };
}
const linkSet = (on) => { link.setOn(on); sync(); return linkStatus(); };
function linkCode() {
  linkPending = freshCode();
  const mine = linkPending;
  // друг может прийти и через ntfy: слушаем топик этого кода, пока он жив
  link.host(mine.code, () => linkPending === mine && Date.now() < mine.until)
    .then((joined) => { if (joined && linkPending === mine) linkPending = null; })
    .catch(() => {});
  return linkStatus();
}
const linkConnect = async (address, code) => {
  await link.connect(address, code, PORT, { back: remote.linkOf('friend') });
  return linkStatus();
};

// ── через интернет ──
function remoteStatus() {
  const c = remote.load();
  return { relay: c.relay, hasAuth: Boolean(c.auth), state: remote.stateOf('phone'), link: remote.linkOf('phone'), error: remoteFailed };
}
async function remoteSet(relay, auth) {
  remote.setRelay(relay, auth);
  await sync();
  return remoteStatus();
}
async function remoteReset() {
  remote.reset('phone');
  await sync();
  return remoteStatus();
}

// сначала обычные домашние адреса, виртуальные сети вроде docker в конец
function addresses() {
  const list = Object.entries(os.networkInterfaces())
    .flatMap(([name, a]) => (a || []).filter((x) => x.family === 'IPv4' && !x.internal).map((x) => ({ name, ip: x.address })));
  const rank = (x) => (/docker|veth|virbr|br-|vmnet|vbox|tun|tap|wg/i.test(x.name) ? 2 : /^192\.168\./.test(x.ip) ? 0 : 1);
  return list.sort((a, b) => rank(a) - rank(b)).map((x) => `http://${x.ip}:${PORT}/`);
}

function status() {
  const c = load();
  const p = liveCode();
  return {
    on: c.on, error: failed, phones: c.phones.length, urls: c.on ? addresses() : [],
    code: p ? p.code.slice(0, 4) + '-' + p.code.slice(4) : '', left: p ? Math.ceil((p.until - Date.now()) / 1000) : 0,
  };
}

function setOn(on) {
  const c = load();
  c.on = Boolean(on);
  save(c);
  if (!c.on) pending = null;
  sync();
  return status();
}
function forget() {
  const c = load();
  c.phones = [];
  save(c);
  return status();
}
const test = () => { push('test'); return status(); };
const init = () => sync();

module.exports = { remoteStatus, remoteSet, remoteReset, feed, linkStatus, linkSet, linkCode, linkConnect, init, status, setOn, newCode, forget, test, close, PORT };
