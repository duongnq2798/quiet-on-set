// THROWAWAY PROBE. Answers one question: is the SmartSpectra breathing signal
// fast and clean enough on this webcam to drive a "breath makes wind" scene?
// The SDK runs in the main process (the API key never reaches the renderer).
// Everything measured is written to runs/<stamp>/ for analyze.js.

const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const {
  SmartSpectraSDK, CameraSelection, SmartSpectraLogLevel, breathingMetrics,
} = require('@smartspectra/node-sdk');
const { decodeMetrics } = require('@smartspectra/node-sdk/messages');

let win = null;
let sdk = null;
let run = null; // { dir, samples, events, net, flushTimer, fpsTimer, pending, frames }
let lastPreview = 0;
let previewFormatLogged = false;

// Downscale to 320 px wide, mirror (selfie view) and convert to RGBA.
function previewFrame(buf, w, h, stride, fmt) {
  if (![0, 1, 2, 3].includes(fmt)) return null; // RGB, BGR, RGBA, BGRA only
  const bpp = fmt < 2 ? 3 : 4;
  const r = fmt === 0 || fmt === 2 ? 0 : 2;
  const b = 2 - r;
  const W = 320; const scale = w / W; const H = Math.round(h / scale);
  const out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    const row = Math.min(h - 1, Math.floor(y * scale)) * stride;
    for (let x = 0; x < W; x++) {
      const o = row + Math.min(w - 1, Math.floor((W - 1 - x) * scale)) * bpp;
      const d = (y * W + x) * 4;
      out[d] = buf[o + r]; out[d + 1] = buf[o + 1]; out[d + 2] = buf[o + b]; out[d + 3] = 255;
    }
  }
  return { w: W, h: H, data: out };
}

function loadApiKey() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return null;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*PRESAGE_API_KEY\s*=\s*(.*?)\s*$/);
    if (m) return m[1].replace(/^["']|["']$/g, '') || null;
  }
  return null;
}

const csvCell = (v) => {
  if (v === undefined || v === null) return '';
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toNum = (v) => (v == null ? null : typeof v === 'number' ? v : Number(v.toString()));

function logEvent(type, a, b, c) {
  if (!run) return;
  run.events.write([Date.now(), type, a, b, c].map(csvCell).join(',') + '\n');
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function onMetrics(buf, tsUs) {
  const recv = Date.now();
  const m = decodeMetrics(buf);
  const b = m.breathing || {};
  const rows = [];
  for (const [kind, arr] of [['upper', b.upperTrace], ['lower', b.lowerTrace], ['rate', b.rate]]) {
    for (const s of arr || []) {
      const row = { recv, kind, ts: toNum(s.timestamp), value: s.value, stable: !!s.stable, conf: s.confidence ?? '' };
      rows.push(row);
      run.samples.write([recv, kind, row.ts, row.value, row.stable ? 1 : 0, row.conf].map(csvCell).join(',') + '\n');
    }
  }
  logEvent('metrics_event', (b.upperTrace || []).length, (b.lowerTrace || []).length, toNum(tsUs));
  run.pending.push(...rows);
}

// A run = one output folder + network watcher. It may contain several SDK sessions.
function openRun() {
  if (!loadApiKey()) throw new Error('Không thấy PRESAGE_API_KEY trong file .env ở thư mục dự án.');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = path.join(__dirname, 'runs', stamp);
  fs.mkdirSync(dir, { recursive: true });
  run = {
    dir,
    samples: fs.createWriteStream(path.join(dir, 'samples.csv')),
    events: fs.createWriteStream(path.join(dir, 'events.csv')),
    pending: [],
    frames: { sent: 0, dropped: 0 },
  };
  run.samples.write('recv_ms,kind,ts_us,value,stable,confidence\n');
  run.events.write('recv_ms,type,a,b,c\n');

  // Network watcher: every TCP endpoint owned by this Electron's processes.
  run.net = spawn('powershell.exe', [
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'netwatch.ps1'),
    '-OutFile', path.join(dir, 'net.csv'), '-ExeDir', path.dirname(process.execPath),
  ], { stdio: 'ignore', windowsHide: true });

  const cams = SmartSpectraSDK.availableCameras();
  logEvent('cameras', cams.length, cams.map((c) => c.name).join(' | '));
  logEvent('session_start', SmartSpectraSDK.version, 'enableTelemetry=false', 'breathingMetrics');
  run.flushTimer = setInterval(() => {
    if (run.pending.length) { send('samples', run.pending); run.pending = []; }
  }, 100);
  run.fpsTimer = setInterval(() => {
    logEvent('fps', run.frames.sent, run.frames.dropped);
    send('sdk', { type: 'fps', sent: run.frames.sent, dropped: run.frames.dropped });
    run.frames = { sent: 0, dropped: 0 };
  }, 1000);
  return dir;
}

// One SDK session: a fresh SmartSpectraSDK instance, started on the camera.
function startSdk() {
  const cams = SmartSpectraSDK.availableCameras();
  logEvent('sdk_start');
  sdk = new SmartSpectraSDK({
    apiKey: loadApiKey(),
    requestedMetrics: [...breathingMetrics],
    enableTelemetry: false,
    logLevel: SmartSpectraLogLevel.kInfo,
  });
  sdk
    .on('processingStatus', (s) => { logEvent('status', s); send('sdk', { type: 'status', status: s }); })
    .on('validationStatus', (code, tsUs, hint) => { logEvent('validation', code, hint, toNum(tsUs)); send('sdk', { type: 'validation', code, hint }); })
    .on('metrics', onMetrics)
    .on('error', (code, message, retryable) => { logEvent('error', code, message, retryable); send('sdk', { type: 'error', code, message }); })
    .on('insight', (buf, requestId) => {
      const preview = Buffer.from(buf).toString('utf8').replace(/[^\x20-\x7E]+/g, ' ').slice(0, 200);
      logEvent('insight', requestId, buf.length, preview);
      send('sdk', { type: 'insight', requestId, bytes: buf.length });
    })
    .on('frameSentThrough', (sent) => { if (sent) run.frames.sent++; else run.frames.dropped++; })
    .on('videoOutput', (buf, w, h, stride, fmt) => {
      if (!previewFormatLogged) { previewFormatLogged = true; logEvent('preview_format', fmt, `${w}x${h}`, stride); }
      const now = Date.now();
      if (now - lastPreview < 100) return;
      lastPreview = now;
      const frame = previewFrame(buf, w, h, stride, fmt);
      if (frame) send('preview', frame); else send('sdk', { type: 'preview-unsupported', format: fmt });
    });

  sdk.useCamera(cams.length ? CameraSelection.byId(cams[0].id) : CameraSelection.default, { width: 1280, height: 720, fps: 30 });
  sdk.start();
}

async function stopSdk() {
  if (!sdk) return;
  const s = sdk;
  sdk = null;
  try { await s.stopAsync(); } catch (e) { logEvent('error', e.code, `stopAsync: ${e.message}`, e.retryable); }
  try { await s.destroy(); } catch (e) { logEvent('error', e.code, `destroy: ${e.message}`, e.retryable); }
  logEvent('sdk_stop');
}

function startRun() {
  const dir = openRun();
  startSdk();
  return dir;
}

async function stopRun() {
  if (!run) return null;
  await stopSdk();
  const r = run;
  clearInterval(r.flushTimer);
  clearInterval(r.fpsTimer);
  logEvent('session_stop');
  // Keep watching the network briefly after stop, then snapshot the DNS cache
  // so remote IPs can be named.
  await new Promise((res) => setTimeout(res, 5000));
  if (r.net) r.net.kill();
  await new Promise((res) => {
    const p = spawn('powershell.exe', ['-NoProfile', '-Command',
      `Get-DnsClientCache | Select-Object Entry,Data | Export-Csv -NoTypeInformation -Encoding utf8 -Path '${path.join(r.dir, 'dns.csv')}'`],
    { stdio: 'ignore', windowsHide: true });
    p.on('exit', res);
  });
  await new Promise((res) => r.samples.end(res));
  await new Promise((res) => r.events.end(res));
  run = null;
  return r.dir;
}

ipcMain.handle('run:start', () => {
  try { return { ok: true, dir: startRun() }; } catch (e) { run = null; return { ok: false, message: e.message }; }
});
ipcMain.handle('run:stop', async () => ({ ok: true, dir: await stopRun() }));
ipcMain.handle('run:open', () => {
  try { return { ok: true, dir: openRun() }; } catch (e) { run = null; return { ok: false, message: e.message }; }
});
ipcMain.handle('sdk:start', () => {
  try { startSdk(); return { ok: true }; } catch (e) { return { ok: false, message: `${e.code ?? ''} ${e.message}` }; }
});
ipcMain.handle('sdk:stop', async () => { await stopSdk(); return { ok: true }; });
ipcMain.on('mark', (_e, m) => logEvent(m.type, m.a, m.b, m.c));

app.whenReady().then(() => {
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    backgroundColor: '#0f1115',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  // Self-check: PROBE_SNAPSHOT=<png path> renders the idle screen and quits.
  if (process.env.PROBE_SNAPSHOT) {
    win.webContents.once('did-finish-load', () => setTimeout(async () => {
      fs.writeFileSync(process.env.PROBE_SNAPSHOT, (await win.webContents.capturePage()).toPNG());
      app.quit();
    }, 800));
  }
});

app.on('window-all-closed', async () => {
  await stopRun();
  app.quit();
});
