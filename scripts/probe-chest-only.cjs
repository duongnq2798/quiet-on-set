// One-off probe (costs ~2 credits): run the SDK for 60 s requesting ONLY the chest trace.
// Question: do chest samples still arrive, and does the auto LLM insight still fire (~41 s)?
// Run: npx electron scripts/probe-chest-only.cjs   (sit in frame, breathe quietly)
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const { SmartSpectraSDK, CameraSelection, MetricType, SmartSpectraLogLevel } = require('@smartspectra/node-sdk');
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
    requestedMetrics: [MetricType.CHEST_BREATHING],
    enableTelemetry: false,
    logLevel: SmartSpectraLogLevel.kError,
  });
  sdk.on('processingStatus', (s) => { if (s === 3 && runningAt === null) runningAt = Date.now(); });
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
  const tick = setInterval(() => console.log(runningAt ? `${((Date.now() - runningAt) / 1000).toFixed(0)} s` : 'opening', JSON.stringify(counts)), 5000);
  const wait = () => new Promise((r) => setTimeout(r, 1000));
  while (runningAt === null || Date.now() - runningAt < 60_000) await wait();
  clearInterval(tick);
  await sdk.stopAsync().catch(() => {});
  await sdk.destroy().catch(() => {});
  console.log('RESULT', JSON.stringify(counts));
  app.exit(0);
});
