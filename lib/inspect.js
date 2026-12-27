'use strict';
// «Что меняет мод»: список заменяемых файлов и 3D-просмотр моделей и текстур.
// Модели Source 2 переводит в glTF сторонняя утилита Source 2 Viewer (MIT). Она большая,
// поэтому скачивается по кнопке, один раз, с проверкой контрольной суммы.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { pipeline } = require('stream/promises');
const { Readable } = require('stream');
const yauzl = require('yauzl');
const sys = require('./system');
const vpk = require('./vpk');
const mods = require('./mods');
const install = require('./install');
const { InstallError } = install;

const S2V_VER = '21.2';
const S2V = {
  linux: { file: 'cli-linux-x64.zip', exe: 'Source2Viewer-CLI', sha256: 'e097d2d69854fa28d2ae7bd3698de23fc922f64a89037abedb3ed8b34527f8ba' },
  win32: { file: 'cli-windows-x64.zip', exe: 'Source2Viewer-CLI.exe', sha256: 'baf2c34a5d6a7b8424a9f67444823871bdf585f3a3be8d1bd1c2e92974da41ba' },
};

const toolDir = () => path.join(sys.appDataDir(), 'tools', 's2v-' + S2V_VER);
function toolPath() {
  if (process.env.WTL_S2V) return process.env.WTL_S2V;
  const info = S2V[process.platform];
  const p = info && path.join(toolDir(), info.exe);
  return p && fs.existsSync(p) ? p : '';
}
const tool = { stage: 'idle', done: 0, total: 0, error: '' };
const toolStatus = () => ({ ready: Boolean(toolPath()), supported: Boolean(S2V[process.platform]), ...tool });

const unzipAll = (archive, out) => new Promise((resolve, reject) => {
  yauzl.open(archive, { lazyEntries: true }, (err, zip) => {
    if (err) return reject(err);
    zip.on('error', reject);
    zip.on('end', resolve);
    zip.on('entry', (entry) => {
      const name = path.basename(entry.fileName); // в архиве всё лежит плоско
      if (!name || entry.fileName.endsWith('/')) return zip.readEntry();
      zip.openReadStream(entry, (e, stream) => {
        if (e) return reject(e);
        pipeline(stream, fs.createWriteStream(path.join(out, name))).then(() => zip.readEntry(), reject);
      });
    });
    zip.readEntry();
  });
});

async function fetchTool() {
  const info = S2V[process.platform];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wtl_s2v_'));
  try {
    const r = await fetch(`https://github.com/ValveResourceFormat/ValveResourceFormat/releases/download/${S2V_VER}/${info.file}`);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    tool.total = Number(r.headers.get('content-length')) || 0;
    const hash = crypto.createHash('sha256');
    const zip = path.join(tmp, info.file);
    await pipeline(Readable.fromWeb(r.body), async function* count(src) {
      for await (const chunk of src) { tool.done += chunk.length; hash.update(chunk); yield chunk; }
    }, fs.createWriteStream(zip));
    if (hash.digest('hex') !== info.sha256) throw new Error('checksum');
    const staging = toolDir() + '.part';
    fs.rmSync(staging, { recursive: true, force: true });
    fs.mkdirSync(staging, { recursive: true });
    await unzipAll(zip, staging);
    if (!sys.isWin) fs.chmodSync(path.join(staging, info.exe), 0o755);
    fs.rmSync(toolDir(), { recursive: true, force: true });
    fs.renameSync(staging, toolDir());
    Object.assign(tool, { stage: 'idle', error: '' });
  } catch (e) {
    Object.assign(tool, { stage: 'error', error: e.message });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
function toolInstall() {
  if (!S2V[process.platform]) throw new InstallError('no_tool', 'Просмотр моделей на этой системе не поддерживается');
  if (!toolPath() && tool.stage !== 'downloading') {
    Object.assign(tool, { stage: 'downloading', done: 0, total: 0, error: '' });
    fetchTool();
  }
  return toolStatus();
}

// ---- что внутри мода ----
const HEROES = {
  inferno: 'Infernus', gigawatt: 'Seven', hornet: 'Vindicta', ghost: 'Lady Geist', atlas: 'Abrams', wraith: 'Wraith',
  forge: 'McGinnis', chrono: 'Paradox', dynamo: 'Dynamo', kelvin: 'Kelvin', haze: 'Haze', astro: 'Holliday', bebop: 'Bebop',
  nano: 'Calico', orion: 'Grey Talon', krill: 'Mo & Krill', shiv: 'Shiv', tengu: 'Ivy', warden: 'Warden', yamato: 'Yamato',
  lash: 'Lash', viscous: 'Viscous', synth: 'Pocket', mirage: 'Mirage', viper: 'Vyper', magician: 'Sinclair', drifter: 'Drifter',
  vampirebat: 'Mina', priest: 'Venator', frank: 'Victor', necro: 'Graves', familiar: 'Rem', werewolf: 'Silver',
  bookworm: 'Paige', doorman: 'The Doorman', fencer: 'Apollo', unicorn: 'Celeste', punkgoat: 'Billy',
};
const THINGS = [[/soul|(^|_)orb/, 'soul'], [/urn|idol/, 'urn'], [/money|cash|loot|sack|satchel|(^|_)bag/, 'bag'],
  [/trooper|creep|minion/, 'trooper'], [/guardian|walker|patron|boss/, 'boss'], [/crate|breakable|barrel/, 'crate'], [/weapon|gun|rifle|pistol/, 'weapon']];
const TYPES = [['model', /\.vmdl_c$/], ['texture', /\.vtex_c$/], ['sound', /\.(vsnd_c|vsndevts_c|mp3|wav)$/], ['effect', /\.vpcf_c$/],
  ['ui', /(^|\/)panorama\//], ['material', /\.vmat_c$/]];

function describe(file) {
  const low = file.toLowerCase();
  const type = (TYPES.find(([, re]) => re.test(low)) || ['other'])[0];
  const parts = low.split('/');
  const name = parts[parts.length - 1].replace(/\.[^.]*$/, '');
  const words = low.split(/[/_.]/);
  const code = Object.keys(HEROES).find((c) => words.includes(c));
  const thing = THINGS.find(([re]) => re.test(name)) || THINGS.find(([re]) => parts.some((p) => re.test(p)));
  return { type, name, path: file, hero: code ? HEROES[code] : '', thing: thing ? thing[1] : '' };
}

// ---- разбор ----
const sessions = new Map();
const ORDER = ['model', 'texture', 'effect', 'sound', 'ui', 'material', 'other'];
const root = () => path.join(os.tmpdir(), 'wtl_inspect');

function drop(key) {
  const s = sessions.get(key);
  if (!s) return;
  sessions.delete(key);
  fs.rmSync(s.dir, { recursive: true, force: true });
}

function scan(s, vpks) {
  const items = [];
  for (const file of vpks) {
    for (const p of vpk.list(file)) {
      // пути из архива попадают в аргументы конвертера: пропускаем всё подозрительное
      if (/(^|\/)\.\.(\/|$)|^[/-]|[,*?\\:]/.test(p)) continue;
      items.push({ ...describe(p), vpk: file });
    }
  }
  items.sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type) || a.path.localeCompare(b.path));
  s.items = items.slice(0, 3000);
  s.total_items = items.length;
  s.stage = 'done';
}

async function work(s, src) {
  try {
    if (src.installed) {
      const { addons } = install.gamePaths();
      const rec = install.manifestLoad().filter((m) => m.id === src.id && (!src.file || (m.file || '') === src.file));
      const dirs = rec.flatMap((m) => (m.files || []).filter((n) => /^pak\d{2}_dir\.vpk$/i.test(n))
        .map((n) => path.join(addons, n + (m.disabled ? '.disabled' : ''))));
      const found = dirs.filter((f) => fs.existsSync(f));
      if (!found.length) throw new InstallError('no_file', 'Файлы мода не найдены');
      s.name = rec[0].name;
      scan(s, found);
      return;
    }
    const detail = await mods.detail(src.id);
    const f = detail.files[src.idx];
    if (!f || !f.url) throw new InstallError('no_file', 'У мода нет файла');
    s.name = detail.name;
    const arch = path.join(s.dir, 'dl.bin');
    await install.download(f.url, arch, s);
    s.stage = 'extracting';
    const kind = install.sniff(arch);
    if (!kind) throw new InstallError('bad_archive');
    const all = await install.extractVpks(arch, kind, s.dir, f.name);
    fs.rmSync(arch, { force: true });
    // части pakNN_000.vpk конвертер найдёт сам, читаем только каталоги
    const dirs = all.filter((v) => !/_\d{3}\.vpk$/i.test(v.rel)).map((v) => v.file);
    if (!dirs.length) throw new InstallError('no_vpk');
    scan(s, dirs);
  } catch (e) {
    s.stage = 'error';
    s.code = e instanceof InstallError ? e.code : 'bad_vpk';
    s.error = e.msg || e.message;
  }
}

function start(src) {
  for (const k of [...sessions.keys()]) drop(k); // смотрим один мод за раз
  fs.rmSync(root(), { recursive: true, force: true });
  const key = crypto.randomBytes(16).toString('hex');
  const dir = path.join(root(), key);
  fs.mkdirSync(dir, { recursive: true });
  const s = { key, dir, stage: 'downloading', done: 0, total: 0, items: [], name: '', converted: new Map() };
  sessions.set(key, s);
  s.promise = work(s, src);
  return { key };
}

function get(key) {
  const s = sessions.get(String(key));
  if (!s) throw new InstallError('no_job', 'Просмотр устарел, открой мод заново');
  return s;
}

function status(key) {
  const s = get(key);
  return {
    stage: s.stage, done: s.done, total: s.total, name: s.name, code: s.code, error: s.error, count: s.total_items || 0,
    items: s.items.map(({ vpk: _v, ...it }) => it),
  };
}

const run = (exe, args) => new Promise((resolve, reject) => execFile(exe, args, {
  timeout: 180000, windowsHide: true, maxBuffer: 1 << 24, env: { ...process.env, DOTNET_SYSTEM_GLOBALIZATION_INVARIANT: '1' },
}, (e) => (e ? reject(new InstallError('convert', e.message.slice(0, 300))) : resolve())));

const walk = (d) => fs.readdirSync(d, { withFileTypes: true })
  .flatMap((x) => (x.isDirectory() ? walk(path.join(d, x.name)) : [path.join(d, x.name)]));

// готовит превью n-го файла: модель -> .glb, текстура -> .png
async function convert(key, n) {
  const s = get(key);
  const it = s.items[n];
  if (!it || !['model', 'texture'].includes(it.type)) throw new InstallError('no_file', 'Этот файл посмотреть нельзя');
  const exe = toolPath();
  if (!exe) throw new InstallError('no_tool', 'Сначала скачай инструмент просмотра');
  if (!s.converted.has(n)) {
    const out = path.join(s.dir, 'v' + n);
    const job = (async () => {
      fs.mkdirSync(out, { recursive: true });
      const args = ['-i', it.vpk, '-f', it.path, '-o', out + path.sep];
      if (it.type === 'model') {
        args.push('--gltf_export_format', 'glb', '--gltf_export_materials');
        try { args.push('--game', install.gamePaths().gi); } catch { /* без игры не будет только родных текстур */ }
      } else args.push('-d');
      await run(exe, args);
      const ext = it.type === 'model' ? '.glb' : '.png';
      const files = walk(out).filter((f) => f.toLowerCase().endsWith(ext) && !/_physics\.glb$/i.test(f));
      const best = files.find((f) => path.basename(f, path.extname(f)).toLowerCase() === it.name) || files[0];
      if (!best) throw new InstallError('convert', 'Конвертер ничего не вернул');
      return best;
    })();
    s.converted.set(n, job);
    job.catch(() => s.converted.delete(n));
  }
  await s.converted.get(n);
  return { url: `/api/inspect-file?k=${s.key}&n=${n}`, type: it.type };
}

async function file(key, n) {
  const f = await get(key).converted.get(n);
  if (!f) throw new InstallError('no_file', 'Нет такого файла');
  return f;
}

module.exports = { describe, start, status, convert, file, toolStatus, toolInstall, get, S2V };
