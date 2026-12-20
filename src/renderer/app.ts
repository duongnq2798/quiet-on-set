// Bench: drives one take end to end (live or sample) through the real pipeline. Plan 2 replaces the UI.
import sampleData from '../../assets/sample-take.json';
import { WindVoice } from './audio/wind';
import { calibrate } from './breath/calibrator';
import { BreathEngine } from './breath/engine';
import type { GateReading } from './breath/gate';
import { FLOW, TakeFlow } from './take/flow';
import { TakeRecorder } from './take/recorder';
import { SampleFeed, type SampleTake } from './take/sampleFeed';
import { createTake, gatedAt, reasonOf, TAKE, windAt, type Take } from './take/take';
import type { ChestSample, TakeStatus } from '../shared/ipc';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const statusEl = $('status'), lightEl = $('light'), phaseEl = $('phase'), windBar = $('wind-bar'), takesEl = $('takes');
const recordBtn = $<HTMLButtonElement>('record'), stopBtn = $<HTMLButtonElement>('stop'), sampleBtn = $<HTMLButtonElement>('sample');
const preview = $<HTMLCanvasElement>('preview').getContext('2d')!;
const plotCanvas = $<HTMLCanvasElement>('plot');
const plot = plotCanvas.getContext('2d')!;

const VALIDATION_TEXT: Record<number, string> = {
  1: 'No face found', 2: 'More than one face', 3: 'Center your face', 5: 'Too dark', 6: 'Too bright',
  7: 'Show more of your chest', 10: 'Camera adjusting', 11: 'Frame rate too low', 12: 'Too much movement',
  13: 'Move back a little', 14: 'Move closer', 15: 'Lower the camera or sit up', 16: 'Raise the camera', 17: 'Face the camera',
};
const ERROR_TEXT: Record<string, string> = {
  'no-key': 'No API key. Add PRESAGE_API_KEY to .env, or try the sample take.',
  auth: 'The API key was rejected.',
  credits: 'SmartSpectra credits are used up. Try the sample take.',
  network: 'Could not reach Presage. Check the connection and try again.',
  camera: 'Camera unavailable. Close other apps using it, and allow desktop apps to use the camera in Windows Settings › Privacy › Camera.',
  'start-timeout': 'The camera did not start within 30 s. Try again.',
  sdk: 'The SDK stopped with an error. Try again.',
};
const gateText = (g: GateReading) =>
  g.reason === 'still' ? 'Hold still, don’t talk'
    : g.reason === 'validation' ? VALIDATION_TEXT[g.validation] ?? 'Adjust your framing'
      : g.reason === 'no-signal' ? (VALIDATION_TEXT[g.validation] ?? 'Signal lost') : '';

interface Active { mode: 'live' | 'sample'; flow: TakeFlow; engine: BreathEngine; take: Take; recorder: TakeRecorder; feed: SampleFeed | null; calibrated: boolean; calStartT: number | null }
let active: Active | null = null;
let playing: { take: Take; startAt: number } | null = null;
const takes: Take[] = [];
const trace: ChestSample[] = [];
let insights = 0;
let hasKey = true;
let audio: { ctx: AudioContext; voice: WindVoice } | null = null;

function ensureAudio() {
  if (!audio) {
    const ctx = new AudioContext();
    audio = { ctx, voice: new WindVoice(ctx, ctx.destination) };
  }
  void audio.ctx.resume();
  return audio.voice;
}

function setStatus(text: string) { statusEl.textContent = text; }
function setButtons(busy: boolean) { recordBtn.disabled = busy || !hasKey; sampleBtn.disabled = busy; stopBtn.disabled = !busy; }

function begin(mode: 'live' | 'sample') {
  if (active) return;
  ensureAudio();
  const flow = new TakeFlow();
  const engine = new BreathEngine();
  const take = createTake(takes.length + 1, `Take ${takes.length + 1}`, mode);
  active = { mode, flow, engine, take, recorder: new TakeRecorder(take), feed: null, calibrated: false, calStartT: null };
  trace.length = 0;
  flow.open(performance.now());
  setButtons(true);
  if (mode === 'sample') {
    active.feed = new SampleFeed(sampleData as SampleTake);
    active.feed.start(performance.now());
    setStatus('PLAYBACK · not a live signal');
  } else {
    void window.qos.startTake().then((ok) => { if (!ok && active?.mode === 'live') finish(false); });
  }
}

function finish(keep: boolean) {
  const a = active;
  if (!a) return;
  active = null;
  if (a.mode === 'live') void window.qos.stopTake();
  if (keep) takes.push(a.take);
  audio?.voice.set(0);
  setButtons(false);
  lightEl.className = 'light off';
  lightEl.textContent = 'CAMERA OFF';
  preview.clearRect(0, 0, preview.canvas.width, preview.canvas.height);
  renderTakes();
}

function renderTakes() {
  takesEl.replaceChildren(...takes.map((t) => {
    const b = document.createElement('button');
    b.textContent = `Play ${t.label}${t.source === 'sample' ? ' (sample)' : ''}`;
    b.addEventListener('click', () => { ensureAudio(); playing = { take: t, startAt: performance.now() }; });
    return b;
  }));
}

function onSample(s: ChestSample, arrival: number) {
  if (!active) return;
  active.engine.pushSample(s, arrival);
  trace.push(s);
  while (trace.length && trace[0].tMs < s.tMs - 10_000) trace.shift();
}

window.qos.onStatus((s: TakeStatus) => {
  if (s.phase === 'error') { // shown even if the take already closed
    setStatus(ERROR_TEXT[s.errorKind ?? 'sdk']);
    if (active?.mode === 'live') finish(false);
    return;
  }
  if (!active || active.mode !== 'live') return;
  if (s.phase === 'running') active.flow.running(performance.now());
  if (s.phase === 'stopped' && active.flow.view(performance.now()).phase !== 'done') { setStatus('Stopped.'); finish(false); }
});
window.qos.onSample((s) => onSample(s, performance.now()));
window.qos.onValidation((code) => active?.engine.pushValidation(code));
window.qos.onInsights((n) => { insights = n; });
window.qos.onPreview((f) => {
  if (active?.mode !== 'live') return;
  const img = new ImageData(new Uint8ClampedArray(f.rgba), f.w, f.h);
  preview.canvas.width = f.w;
  preview.canvas.height = f.h;
  preview.putImageData(img, 0, 0);
});

recordBtn.addEventListener('click', () => begin('live'));
sampleBtn.addEventListener('click', () => begin('sample'));
stopBtn.addEventListener('click', () => finish(false));
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(false); });
void window.qos.hasKey().then((has) => { hasKey = has; setButtons(active !== null); if (!has) setStatus(ERROR_TEXT['no-key']); });

function drawPlot() {
  const w = plotCanvas.width, h = plotCanvas.height;
  plot.clearRect(0, 0, w, h);
  if (trace.length < 2) return;
  const t1 = trace[trace.length - 1].tMs, t0 = t1 - 10_000;
  let lo = Infinity, hi = -Infinity;
  for (const s of trace) { lo = Math.min(lo, s.chest); hi = Math.max(hi, s.chest); }
  const span = hi - lo || 1;
  plot.strokeStyle = '#8fc3e8';
  plot.beginPath();
  trace.forEach((s, i) => {
    const x = ((s.tMs - t0) / 10_000) * w, y = h - ((s.chest - lo) / span) * (h - 20) - 10;
    if (i) plot.lineTo(x, y); else plot.moveTo(x, y);
  });
  plot.stroke();
}

function frame(now: number) {
  let wind = 0;
  if (active) {
    const a = active;
    if (a.feed) {
      const p = a.feed.poll(now);
      if (p.running) a.flow.running(now);
      for (const code of p.validation) a.engine.pushValidation(code);
      for (const s of p.samples) onSample(s, now);
    }
    const v = a.flow.view(now);
    const f = a.engine.step(now);
    if (v.phase === 'calibrating' && a.calStartT === null) a.calStartT = a.engine.lastSampleTMs;
    if (v.phase !== 'opening' && v.phase !== 'calibrating' && !a.calibrated) {
      a.calibrated = true;
      if (a.calStartT !== null) a.engine.setCalibration(calibrate(a.engine.slopesSince(a.calStartT), a.calStartT));
    }
    if (v.phase === 'countdown' || v.phase === 'performing') wind = f.wind;
    if (v.phase === 'performing' && v.sceneS !== null) a.recorder.write(v.sceneS, f.wind, reasonOf(f.gate), f.gate.validation);
    const quiet = f.gate.state !== 'ok';
    lightEl.className = `light ${v.phase === 'opening' ? 'off' : quiet ? 'quiet' : 'ok'}`;
    lightEl.textContent = v.phase === 'opening' ? `CAMERA ON · ${f.gate.validation ? VALIDATION_TEXT[f.gate.validation] ?? 'Adjust your framing' : 'framing'}` : quiet ? `QUIET ON SET · ${gateText(f.gate)}` : 'ROLLING';
    const cal = a.engine.calibration;
    phaseEl.textContent = v.phase === 'calibrating' ? `Calibrating: breathe in, then out (${((FLOW.calibrateMs - v.phaseElapsedMs) / 1000).toFixed(1)} s)`
      : v.phase === 'countdown' ? `${Math.ceil((FLOW.countdownMs - v.phaseElapsedMs) / 1000)}…`
        : v.phase === 'performing' ? `Scene ${v.sceneS!.toFixed(1)} / ${TAKE.durationS} s · polarity ${cal.polarity} scale ${cal.scale.toFixed(2)}${cal.confident ? '' : ' (default)'} · insights ${insights}`
          : v.phase === 'opening' ? `Opening camera… ${(v.phaseElapsedMs / 1000).toFixed(0)} s` : v.phase;
    if (v.phase === 'done') { a.recorder.finish(); setStatus(`${a.take.label} recorded.`); finish(true); }
  } else if (playing) {
    const s = (now - playing.startAt) / 1000;
    if (s >= TAKE.durationS) { playing = null; phaseEl.textContent = 'Idle'; }
    else {
      wind = windAt(playing.take, s);
      phaseEl.textContent = `Playing ${playing.take.label} · ${s.toFixed(1)} s${gatedAt(playing.take, s) ? ' · (gated here)' : ''}`;
    }
  }
  audio?.voice.set(wind);
  windBar.style.width = `${Math.min(100, (wind / 1.2) * 100)}%`;
  drawPlot();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
