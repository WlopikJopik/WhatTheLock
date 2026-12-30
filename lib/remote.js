'use strict';
// Связь через интернет на Bolthole (vendor/bolthole, MIT): ПК сам подключается к Cloudflare Worker
// пользователя, телефон и друг приходят туда же. Всё, что идёт к API, зашифровано из конца в конец.
// Два отдельных кода: телефонный даёт управление модами, дружеский — только запросы Mod Link.
const fs = require('fs');
const path = require('path');
const sys = require('./system');

const PUBLIC = path.join(__dirname, '..', 'public');
const SDK = path.join(__dirname, '..', 'vendor', 'bolthole');
const sdk = () => import('../vendor/bolthole/index.js');

const file = () => path.join(sys.appDataDir(), 'remote.json');
function load() {
  try {
    const c = JSON.parse(fs.readFileSync(file(), 'utf8'));
    return { relay: String(c.relay || ''), auth: String(c.auth || ''), phone: String(c.phone || ''), friend: String(c.friend || '') };
  } catch { return { relay: '', auth: '', phone: '', friend: '' }; }
}
function save(c) {
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file(), JSON.stringify(c), { mode: 0o600 });
}

// только https; http разрешён для своего компьютера (проверки)
function relayUrl(s) {
  try {
    const u = new URL(String(s || '').trim());
    const local = ['127.0.0.1', 'localhost'].includes(u.hostname);
    if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) return '';
    if (u.username || u.password) return '';
    return (u.origin + u.pathname).replace(/\/+$/, '');
  } catch { return ''; }
}

const agents = {}; // kind → { agent, state, key }
let generation = 0;

function stopAgent(kind) {
  agents[kind]?.agent.stop();
  delete agents[kind];
}

async function startAgent(kind, relay, handler, isPublic) {
  const { Agent, newCode } = await sdk();
  const c = load();
  if (!c[kind]) { c[kind] = newCode(); save(c); }
  const key = relay + ' ' + c[kind] + ' ' + c.auth;
  if (agents[kind]?.key === key) return agents[kind];
  stopAgent(kind);
  const a = { key, state: 'connecting', url: '' };
  a.agent = new Agent({
    relay, code: c[kind], auth: c.auth || undefined, public: isPublic, name: 'WhatTheLock', fetch: handler,
    onStatus: (s) => { a.state = s.connected ? 'connected' : s.error?.permanent ? 'refused' : 'error'; },
  });
  agents[kind] = a;
  // телефону нужна страница, которую откроет браузер; другу — строка подключения для лаунчера
  a.url = isPublic ? `${await a.agent.publicURL()}#k=${c[kind]}` : a.agent.connString;
  a.agent.run().catch(() => { a.state = 'refused'; });
  return a;
}

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const asset = (f, type) => new Response(fs.readFileSync(f), { headers: { 'content-type': type + '; charset=utf-8', 'x-content-type-options': 'nosniff' } });

async function readJson(req, limit = 4000) {
  const text = await req.text();
  if (text.length > limit) return {};
  try { return JSON.parse(text) || {}; } catch { return {}; }
}

// без шифрования отдаём только саму страницу и SDK; всё остальное только по коду
function phoneHandler(api) {
  return async (req, info) => {
    const u = new URL(req.url);
    if (info.encrypted) {
      if (!u.pathname.startsWith('/m/')) return json(404, { error: 'not_found' });
      const [status, body] = await api(req.method, u.pathname, u.searchParams, req.method === 'POST' ? await readJson(req) : {});
      return json(status, body);
    }
    if (req.method !== 'GET') return json(403, { error: 'encrypted_only' });
    if (u.pathname === '/') return asset(path.join(PUBLIC, 'phone.html'), 'text/html');
    const m = u.pathname.match(/^\/sdk\/([a-z]+\.js)$/);
    if (m && fs.existsSync(path.join(SDK, m[1]))) return asset(path.join(SDK, m[1]), 'text/javascript');
    return json(404, { error: 'not_found' });
  };
}

function friendHandler(onLink) {
  return async (req, info) => {
    const m = new URL(req.url).pathname.match(/^\/link\/(pair|offer|answer)$/);
    if (!info.encrypted || req.method !== 'POST' || !m) return json(404, { error: 'not_found' });
    const [status, body] = onLink(m[1], await readJson(req), String(req.headers.get('authorization') || '').replace(/^Bearer /, ''));
    return json(status, body);
  };
}

const clients = new Map();
// POST другу по его ссылке
async function post(connString, pathname, body, key) {
  const { Client } = await sdk();
  let c = clients.get(connString);
  if (!c) { c = new Client(connString); clients.set(connString, c); }
  let timer;
  try {
    const r = await Promise.race([
      c.fetch('/' + pathname, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...(key && { authorization: 'Bearer ' + key }) } }),
      new Promise((_, no) => { timer = setTimeout(() => no(new Error('timeout')), 10000); }),
    ]);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } catch (e) {
    c.close();
    clients.delete(connString);
    throw e;
  } finally { clearTimeout(timer); }
}

async function parseLink(s) {
  const { parseConnString } = await sdk();
  try {
    const p = parseConnString(s);
    return relayUrl(p.relay) ? p : null;
  } catch { return null; }
}

/** Приводит агентов в соответствие с настройками: phoneOn/linkOn говорят, кто нужен. */
async function sync({ phoneOn, linkOn, api, onLink }) {
  const me = ++generation;
  const c = load();
  const relay = relayUrl(c.relay);
  const want = async (kind, on, handler, isPublic) => {
    if (me !== generation) return;
    if (!on || !relay) stopAgent(kind);
    else await startAgent(kind, relay, handler, isPublic);
  };
  await want('phone', phoneOn, phoneHandler(api), true);
  await want('friend', linkOn, friendHandler(onLink), false);
}

function setRelay(relay, auth) {
  const clean = String(relay || '').trim();
  if (clean && !relayUrl(clean)) throw new Error('Нужен адрес вида https://имя.workers.dev');
  const old = load();
  save({ ...old, relay: relayUrl(clean), auth: clean ? String(auth || '').trim().slice(0, 200) || old.auth : '' });
}
// новая ссылка: старая перестаёт работать
function reset(kind) {
  stopAgent(kind);
  save({ ...load(), [kind]: '' });
}
const linkOf = (kind) => (agents[kind] ? agents[kind].url : '');
const stateOf = (kind) => (agents[kind] ? agents[kind].state : 'off');
const stop = () => { generation++; stopAgent('phone'); stopAgent('friend'); for (const c of clients.values()) c.close(); clients.clear(); };

module.exports = { load, relayUrl, setRelay, reset, sync, post, parseLink, linkOf, stateOf, stop, phoneHandler };
