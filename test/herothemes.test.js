'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.WTL_DATA_DIR = process.env.APPDATA = process.env.XDG_CONFIG_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'wtl-hero-'));

const HeroThemes = require('../public/herothemes.js');
const { startServer } = require('../server');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('темы героев: у каждой есть песня, палитра и карточка', () => {
  assert.deepEqual(HeroThemes.LIST.map((h) => h.id), ['shiv', 'drifter', 'seven', 'graves', 'silver', 'venator', 'victor', 'vindicta', 'rem']);
  const css = read('public/herothemes.css');
  const html = read('public/index.html');
  for (const h of HeroThemes.LIST) {
    assert.ok(fs.statSync(path.join(root, 'heromusic', h.file)).size > 100000, h.file);
    assert.ok(css.includes(`:root[data-hero=${h.id}]`), h.id);
    assert.ok(html.includes(`data-theme-btn="${h.theme}"`), h.theme);
    assert.equal(h.eq.length, 4);
  }
  assert.equal(HeroThemes.byTheme('normal'), null);
  assert.ok(JSON.parse(read('package.json')).build.extraResources.some((r) => r.from === 'heromusic'));
});

test('сервер отдаёт песню темы героя и ничего лишнего', async () => {
  const { server, url } = await startServer(0);
  try {
    for (const h of HeroThemes.LIST) {
      const list = await (await fetch(url + 'api/music?theme=' + h.theme)).json();
      assert.equal(list.length, 1);
      assert.equal(list[0].name, h.track);
      const r = await fetch(url + list[0].url.slice(1), { headers: { range: 'bytes=0-3' } });
      assert.equal(r.status, 206);
      assert.equal(r.headers.get('content-type'), 'audio/ogg');
      assert.equal(await r.text(), 'OggS');
    }
    for (const bad of ['seven.opus', '..%2Fpackage.json', '']) {
      assert.equal((await fetch(url + 'music?theme=hero-shiv&name=' + bad)).status, 404, bad);
    }
    for (const f of ['herothemes.js', 'herothemes.css', 'heroart.js']) assert.equal((await fetch(url + f)).status, 200, f);
  } finally { server.close(); }
});
