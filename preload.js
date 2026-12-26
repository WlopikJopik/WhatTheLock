'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('wtlWindow', {
  minimize: () => ipcRenderer.send('win', 'minimize'),
  toggleMaximize: () => ipcRenderer.send('win', 'maximize'),
  close: () => ipcRenderer.send('win', 'close'),
  onMaximized: (cb) => ipcRenderer.on('maximized', (_e, v) => cb(v)),
  replayMode: (on) => ipcRenderer.invoke('replay-mode', Boolean(on)),
  replayBegin: () => ipcRenderer.send('replay-begin'),
  onReplayKey: (cb) => ipcRenderer.on('replay-key', () => cb()),
  setBgMusic: (on) => ipcRenderer.send('bg-music', Boolean(on)),
  setCrossProxy: (rule) => ipcRenderer.invoke('cross-proxy', String(rule || '')),
});
