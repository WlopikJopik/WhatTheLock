'use strict';
// Транспорт Mod Link через интернет: публичный ntfy.sh. Туда уходит только шифротекст (AES-256-GCM),
// имя топика выводится из секрета. Знакомство — по одноразовому коду, дальше общий ключ (X25519).
const crypto = require('crypto');

const base = () => (process.env.WTL_NTFY || 'https://ntfy.sh').replace(/\/+$/, '');
const sha = (s) => crypto.createHash('sha256').update(s).digest();
const mac = (key, s) => crypto.createHmac('sha256', key).update(s).digest('hex');

const pairTopic = (code) => 'wtl-p-' + sha('wtl-pair ' + code).toString('hex').slice(0, 32);
// ключ из кода нарочно медленный: подобрать восемь цифр на лету должно быть дорого
const codeKey = (code) => crypto.scryptSync(code, 'wtl-mod-link', 32, { N: 1 << 15, maxmem: 64 << 20 });
const inbox = (key, side) => 'wtl-' + mac(Buffer.from(key, 'hex'), 'to ' + side).slice(0, 40);

function seal(key, topic, data) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(topic));
  const body = Buffer.concat([c.update(JSON.stringify(data), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
function open(key, topic, text) {
  try {
    const b = Buffer.from(String(text), 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
    d.setAAD(Buffer.from(topic));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
  } catch { return null; }
}

function keyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('x25519');
  return { pub: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'), privateKey };
}
function shared(privateKey, theirPub) {
  const publicKey = crypto.createPublicKey({ key: Buffer.from(String(theirPub), 'base64'), type: 'spki', format: 'der' });
  return sha(Buffer.concat([Buffer.from('wtl-link '), crypto.diffieHellman({ privateKey, publicKey })])).toString('hex');
}

async function publish(topic, text) {
  const r = await fetch(`${base()}/${topic}`, { method: 'POST', body: text, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
}
// накопившиеся сообщения (ntfy хранит их 12 часов)
async function read(topics, since) {
  const r = await fetch(`${base()}/${topics.join(',')}/json?poll=1&since=${encodeURIComponent(since)}`, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return (await r.text()).split('\n').flatMap((line) => {
    try { const m = JSON.parse(line); return m.event === 'message' ? [m] : []; } catch { return []; }
  });
}

module.exports = { pairTopic, codeKey, inbox, seal, open, keyPair, shared, publish, read };
