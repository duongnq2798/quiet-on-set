const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('probe', {
  start: () => ipcRenderer.invoke('run:start'),
  stop: () => ipcRenderer.invoke('run:stop'),
  openRun: () => ipcRenderer.invoke('run:open'),
  sdkStart: () => ipcRenderer.invoke('sdk:start'),
  sdkStop: () => ipcRenderer.invoke('sdk:stop'),
  mark: (type, a, b, c) => ipcRenderer.send('mark', { type, a, b, c }),
  onSamples: (cb) => ipcRenderer.on('samples', (_e, rows) => cb(rows)),
  onSdk: (cb) => ipcRenderer.on('sdk', (_e, msg) => cb(msg)),
  onPreview: (cb) => ipcRenderer.on('preview', (_e, f) => cb(f)),
});
