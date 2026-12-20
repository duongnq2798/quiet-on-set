// Builds design/data/takes.json for the design concepts: real chest-trace windows run through the
// app's own pipeline (SampleFeed → BreathEngine → calibrate → TakeRecorder), exactly as app.ts does.
// Run: node scripts/build-design-data.mjs
import fs from 'node:fs';
import { BreathEngine } from '../../src/renderer/breath/engine';
import { calibrate } from '../../src/renderer/breath/calibrator';
import { SampleFeed, type SampleTake } from '../../src/renderer/take/sampleFeed';
import { FLOW, TakeFlow } from '../../src/renderer/take/flow';
import { createTake, reasonOf, TAKE } from '../../src/renderer/take/take';
import { TakeRecorder } from '../../src/renderer/take/recorder';

interface Fix { samples: { tMs: number; chest: number }[]; validation: { tMs: number; code: number }[] }
const read = (p: string) => JSON.parse(fs.readFileSync(p, 'utf8')) as Fix;

function windowOf(f: Fix, fromMs: number, lenMs = 27_500): SampleTake {
  const samples = f.samples.filter((s) => s.tMs >= fromMs && s.tMs < fromMs + lenMs).map((s) => ({ tMs: s.tMs - fromMs, chest: s.chest }));
  const before = f.validation.filter((v) => v.tMs <= fromMs).at(-1);
  const validation = [{ tMs: 0, code: before?.code ?? 0 }, ...f.validation.filter((v) => v.tMs > fromMs && v.tMs < fromMs + lenMs).map((v) => ({ tMs: v.tMs - fromMs, code: v.code }))];
  return { samples, validation };
}

function replay(data: SampleTake, id: number, label: string) {
  const flow = new TakeFlow();
  const engine = new BreathEngine();
  const take = createTake(id, label, 'sample');
  const rec = new TakeRecorder(take);
  const feed = new SampleFeed(data, 0);
  const reasons: string[] = new Array(TAKE.frames).fill('ok');
  const chest: [number, number][] = [];
  let calStart: number | null = null;
  let calibrated = false;
  flow.open(0);
  feed.start(0);
  for (let now = 0; now < 40_000; now += 1000 / 60) {
    const p = feed.poll(now);
    if (p.running) flow.running(now);
    for (const c of p.validation) engine.pushValidation(c);
    for (const s of p.samples) engine.pushSample(s, now);
    const v = flow.view(now);
    const f = engine.step(now);
    if (v.phase === 'calibrating' && calStart === null) calStart = engine.lastSampleTMs;
    if (v.phase !== 'opening' && v.phase !== 'calibrating' && !calibrated) {
      calibrated = true;
      if (calStart !== null) engine.setCalibration(calibrate(engine.slopesSince(calStart), calStart));
    }
    if (v.phase === 'performing' && v.sceneS !== null) {
      rec.write(v.sceneS, f.wind, reasonOf(f.gate), f.gate.validation);
      const i = Math.min(TAKE.frames - 1, Math.floor(v.sceneS * TAKE.fps));
      reasons[i] = f.gate.state === 'ok' ? 'ok' : f.gate.reason;
      for (const s of p.samples) chest.push([+v.sceneS.toFixed(3), +s.chest.toFixed(4)]);
    }
    if (v.phase === 'done') { rec.finish(); break; }
  }
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  const cal = engine.calibration;
  return {
    id, label,
    calibration: { polarity: cal.polarity, scale: r3(cal.scale), confident: cal.confident },
    wind: Array.from(take.wind, r3),
    gated: Array.from(take.gated),
    gateReason: reasons,
    chest,
    gatedShare: r3(take.gated.reduce((a, b) => a + b, 0) / TAKE.frames),
    windPeak: r3(Math.max(...take.wind)),
  };
}

const shorts = read('test/fixtures/shorts.json');
const run2 = read('test/fixtures/run2.json');
const sample = read('assets/sample-take.json');
const out = {
  note: 'Real SmartSpectra 3.5.0 chest-trace windows recorded 2026-12-19 by the developer (agreed to publish), replayed through the app pipeline. Numbers only. Each take: 30 values per second over a 20 s scene; gated = QUIET ON SET was lit.',
  fps: TAKE.fps,
  durationS: TAKE.durationS,
  flow: { calibrateMs: FLOW.calibrateMs, countdownMs: FLOW.countdownMs, hardStopS: 34 },
  cues: [
    { id: 'sail', label: 'Sail fills', atS: 6 },
    { id: 'bell', label: 'Buoy bell', atS: 12 },
    { id: 'calm', label: 'Water settles', fromS: 17, toS: 20 },
  ],
  takes: [
    replay(sample, 1, 'Take 1'),
    replay(windowOf(shorts, 92_000), 2, 'Take 2'),
  ],
  liveTake: replay(windowOf(run2, 138_000), 3, 'Take 3 (quiet breathing, then talking)'),
};
fs.writeFileSync('design/data/takes.json', JSON.stringify(out));
for (const t of [...out.takes, out.liveTake]) console.log(t.label, 'peak', t.windPeak, 'gated', t.gatedShare, 'cal', JSON.stringify(t.calibration), 'chest', t.chest.length);
