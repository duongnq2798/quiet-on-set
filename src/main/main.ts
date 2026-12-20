import { app, BrowserWindow, ipcMain, Menu, session } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { CH, type TakeStatus } from '../shared/ipc';
import { loadApiKey } from './env';
import { guardQuit, guardRenderer } from './lifecycle';
import { realSdkFactory } from './sdkFactory';
import { TakeSession, type TakeSink } from './takeSession';

let win: BrowserWindow | null = null;
const apiKey = loadApiKey(path.join(app.getAppPath(), '.env'));

const send = (channel: string, payload: unknown) => {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
};
const sink: TakeSink = {
  status: (s: TakeStatus) => send(CH.status, s),
  sample: (s) => send(CH.sample, s),
  validation: (code) => send(CH.validation, code),
  preview: (f) => send(CH.preview, f),
  insights: (count) => send(CH.insights, count),
};
const take = new TakeSession(realSdkFactory(), sink, apiKey);

ipcMain.handle(CH.hasKey, () => apiKey !== null);
ipcMain.handle(CH.start, () => take.start());
ipcMain.handle(CH.stop, () => take.stop());

app.whenReady().then(() => {
  Menu.setApplicationMenu(null); // no Ctrl+R reload or DevTools mid-take
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    useContentSize: true,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#f8f5ea',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false, // keep recording when the window is hidden
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.on('close', () => void take.stop());
  guardRenderer(win.webContents, take);
  win.loadFile(path.join(__dirname, 'index.html'));

  const snap = process.env.QOS_SNAPSHOT;
  if (snap) {
    win.webContents.once('did-finish-load', () => setTimeout(async () => {
      fs.writeFileSync(snap, (await win!.webContents.capturePage()).toPNG());
      app.quit();
    }, 800));
  }
});

guardQuit(app, take);
app.on('window-all-closed', () => app.quit());
