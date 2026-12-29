'use strict';
// Обложка из самого аудиофайла: ID3v2 (mp3), FLAC, Ogg/Opus (METADATA_BLOCK_PICTURE), MP4 (covr)
const fs = require('fs');

const LIMIT = 6 * 1024 * 1024;
const sniff = (b) => (b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b.toString('latin1', 1, 4) === 'PNG' ? 'image/png'
  : b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : '');
const image = (data) => (data && sniff(data) ? { type: sniff(data), data } : null);

// блок PICTURE из FLAC: тип, mime, описание, 4 числа, длина, картинка
function flacPicture(b) {
  let o = 4;
  o += 4 + b.readUInt32BE(o);
  o += 4 + b.readUInt32BE(o) + 16;
  return b.subarray(o + 4, o + 4 + b.readUInt32BE(o));
}

function id3(b) {
  const size = (o) => (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3];
  const ver = b[3];
  const end = Math.min(b.length, 10 + size(6));
  for (let o = 10; o + 10 < end;) {
    const id = b.toString('latin1', o, o + 4);
    const len = ver === 4 ? size(o + 4) : b.readUInt32BE(o + 4);
    if (!len || id === '\0\0\0\0') break;
    if (id === 'APIC') {
      const f = b.subarray(o + 10, o + 10 + len);
      const wide = f[0] === 1 || f[0] === 2;
      let p = f.indexOf(0, 1) + 2; // mime\0 и тип картинки
      if (wide) { while (p + 1 < f.length && (f[p] || f[p + 1])) p += 2; p += 2; } else p = f.indexOf(0, p) + 1;
      return f.subarray(p);
    }
    o += 10 + len;
  }
  return null;
}

function flac(b) {
  for (let o = 4; o + 4 <= b.length;) {
    const type = b[o] & 0x7f;
    const len = b.readUIntBE(o + 1, 3);
    if (type === 6) return flacPicture(b.subarray(o + 4, o + 4 + len));
    if (b[o] & 0x80) break;
    o += 4 + len;
  }
  return null;
}

function ogg(b) {
  const chunks = []; // склеиваем страницы, иначе заголовки разрывают длинный комментарий
  for (let o = 0; o + 27 < b.length && b.toString('latin1', o, o + 4) === 'OggS';) {
    const segs = b[o + 26];
    let len = 0;
    for (let i = 0; i < segs; i++) len += b[o + 27 + i];
    chunks.push(b.subarray(o + 27 + segs, o + 27 + segs + len));
    o += 27 + segs + len;
  }
  const all = Buffer.concat(chunks);
  const tag = 'METADATA_BLOCK_PICTURE=';
  const at = all.indexOf(tag, 0, 'latin1');
  if (at < 4) return null;
  const len = all.readUInt32LE(at - 4) - tag.length;
  return flacPicture(Buffer.from(all.toString('latin1', at + tag.length, at + tag.length + len), 'base64'));
}

function mp4(b) {
  const at = b.indexOf('covr', 0, 'latin1');
  if (at < 0 || b.toString('latin1', at + 8, at + 12) !== 'data') return null;
  return b.subarray(at + 20, at + 4 + b.readUInt32BE(at + 4));
}

function read(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const chunk = (from, len) => { const b = Buffer.alloc(len); fs.readSync(fd, b, 0, len, from); return b; };
    const b = chunk(0, Math.min(size, LIMIT));
    const magic = b.toString('latin1', 0, 4);
    if (magic.startsWith('ID3')) return image(id3(b));
    if (magic === 'fLaC') return image(flac(b));
    if (magic === 'OggS') return image(ogg(b));
    if (b.toString('latin1', 4, 8) === 'ftyp') return image(mp4(b) || (size > LIMIT ? mp4(chunk(size - LIMIT, LIMIT)) : null));
    return null;
  } catch { return null; } finally { if (fd !== undefined) fs.closeSync(fd); }
}

module.exports = { read };
