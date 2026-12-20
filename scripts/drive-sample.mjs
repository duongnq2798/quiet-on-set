// Dev check (Plan 2, Task 11): drive the real Electron app over CDP along the SAMPLE route only.
// It never presses Record, so it never opens the camera or spends an SDK credit.
// Start the app yourself with --remote-debugging-port=9223, then: node scripts/drive-sample.mjs <shots-dir>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const shots = path.resolve(process.argv[2] ?? 'design/v2/build-shots');
const tracePath = path.join(os.tmpdir(), `qos-trace-${process.pid}.json`); // tens of MB: never in the repo
fs.mkdirSync(shots, { recursive: true });
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9223', defaultViewport: null });
const page = (await browser.pages()).find((p) => !p.url().startsWith('devtools://'));
if (!page) throw new Error('no app page on port 9223');

const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const log = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)} s  ${s}`);
const text = (sel) => page.$eval(sel, (el) => el.textContent.trim());
const state = () => page.evaluate(() => ({ ...document.body.dataset, lamp: document.getElementById('lamp-sign').textContent, why: document.getElementById('lamp-why').textContent, tc: document.getElementById('tc-now').textContent, lanes: document.querySelectorAll('#lanes > li').length }));
const shot = async (name) => { await page.screenshot({ path: path.join(shots, `${name}.jpg`), type: 'jpeg', quality: 82 }); log(`shot ${name}: ${JSON.stringify(await state())}`); };
const waitFor = async (fn, ms, what) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await page.evaluate(fn)) return; await sleep(100); }
  throw new Error(`timed out waiting for ${what}`);
};

// WebAudio events tell us when the bell's oscillators are made, without a hook in the app.
const cdp = await page.createCDPSession();
const audioNodes = [];
await cdp.send('WebAudio.enable');
cdp.on('WebAudio.audioNodeCreated', (e) => audioNodes.push({ at: Date.now(), type: e.node.nodeType }));

await page.reload({ waitUntil: 'load' });
await sleep(800);
await shot('01-consent');

// 1. Decline consent.
await page.click('#decline');
await sleep(300);
await shot('02-declined');

// 2. Play the sample: framing, ring, slate, scene, wind. Trace 10 s of the scene.
await page.click('#sample');
await sleep(700); await shot('03-sample-opening');
await waitFor(() => document.body.dataset.phase === 'calibrating', 5000, 'calibrating');
await sleep(1500); await shot('04-sample-calibrating');
await waitFor(() => document.body.dataset.phase === 'countdown', 6000, 'countdown');
await sleep(800); await shot('05-sample-countdown');
await waitFor(() => document.body.dataset.phase === 'performing', 5000, 'performing');
await sleep(500);
await page.tracing.start({ path: tracePath, categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'toplevel'] });
await sleep(10_000);
await page.tracing.stop();
await shot('06-sample-performing');
await waitFor(() => document.body.dataset.mode !== 'sample-run', 15_000, 'end of the sample take');
await sleep(400); await shot('07-after-take');

// 3. A and B during playback.
await page.keyboard.press('Space');
await sleep(1200);
await page.keyboard.press('a'); await sleep(600); await shot('08-playback-a');
await page.keyboard.press('b'); await sleep(600); await shot('09-playback-b');
await page.keyboard.press('Space');

// 4. Sail fills, then Punch-in.
const before = (await state()).lanes;
await page.click('#cue-sail');
await sleep(300); await shot('10-cue-sail');
await page.click('#punch-btn');
await waitFor(() => document.body.dataset.phase === 'performing', 12_000, 'punch performing');
await sleep(1200); await shot('11-punch-performing');
await waitFor(() => document.body.dataset.mode !== 'sample-run', 15_000, 'end of the punch-in');
await sleep(400);
const after = (await state()).lanes;
log(`lanes before punch ${before}, after ${after}`);
await shot('12-after-punch');

// 5. Keep: the final cut plays; the bell fires at 12 s.
const keepAt = Date.now();
await page.click('#keep');
await sleep(400); await shot('13-final');
let bellTc = null;
const nodesBefore = audioNodes.length;
await waitFor(() => Number(document.getElementById('tc-now').textContent) >= 13, 16_000, 'final past 13 s');
const bellNodes = audioNodes.slice(nodesBefore).filter((n) => n.type === 'Oscillator');
if (bellNodes.length) bellTc = ((bellNodes[0].at - keepAt) / 1000).toFixed(2);
log(`oscillators made during the final cut: ${bellNodes.length}; first at ~${bellTc} s after Keep`);
await shot('14-final-after-bell');
await page.click('#final-back');
await sleep(300);

// 6. Delete, then Undo.
const n0 = (await state()).lanes;
await page.click('#lanes > li:first-child .lane-act button');
await sleep(300); await shot('15-deleted');
const n1 = (await state()).lanes;
await page.click('#undo-btn');
await sleep(300); await shot('16-undone');
const n2 = (await state()).lanes;
log(`lanes: ${n0} → delete ${n1} → undo ${n2}`);

// Frame cost from the trace: main-thread tasks that ran an animation frame.
const trace = JSON.parse(fs.readFileSync(tracePath, 'utf8'));
fs.rmSync(tracePath, { force: true });
const events = trace.traceEvents ?? trace;
const main = events.find((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain');
const onMain = events.filter((e) => main && e.pid === main.pid && e.tid === main.tid);
const tasks = onMain.filter((e) => e.ph === 'X' && (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask'));
const raf = onMain.filter((e) => e.name === 'FireAnimationFrame');
const frameTasks = tasks.filter((t) => raf.some((r) => r.ts >= t.ts && r.ts <= t.ts + t.dur)).map((t) => t.dur / 1000).sort((a, b) => a - b);
const q = (p) => frameTasks.length ? frameTasks[Math.min(frameTasks.length - 1, Math.floor(p * frameTasks.length))] : NaN;
const longTasks = tasks.filter((t) => t.dur > 50_000).length;
const layouts = onMain.filter((e) => e.name === 'Layout').length;
const result = {
  frames: frameTasks.length, p50: +q(0.5).toFixed(2), p75: +q(0.75).toFixed(2), p95: +q(0.95).toFixed(2), max: +q(1).toFixed(2),
  longTasks, layouts, punchAdded: after === before + 1, undo: n1 === n0 - 1 && n2 === n0, bellAtS: bellTc, errors,
};
fs.writeFileSync(path.join(shots, 'result.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
await browser.disconnect();
