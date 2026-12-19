// One-off probe (costs ~2 credits): run the SDK for 60 s requesting ONLY the chest trace.
// Question: do chest samples still arrive, and does the auto LLM insight still fire (~41 s)?
// Run: npx electron scripts/probe-chest-only.cjs   (sit in frame, breathe quietly)
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const { SmartSpectraSDK, CameraSelection, MetricType, SmartSpectraLogLevel, breathingMetrics } = require('@smartspectra/node-sdk');
// --control: request the spike's full breathing set and quit as soon as the SDK runs (framing check).
const CONTROL = process.argv.includes('--control');
// --snapshot <png>: save one 320 px mirrored frame ~6 s after start, then quit (framing check, never runs).
const SNAP = process.argv.includes('--snapshot') ? process.argv[process.argv.indexOf('--snapshot') + 1] : null;
const { decodeMetrics } = require('@smartspectra/node-sdk/messages');

function key() {
  const text = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8');
  const m = text.match(/^\s*PRESAGE_API_KEY\s*=\s*(.*?)\s*$/m);
  return m ? m[1].replace(/^["']|["']$/g, '') : null;
}

app.whenReady().then(async () => {
  const counts = { upper: 0, lower: 0, rate: 0, insights: 0, errors: [] };
  let runningAt = null;
  const sdk = new SmartSpectraSDK({
    apiKey: key(),
    requestedMetrics: CONTROL ? [...breathingMetrics] : [MetricType.CHEST_BREATHING],
    enableTelemetry: false,
    logLevel: SmartSpectraLogLevel.kError,
  });
  const t0 = Date.now();
  const at = () => ((Date.now() - t0) / 1000).toFixed(1) + ' s';
  let lastVal = null, frames = 0;
  sdk.on('processingStatus', (s) => { console.log(at(), 'status', s); if (s === 3 && runningAt === null) runningAt = Date.now(); });
  sdk.on('validationStatus', (code) => { if (code !== lastVal) { lastVal = code; console.log(at(), 'validation', code); } });
  let snapped = false;
  sdk.on('videoOutput', (buf, w, h, stride, fmt) => {
    frames++;
    if (!SNAP || snapped || Date.now() - t0 < 6000 || fmt > 1) return;
    snapped = true;
    const { nativeImage } = require('electron');
    const ow = 320, oh = Math.round(h * ow / w), out = Buffer.alloc(ow * oh * 4);
    const r = fmt === 0 ? 0 : 2;
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
      const o = Math.floor(y * h / oh) * stride + Math.floor((ow - 1 - x) * w / ow) * 3, d = (y * ow + x) * 4;
      out[d] = buf[o + 2 - r]; out[d + 1] = buf[o + 1]; out[d + 2] = buf[o + r]; out[d + 3] = 255; // BGRA
    }
    fs.writeFileSync(SNAP, nativeImage.createFromBitmap(out, { width: ow, height: oh }).toPNG());
    console.log(at(), 'snapshot saved', w + 'x' + h, 'fmt', fmt);
  });
  sdk.on('metrics', (buf) => {
    const b = decodeMetrics(buf).breathing || {};
    counts.upper += (b.upperTrace || []).length;
    counts.lower += (b.lowerTrace || []).length;
    counts.rate += (b.rate || []).length;
  });
  sdk.on('insight', () => { counts.insights++; console.log(`insight at ${((Date.now() - runningAt) / 1000).toFixed(1)} s`); });
  sdk.on('error', (code, message) => counts.errors.push(`${code} ${message}`));
  const cams = SmartSpectraSDK.availableCameras();
  sdk.useCamera(cams.length ? CameraSelection.byId(cams[0].id) : CameraSelection.default, { width: 1280, height: 720, fps: 30 });
  try {
    sdk.start();
  } catch (e) {
    console.log('start() threw:', e.code, e.message);
    app.exit(1);
    return;
  }
  const tick = setInterval(() => console.log(at(), runningAt ? 'running' : 'opening', 'frames', frames, JSON.stringify(counts)), 5000);
  const wait = () => new Promise((r) => setTimeout(r, 1000));
  while (SNAP ? !snapped && Date.now() - t0 < 20_000 : runningAt === null ? Date.now() - t0 < 40_000 : !CONTROL && Date.now() - runningAt < 60_000) await wait();
  if (runningAt === null && !SNAP) console.log('NEVER RUNNING after 40 s');
  clearInterval(tick);
  await sdk.stopAsync().catch(() => {});
  await sdk.destroy().catch(() => {});
  console.log('RESULT', JSON.stringify(counts));
  app.exit(0);
});
