// temporary; Task 10 replaces it
import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import fs from 'node:fs';

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    backgroundColor: '#101114',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  const snap = process.env.QOS_SNAPSHOT;
  if (snap) {
    win.webContents.once('did-finish-load', () => setTimeout(async () => {
      fs.writeFileSync(snap, (await win.webContents.capturePage()).toPNG());
      app.quit();
    }, 800));
  }
});
app.on('window-all-closed', () => app.quit());
