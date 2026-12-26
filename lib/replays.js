'use strict';
// Повторы (F10): готовые клипы лежат в %APPDATA%\WhatTheLock\replays
const fs = require('fs');
const path = require('path');
const sys = require('./system');

const NAME_RE = /^replay-\d{8}-\d{6}-\d{3}\.webm$/;
const MAX_SIZE = 200 * 1024 * 1024;
const KEEP = 30; // старые клипы удаляются, чтобы не забить диск

function dir() {
  const d = path.join(sys.appDataDir(), 'replays');
  fs.mkdirSync(d, { recursive: true });
  return d;
}
const names = () => fs.readdirSync(dir()).filter((n) => NAME_RE.test(n)).sort().reverse();
const list = () => ({ items: names().map((name) => ({ name, size: fs.statSync(path.join(dir(), name)).size })) });
const file = (name) => (names().includes(name) ? path.join(dir(), name) : '');

function save(data, now = new Date()) {
  if (!data.length || data.length > MAX_SIZE) throw new Error('Неверный размер повтора');
  if (data.length < 4 || data.readUInt32BE(0) !== 0x1a45dfa3) throw new Error('Это не webm');
  const p = (n, w = 2) => String(n).padStart(w, '0');
  const name = `replay-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}-${p(now.getMilliseconds(), 3)}.webm`;
  fs.writeFileSync(path.join(dir(), name), data);
  for (const old of names().slice(KEEP)) fs.rmSync(path.join(dir(), old), { force: true });
  return { name };
}

function remove(name) {
  const f = file(name);
  if (f) fs.rmSync(f, { force: true });
  return { ok: true };
}

module.exports = { dir, list, file, save, remove, KEEP };
