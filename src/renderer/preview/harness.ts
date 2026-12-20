// Design harness (dev only, never loaded by main): draws any screen state from the real take data in
// design/data/takes.json, with a stub bridge that never opens a camera. ?state=<name>&still=1
import data from '../../../design/data/takes.json';
import type { GateReading } from '../breath/gate';
import { initialStudio, reduce, type StudioAction, type StudioState } from '../studio/studio';
import type { ErrorState } from '../studio/errors';
import { PUNCH } from '../take/punchIn';
import type { RunnerFrame } from '../take/runner';
import { createTake, REASON, TAKE, type Reason, type Take } from '../take/take';
import { Screen } from '../ui/screen';
import { buildView, type BuildInput, type LiveInput } from '../ui/viewModel';
import type { ChestSample, PreviewFrame } from '../../shared/ipc';

interface JsonTake {
  id: number; label: string; calibration: { polarity: 1 | -1; scale: number; confident: boolean };
  wind: number[]; gated: number[]; gateReason: (string | null)[]; chest: [number, number][];
}

const REASON_BY_NAME: Record<string, Reason> = { ok: REASON.ok, still: REASON.still, validation: REASON.validation, 'no-signal': REASON.noSignal };

function toTake(j: JsonTake, id: number, label: string, source: 'live' | 'sample'): Take {
  const t = createTake(id, label, source);
  const n = Math.min(TAKE.frames, j.wind.length);
  for (let i = 0; i < n; i++) {
    t.wind[i] = j.wind[i];
    t.gated[i] = j.gated[i];
    const r = j.gateReason[i];
    t.reasons[i] = r ? REASON_BY_NAME[r] ?? REASON.ok : j.gated[i] ? REASON.gap : REASON.ok;
  }
  for (let i = n; i < TAKE.frames; i++) { t.gated[i] = 1; t.reasons[i] = REASON.gap; }
  t.calibration = j.calibration;
  return t;
}

const D = data as unknown as { takes: JsonTake[]; liveTake: JsonTake };
const take1 = () => toTake(D.takes[0], 1, 'Take 1', 'sample');
const take2 = () => toTake(D.takes[1], 2, 'Take 2', 'live');
const copy = (t: Take, id: number) => { const c = toTake(D.takes[id % 2], id, `Take ${id}`, t.source); return c; };

const gate = (reason: GateReading['reason'], validation = 0): GateReading =>
  ({ state: reason === 'ok' ? 'ok' : reason === 'no-signal' ? 'lost' : 'hold', reason, validation, reopened: false });
const frame = (phase: RunnerFrame['phase'], more: Partial<RunnerFrame> = {}): RunnerFrame =>
  ({ phase, phaseElapsedMs: 0, sceneS: null, wind: 0, gate: gate('ok'), ...more });

function traceUpTo(j: JsonTake, s: number): ChestSample[] {
  return j.chest.filter(([t]) => t <= s && t >= s - 10).map(([t, chest]) => ({ tMs: t * 1000, chest }));
}

function liveTakeAt(s: number): Take {
  const t = toTake(D.liveTake, 3, 'Take 3', 'live');
  const upTo = Math.floor(s * TAKE.fps);
  for (let i = upTo; i < TAKE.frames; i++) { t.wind[i] = 0; t.gated[i] = 0; t.reasons[i] = REASON.ok; }
  return t;
}

function greyPreview(): PreviewFrame {
  const w = 160, h = 90;
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const dx = (x - 80) / 26, dy = (y - 40) / 30;
      const body = y > 62 && Math.abs(x - 80) < 44 - (90 - y) * 0.4;
      const v = dx * dx + dy * dy < 1 || body ? 120 : y < 32 ? 58 : 74;
      rgba[i] = rgba[i + 1] = rgba[i + 2] = v;
      rgba[i + 3] = 255;
    }
  }
  return { w, h, rgba };
}

const run = (...acts: StudioAction[]) => acts.reduce(reduce, initialStudio());
const allowed = (...more: StudioAction[]) => run({ type: 'allow' }, ...more);
const withTwo = (...more: StudioAction[]) => allowed({ type: 'add', take: take1() }, { type: 'add', take: take2() }, ...more);

type State = Omit<BuildInput, 'now'> & { now?: number };

function liveRun(f: RunnerFrame, s: number | null, more: Partial<LiveInput> = {}): LiveInput {
  return {
    mode: 'live', frame: f, take: liveTakeAt(s ?? 0),
    trace: s === null ? traceUpTo(D.liveTake, 3) : traceUpTo(D.liveTake, s), preview: null, punch: null, ...more,
  };
}

const ENV = { hasKey: true, busy: false };
const BUSY = { hasKey: true, busy: true };
const still = (s: StudioState, more: Partial<State> = {}): State =>
  ({ studio: s, env: ENV, live: null, play: { s: 0, playing: false }, error: null, ...more });
const err = (kind: ErrorState['kind'], detail: string | null, discarded: boolean): ErrorState => ({ kind, detail, discarded });

const LONG = 'SmartSpectra returned an error while processing the stream: '
  + 'physiology core failed to initialise the chest breathing pipeline because the frame source reported an unexpected '
  + 'pixel format after the camera driver renegotiated the resolution mid-session; the session was torn down to protect '
  + 'the camera handle. Internal trace: pipeline=chest_breathing stage=preprocess code=0x00000008 retry=false '
  + 'hint=restart the session and confirm the camera delivers 1280x720 at 30 fps in a supported pixel format. '
  + 'This message is deliberately long so the error tag can be checked for overflow at small window sizes.';

const STATES: Record<string, () => State> = {
  consent: () => still(initialStudio()),
  'consent-reopen': () => still(withTwo({ type: 'reopen-consent' }), { play: { s: 6, playing: false } }),
  framing: () => still(allowed(), { env: BUSY, live: liveRun(frame('opening', { phaseElapsedMs: 2400, gate: gate('no-signal', 7) }), null, { trace: [], preview: greyPreview() }) }),
  calibrating: () => still(allowed(), { env: BUSY, live: liveRun(frame('calibrating', { phaseElapsedMs: 1500 }), null, { preview: greyPreview() }) }),
  countdown: () => still(allowed(), { env: BUSY, live: liveRun(frame('countdown', { phaseElapsedMs: 1000, wind: 0.18, gate: gate('ok') }), null, { preview: greyPreview() }) }),
  take: () => {
    const t = liveTakeAt(12.5);
    return still(allowed(), { env: BUSY, live: liveRun(frame('performing', { phaseElapsedMs: 12_500, sceneS: 12.5, wind: 0, gate: gate('still') }), 12.5, { take: t }) });
  },
  lost: () => {
    const t = liveTakeAt(8.0);
    t.reasons.fill(REASON.noSignal, 222, 240);
    t.gated.fill(1, 222, 240);
    return still(allowed(), { env: BUSY, live: liveRun(frame('performing', { phaseElapsedMs: 8000, sceneS: 8.0, wind: 0, gate: gate('no-signal') }), 8.0, { take: t }) });
  },
  edit: () => still(withTwo({ type: 'cue', cue: 'sail' }), { play: { s: 6.0, playing: false } }),
  punch: () => {
    const s = withTwo({ type: 'cue', cue: 'sail' });
    const ins = createTake(3, 'Take 3', 'live');
    const from = 6 - PUNCH.preS;
    const src = toTake(D.liveTake, 9, 'x', 'live');
    for (let i = from * TAKE.fps; i < 5.5 * TAKE.fps; i++) { ins.wind[i] = src.wind[i + 60]; ins.reasons[i] = src.reasons[i + 60]; }
    return still(s, {
      env: BUSY,
      live: { mode: 'live', frame: frame('performing', { sceneS: 5.5, wind: ins.wind[164], gate: gate('ok') }), take: ins, trace: traceUpTo(D.liveTake, 7.5), preview: null, punch: { fromS: from, toS: 6 + PUNCH.postS } },
    });
  },
  final: () => still(withTwo({ type: 'keep', id: 2 }), { play: { s: 12.4, playing: true } }),
  'sample-run': () => {
    const t = toTake(D.takes[0], 1, 'Take 1', 'sample');
    for (let i = 270; i < TAKE.frames; i++) { t.wind[i] = 0; t.reasons[i] = REASON.ok; }
    return still(run({ type: 'decline' }), {
      env: BUSY,
      live: { mode: 'sample-run', frame: frame('performing', { sceneS: 9.0, wind: D.takes[0].wind[270], gate: gate('ok') }), take: t, trace: traceUpTo(D.takes[0], 9), preview: null, punch: null },
    });
  },
  'takes-4': () => {
    const a = take1(), b = take2();
    return still(allowed({ type: 'add', take: a }, { type: 'add', take: b }, { type: 'add', take: copy(a, 3) }, { type: 'add', take: copy(b, 4) }), { play: { s: 10, playing: false } });
  },
  undo: () => ({ ...still(withTwo({ type: 'delete', id: 2, now: 0 })), now: 1500 }),
  'declined-takes': () => still(run({ type: 'decline' }, { type: 'add', take: take1() }, { type: 'add', take: take2() }), { play: { s: 13.4, playing: false } }),
  'error-camera': () => still(allowed(), { error: err('camera', null, false) }),
  'error-no-key': () => still(allowed(), { env: { hasKey: false, busy: false }, error: err('no-key', null, false) }),
  'error-sdk-long': () => still(withTwo(), { error: err('sdk', LONG, true) }),
  'error-mid-take': () => still(allowed({ type: 'add', take: take1() }), { error: err('network', 'connect ETIMEDOUT 52.84.0.0:443', true) }),
};

// The stub bridge: nothing here can reach a camera, the SDK or the network.
const noop = () => () => undefined;
window.qos = {
  hasKey: async () => false, startTake: async () => false, stopTake: async () => undefined,
  onStatus: noop, onSample: noop, onValidation: noop, onPreview: noop, onInsights: noop,
};

const q = new URLSearchParams(location.search);
const name = q.get('state') ?? 'consent';
const make = STATES[name] ?? STATES.consent;
const isStill = q.get('still') === '1';
const screen = new Screen({ cue: () => undefined, select: () => undefined, remove: () => undefined, seek: () => undefined });
const base = make();
const t0 = performance.now();
const startS = base.play.s;

function draw(now: number, dtS: number) {
  const elapsed = (now - t0) / 1000;
  const play = base.play.playing && !isStill ? { s: Math.min(TAKE.durationS, startS + elapsed), playing: true } : base.play;
  const vm = buildView({ ...base, play, now: base.now ?? 0 });
  screen.render(vm, { deleteArmed: null }, dtS, 2000);
}

if (isStill) {
  draw(t0, 0);
} else {
  let last = t0;
  const loop = (now: number) => { draw(now, Math.min(0.1, (now - last) / 1000)); last = now; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
