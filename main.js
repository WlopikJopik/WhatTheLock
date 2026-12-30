'use strict';
require('./lib/logs').init();
const path = require('path');
const { globalShortcut, desktopCapturer, screen, app, BrowserWindow, Tray, Menu, ipcMain, shell, nativeImage, session, net: enet } = require('electron');
const { net } = require('./lib/util');
const { appDataDir } = require('./lib/system');
const info = require('./lib/appinfo');
const { startServer } = require('./server');
const xproxy = require('./lib/xproxy');
app.setPath('userData', path.join(appDataDir(), 'electron'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Wayland: без этого общие горячие клавиши (F10) не работают
if (process.platform === 'linux') app.commandLine.appendSwitch('enable-features', 'GlobalShortcutsPortal');

// DevTools только при запуске из исходников (npm start) или с WTL_DEV=1; в обычной установке их нет
const DEV = !app.isPackaged || process.env.WTL_DEV === '1';
let win = null;
let tray = null;
let quitting = false;
const ICON = path.join(__dirname, 'assets', 'icon.png');

function show() {
  if (!win) return;
  win.show();
  if (win.isMinimized()) win.restore();
  win.focus();
}

function createTray() {
  try {
    tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 32, height: 32 }));
    tray.setToolTip('WhatTheLock');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Показать WhatTheLock', click: show },
      { label: 'Выход', click: () => { quitting = true; app.quit(); } },
    ]));
    tray.on('click', show);
  } catch (e) {
    console.error('Трей недоступен:', e.message);
  }
}

// во встроенном окне можно открыть только эти сайты, без доступа к приложению
const EMBED_HOSTS = ['statlocker.gg', 'deadlockit.com', 'www.deadlockit.com'];
function embeddable(u) {
  try {
    if (u === 'about:blank') return true; // пустая заготовка, адрес выставляет интерфейс
    const x = new URL(u);
    if (x.protocol === 'https:' && EMBED_HOSTS.includes(x.hostname)) return true;
    // локальный прокси прицелов (lib/xproxy.js) — только его порт
    const px = xproxy.info();
    return Boolean(px) && x.protocol === 'http:' && x.hostname === '127.0.0.1' && Number(x.port) === px.port;
  } catch { return false; }
}

// свой прокси для встроенного сайта прицелов; пустая строка — без прокси
const PROXY_RE = /^(https?|socks4|socks5):\/\/[A-Za-z0-9.-]+:\d{1,5}$/;
async function setCrossProxy(rule) {
  if (rule && !PROXY_RE.test(rule)) return false;
  const ses = session.fromPartition('persist:deadlockit');
  await ses.setProxy(rule ? { proxyRules: rule } : { mode: 'system' });
  await ses.closeAllConnections();
  return true;
}

// отдельная сессия со своим прокси (сейчас для Telegram): остальной лаунчер он не затрагивает
let proxyRule = '';
async function proxyFetch(url, opts, proxy) {
  const ses = session.fromPartition('wtl-proxy');
  if (proxyRule !== proxy.rule) {
    proxyRule = proxy.rule;
    await ses.setProxy({ proxyRules: proxy.rule });
    await ses.closeAllConnections();
  }
  return new Promise((resolve, reject) => {
    const req = enet.request({ method: opts.method || 'GET', url, session: ses });
    for (const [k, v] of Object.entries(opts.headers || {})) req.setHeader(k, v);
    let asked = false;
    req.on('login', (info, done) => {
      if (!info.isProxy || !proxy.user || asked) return done(); // неверный пароль не переспрашиваем по кругу
      asked = true;
      return done(proxy.user, proxy.pass);
    });
    const abort = () => { req.abort(); reject(new Error('abort')); };
    if (opts.signal?.aborted) return abort();
    opts.signal?.addEventListener('abort', abort, { once: true });
    req.on('error', reject);
    req.on('response', (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ json: async () => JSON.parse(Buffer.concat(chunks).toString('utf8')) }));
      res.on('error', reject);
    });
    req.end(opts.body);
  });
}

async function main() {
  // системный прокси/VPN для API
  net.fetch = (url, opts) => enet.fetch(url, opts);
  net.proxyFetch = proxyFetch;
  net.openPath = async (p) => { const err = await shell.openPath(p); if (err) throw new Error(err); };
  net.openUrl = (u) => shell.openExternal(u);
  net.quitApp = () => { quitting = true; app.quit(); };

  const { url } = await startServer();
  win = new BrowserWindow({
    width: 1120, height: 740, minWidth: 940, minHeight: 640,
    frame: false, show: false, backgroundColor: '#0c0a11', icon: ICON,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, webviewTag: true, devTools: DEV },
  });
  win.once('ready-to-show', show);
  win.on('maximize', () => win.webContents.send('maximized', true));
  win.on('unmaximize', () => win.webContents.send('maximized', false));
  // ✕ и Alt+F4 прячут окно в трей; выход — из меню трея
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    if (tray) win.hide(); else win.minimize();
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, to) => { if (!to.startsWith(url)) e.preventDefault(); });

  win.webContents.on('will-attach-webview', (e, prefs, params) => {
    delete prefs.preload;
    Object.assign(prefs, { nodeIntegration: false, contextIsolation: true, sandbox: true });
    if (!embeddable(params.src)) e.preventDefault();
  });
  win.webContents.on('did-attach-webview', (_e, guest) => {
    guest.setAudioMuted(true);
    guest.session.setPermissionRequestHandler((_w, p, done) => done(p === 'clipboard-sanitized-write')); // кнопка Copy на сайтах
    guest.setWindowOpenHandler(({ url: to }) => { if (to.startsWith('https:')) shell.openExternal(to); return { action: 'deny' }; });
  });

  // в фоне окно не притормаживаем, пока нужна музыка или запись повтора
  let bgMusic = false;
  let replay = false;
  const throttle = () => { try { win.webContents.setBackgroundThrottling(!(bgMusic || replay)); } catch { /* окно закрыто */ } };
  ipcMain.on('bg-music', (_e, on) => { bgMusic = on; throttle(); });

  // повтор на F10: клавиша занята только пока запись включена
  win.webContents.session.setDisplayMediaRequestHandler(async (request, done) => {
    try {
      if (!replay || !request.securityOrigin.startsWith(new URL(url).origin)) return done({});
      const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
      const main = String(screen.getPrimaryDisplay().id);
      const video = sources.find((x) => x.display_id === main) || sources[0];
      // звук системы Electron умеет захватывать только в Windows
      done(video ? { video, ...(process.platform === 'win32' && { audio: 'loopback' }) } : {});
    } catch { done({}); }
  });
  ipcMain.handle('replay-mode', (_e, on) => {
    replay = Boolean(on);
    throttle();
    globalShortcut.unregister('F10');
    return !replay || globalShortcut.register('F10', () => win.webContents.send('replay-key'));
  });
  ipcMain.on('replay-begin', () => win.webContents.executeJavaScript('window.Replay && window.Replay.begin()', true).catch(() => {}));
  ipcMain.handle('cross-proxy', (_e, rule) => setCrossProxy(String(rule || '').trim()));
  ipcMain.on('win', (_e, what) => {
    if (what === 'minimize') win.minimize();
    else if (what === 'maximize') { if (win.isMaximized()) win.unmaximize(); else win.maximize(); }
    else if (what === 'close') win.close();
  });
  createTray();
  await win.loadURL(url);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', show);
  app.on('before-quit', () => { quitting = true; });
  app.whenReady().then(main).catch((e) => { console.error('FATAL:', e); app.exit(1); });
}
