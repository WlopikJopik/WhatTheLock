'use strict';
// Телефон через Telegram: пользователь заводит своего бота у @BotFather и вставляет токен.
// Бот слушается только одного чата — того, что прислал одноразовый код из лаунчера.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sys = require('./system');
const { net } = require('./util');
const mods = require('./mods');
const install = require('./install');

const TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{30,64}$/;
const CODE_TTL = 60000;
const MAX_TRIES = 5;

const cfgFile = () => path.join(sys.appDataDir(), 'telegram.json');
function load() {
  try {
    const c = JSON.parse(fs.readFileSync(cfgFile(), 'utf8'));
    return { proxy: parseProxy(c.proxy) ? c.proxy : '', token: TOKEN_RE.test(c.token) ? c.token : '', bot: String(c.bot || ''), chat: Number(c.chat) || 0, offset: Number(c.offset) || 0 };
  } catch { return { proxy: '', token: '', bot: '', chat: 0, offset: 0 }; }
}

// «socks5://хост:порт» или «http://логин:пароль@хост:порт». Chromium не умеет пароль для SOCKS
function parseProxy(s) {
  const m = /^(https?|socks5):\/\/(?:([^\s:@/]{1,100}):([^\s@/]{1,100})@)?([A-Za-z0-9.-]{1,253}):(\d{1,5})\/?$/.exec(String(s || '').trim());
  if (!m || Number(m[5]) > 65535 || (m[1] === 'socks5' && m[2])) return null;
  return { rule: `${m[1]}://${m[4]}:${m[5]}`, user: m[2] ? decodeURIComponent(m[2]) : '', pass: m[3] ? decodeURIComponent(m[3]) : '' };
}
function save(c) {
  fs.mkdirSync(path.dirname(cfgFile()), { recursive: true });
  fs.writeFileSync(cfgFile(), JSON.stringify(c), { mode: 0o600 });
}

let pending = null; // { code, until, tries }
let failed = '';
let run = 0;        // номер текущего цикла опроса; смена номера его останавливает
let abort = null;

async function api(token, method, body = {}, signal) {
  let d;
  try {
    const url = `https://api.telegram.org/bot${token}/${method}`;
    const opts = {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      signal: signal || AbortSignal.timeout(15000),
    };
    const proxy = parseProxy(load().proxy);
    // с заданным прокси напрямую не ходим вообще
    if (proxy && !net.proxyFetch) throw new Error('no proxy support');
    const r = await (proxy ? net.proxyFetch(url, opts, proxy) : net.fetch(url, opts));
    d = await r.json();
  } catch { throw new Error('net'); } // в тексте сетевой ошибки может быть адрес с токеном — не показываем
  if (!d.ok) throw new Error(d.error_code === 401 || d.error_code === 404 ? 'bad_token' : 'telegram');
  return d.result;
}

const say = (c, text, extra = {}) => api(c.token, 'sendMessage', { chat_id: c.chat, text, ...extra }).catch(() => {});

async function notify(text) {
  const c = load();
  if (c.token && c.chat) await say(c, text);
}

const HELP = 'Я напишу, когда начнётся матч (нужен WTL Helper). Пришли ссылку на мод с GameBanana, и я предложу поставить его на ПК.';

async function doInstall(c, id) {
  try {
    const job = await install.start(id, 0);
    await say(c, 'Ставлю…');
    for (let i = 0; i < 600; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const j = install.jobPublic(job);
      if (j.stage === 'done') return say(c, 'Готово, мод установлен.');
      if (j.stage === 'error') return say(c, 'Не получилось: ' + (j.error || 'ошибка установки'));
      if (j.stage === 'choose') return say(c, 'У мода несколько вариантов: выбери нужный в лаунчере на ПК.');
    }
  } catch (e) {
    await say(c, 'Не получилось: ' + (e.msg || e.message));
  }
  return null;
}

async function handle(u) {
  const c = load();
  const q = u.callback_query;
  if (q) {
    if (!c.chat || q.from?.id !== c.chat) return;
    await api(c.token, 'answerCallbackQuery', { callback_query_id: q.id }).catch(() => {});
    // кнопки одноразовые
    await api(c.token, 'editMessageReplyMarkup', { chat_id: c.chat, message_id: q.message?.message_id }).catch(() => {});
    const m = /^i:(\d{1,9})$/.exec(q.data || '');
    if (m) doInstall(c, Number(m[1])); // долго: опрос не ждёт
    return;
  }
  const msg = u.message;
  if (!msg || msg.chat?.type !== 'private' || typeof msg.text !== 'string') return;
  const text = msg.text.trim();
  if (msg.chat.id !== c.chat) {
    if (pending && Date.now() >= pending.until) pending = null;
    const digits = /^(\d{4})[- ]?(\d{4})$/.exec(text);
    if (!pending || !digits) return; // чужим не отвечаем
    if (digits[1] + digits[2] !== pending.code) {
      if (++pending.tries >= MAX_TRIES) pending = null;
      return;
    }
    pending = null;
    save({ ...c, chat: msg.chat.id });
    await say({ ...c, chat: msg.chat.id }, 'Привязано к лаунчеру. ' + HELP);
    return;
  }
  const link = /gamebanana\.com\/mods\/(\d{1,9})/i.exec(text);
  if (!link) { await say(c, HELP); return; }
  try {
    const d = await mods.detail(Number(link[1]));
    await say(c, `Поставить на ПК «${d.name}»${d.author ? ' от ' + d.author : ''}?`, {
      reply_markup: { inline_keyboard: [[{ text: 'Установить', callback_data: `i:${d.id}` }, { text: 'Отмена', callback_data: 'no' }]] },
    });
  } catch {
    await say(c, 'Не нашёл такой мод для Deadlock.');
  }
}

async function loop(me) {
  while (me === run) {
    const c = load();
    if (!c.token) return;
    abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 40000);
    try {
      const list = await api(c.token, 'getUpdates', { offset: c.offset, timeout: 25, allowed_updates: ['message', 'callback_query'] }, abort.signal);
      if (me !== run) return;
      failed = '';
      for (const u of list) {
        save({ ...load(), offset: u.update_id + 1 });
        await handle(u);
      }
      if (!list.length) await new Promise((r) => setTimeout(r, 200));
    } catch (e) {
      if (me !== run) return;
      failed = e.message;
      if (e.message === 'bad_token') return;
      await new Promise((r) => setTimeout(r, 5000).unref());
    } finally { clearTimeout(timer); }
  }
}

function stop() {
  run++;
  abort?.abort();
}
function start() {
  stop();
  failed = '';
  if (load().token) loop(run);
}

function state() {
  const c = load();
  if (pending && Date.now() >= pending.until) pending = null;
  const p = parseProxy(c.proxy);
  return {
    proxy: p ? p.rule : '',
    on: Boolean(c.token), bot: c.bot, linked: Boolean(c.chat), error: failed,
    code: pending ? pending.code.slice(0, 4) + '-' + pending.code.slice(4) : '',
    left: pending ? Math.ceil((pending.until - Date.now()) / 1000) : 0,
  };
}

async function setToken(token) {
  token = String(token || '').trim();
  if (!TOKEN_RE.test(token)) throw new Error('Это не похоже на токен бота');
  let me;
  try { me = await api(token, 'getMe'); } catch (e) {
    throw new Error(e.message === 'bad_token' ? 'Telegram не принял токен' : 'Telegram не отвечает: проверь интернет, VPN или прокси');
  }
  save({ proxy: load().proxy, token, bot: String(me.username || ''), chat: 0, offset: 0 });
  newCode();
  start();
  return state();
}
function setProxy(value) {
  value = String(value || '').trim();
  if (value && !parseProxy(value)) throw new Error('Нужно socks5://хост:порт или http://логин:пароль@хост:порт (MTProto не подходит)');
  save({ ...load(), proxy: value });
  start();
  return state();
}
function newCode() {
  pending = { code: String(crypto.randomInt(1e8)).padStart(8, '0'), until: Date.now() + CODE_TTL, tries: 0 };
  return state();
}
function forget() {
  stop();
  pending = null;
  failed = '';
  const { proxy } = load();
  try { fs.unlinkSync(cfgFile()); } catch { /* уже нет */ }
  if (proxy) save({ proxy, token: '', bot: '', chat: 0, offset: 0 });
  return state();
}
async function test() {
  await notify('Тестовое уведомление от WhatTheLock');
  return state();
}

module.exports = { parseProxy, setProxy, state, setToken, newCode, forget, test, notify, start, stop, handle, linked: () => Boolean(load().chat) };
