// The controller: studio state, one take run at a time, playback and the final cut, keys and focus.
// Everything shown comes from buildView(); views only draw it.
import sampleData from '../../assets/sample-take.json';
import type { ChestSample, PreviewFrame, TakeStatus } from '../shared/ipc';
import { AbMixer } from './audio/mixer';
import { bellDue, Sfx, waterGain } from './audio/sfx';
import { cueById } from './scene/cues';
import { ERRORS, type ErrorState } from './studio/errors';
import { keyAction, type KeyAction } from './studio/keys';
import {
  canPunch, canRecord, canSample, deleteAllStep, initialStudio, onAirTake, reduce, STUDIO,
  type StudioAction, type StudioState,
} from './studio/studio';
import { LiveLink } from './take/liveLink';
import { applyPunch, punchWindow } from './take/punchIn';
import { TakeRunner } from './take/runner';
import { SampleFeed, type SampleTake } from './take/sampleFeed';
import { createTake, TAKE, windAt, type Take } from './take/take';
import { byId } from './ui/dom';
import { Screen } from './ui/screen';
import { buildView } from './ui/viewModel';

const SAMPLE_PUNCH_OFFSET_MS = 14_000;
const RENDER_MS = 1000 / 30;

interface Run {
  mode: 'live' | 'sample-run';
  runner: TakeRunner;
  feed: SampleFeed | null;
  punch: { fromS: number; toS: number; baseId: number } | null;
  preview: PreviewFrame | null;
  frameWind: number;
}

let studio: StudioState = initialStudio();
let hasKey = false;
let run: Run | null = null;
let error: ErrorState | null = null;
let nextId = 1;
let deleteArmedAt: number | null = null;
let lastKind: 'live' | 'sample' | 'punch' = 'live';
const link = new LiveLink();
const play = { s: 0, playing: false, startedAt: 0, startS: 0 };
let audio: { ctx: AudioContext; mixer: AbMixer; sfx: Sfx | null } | null = null;
let lastBellS: number | null = null;

const screen = new Screen({
  cue: (id) => dispatch({ type: 'cue', cue: id }),
  select: (id) => { dispatch({ type: 'select', id }); },
  remove: (id) => removeTake(id),
  seek: (s) => seek(s),
});

const $btn = (id: string) => byId<HTMLButtonElement>(id);

// ---------- audio ----------
function ensureAudio(): void {
  if (!audio) {
    const ctx = new AudioContext();
    audio = { ctx, mixer: new AbMixer(ctx, ctx.destination), sfx: null };
  }
  void audio.ctx.resume();
}

// ---------- state ----------
function dispatch(a: StudioAction): void {
  const before = studio;
  studio = reduce(studio, a);
  if (studio.screen !== 'final' && before.screen === 'final') stopFinal();
  kick();
}

function busyEnv() {
  return { hasKey, busy: run !== null };
}

function seek(s: number): void {
  if (run || studio.screen !== 'studio') return;
  play.s = Math.min(TAKE.durationS, Math.max(0, s));
  play.startS = play.s;
  play.startedAt = performance.now();
  kick();
}

function togglePlay(): void {
  if (run || !onAirTake(studio)) return;
  ensureAudio();
  if (play.playing) {
    play.playing = false;
  } else {
    if (play.s >= TAKE.durationS - 0.01) play.s = 0;
    play.playing = true;
    play.startS = play.s;
    play.startedAt = performance.now();
  }
  kick();
}

// ---------- runs ----------
function startRun(kind: 'live' | 'sample' | 'punch'): void {
  if (run) return;
  const env = busyEnv();
  if (kind === 'live' && !canRecord(studio, env).ok) return;
  if (kind === 'sample' && !canSample(studio, env).ok) return;
  if (kind === 'punch' && !canPunch(studio, env).ok) return;
  ensureAudio();
  error = null;
  play.playing = false;
  lastKind = kind;
  dispatch({ type: 'run-start' }); // a pending undo could otherwise push the new take out when it lands

  let punch: Run['punch'] = null;
  let source: 'live' | 'sample' = kind === 'sample' ? 'sample' : 'live';
  if (kind === 'punch') {
    const base = onAirTake(studio)!;
    const cue = cueById(studio.punchCue)!;
    const w = punchWindow(cue.atS);
    punch = { ...w, baseId: base.id };
    source = base.source;
  }
  const take = createTake(nextId, `Take ${nextId}`, source);
  const runner = punch ? new TakeRunner(take, punch.fromS, punch.toS) : new TakeRunner(take);
  const mode = source === 'live' ? 'live' : 'sample-run';
  const now = performance.now();
  runner.open(now);
  let feed: SampleFeed | null = null;
  if (mode === 'sample-run') {
    feed = new SampleFeed(sampleData as SampleTake, 1500, punch ? SAMPLE_PUNCH_OFFSET_MS : 0);
    feed.start(now);
  }
  run = { mode, runner, feed, punch, preview: null, frameWind: 0 };
  if (mode === 'live') {
    const token = link.begin();
    void window.qos.startTake().then((ok) => {
      const next = link.afterStart(token, ok);
      if (next === 'discard') discardRun(false); // the error status (if any) has already been shown
      else if (next === 'stop') void window.qos.stopTake(); // opened after the take was dropped: close it
    });
  }
  kick();
  requestAnimationFrame(() => byId('stop').focus());
}

/** Stop, Esc, an error, or the SDK stopping early: nothing of the take is kept (spec §7). */
function discardRun(callStop = true): void {
  const r = run;
  if (!r) return;
  run = null;
  if (r.mode === 'live') {
    link.end();
    if (callStop) void window.qos.stopTake();
  }
  audio?.mixer.silence();
  kick();
  // Stop was focused and is now hidden: put focus somewhere real (an error tag takes it if one shows).
  if (!error) focusLaneOrRecord(null);
}

function finishRun(r: Run): void {
  run = null;
  if (r.mode === 'live') {
    link.end();
    void window.qos.stopTake();
  }
  audio?.mixer.silence();
  const take = r.runner.take;
  let added: Take = take;
  if (r.punch) {
    const base = studio.takes.find((t) => t.id === r.punch!.baseId);
    if (!base) { kick(); return; } // the base was deleted meanwhile; nothing to punch into
    added = applyPunch(base, take, r.punch.fromS, r.punch.toS, nextId, `Take ${nextId}`);
  }
  nextId++;
  dispatch({ type: 'add', take: added });
  play.s = 0;
  play.startS = 0;
  kick();
  // After a take, Play has focus: Space listens back at once (a keycap would take Space as "select").
  requestAnimationFrame(() => $btn('play').focus());
}

// ---------- final cut ----------
function startFinal(): void {
  ensureAudio();
  stopFinal();
  audio!.sfx = new Sfx(audio!.ctx, audio!.ctx.destination);
  lastBellS = null;
  play.s = 0;
  play.startS = 0;
  play.startedAt = performance.now();
  play.playing = true;
  kick();
}

function stopFinal(): void {
  audio?.sfx?.dispose();
  if (audio) audio.sfx = null;
  play.playing = false;
}

// ---------- deleting ----------
function removeTake(id: number): void {
  if (run || studio.screen === 'final') return;
  const idx = studio.takes.findIndex((t) => t.id === id);
  dispatch({ type: 'delete', id, now: performance.now() });
  if (!onAirTake(studio)) play.playing = false;
  const next = studio.takes[Math.min(idx, studio.takes.length - 1)];
  focusLaneOrRecord(next?.id ?? null);
}

function deleteAll(): void {
  if (run || studio.screen === 'final') return;
  const now = performance.now();
  const step = deleteAllStep(deleteArmedAt, now);
  if (step === 'ignore') return; // a double-click or a held Enter is not a second press
  if (step === 'arm') {
    deleteArmedAt = now;
    kick();
    return;
  }
  deleteArmedAt = null;
  play.playing = false;
  dispatch({ type: 'delete-all' });
  focusLaneOrRecord(null);
}

// ---------- focus ----------
function focusLaneOrRecord(id: number | null): void {
  requestAnimationFrame(() => {
    const cap = id === null ? null : document.querySelector<HTMLButtonElement>(`.keycap[data-id="${id}"]`);
    (cap ?? (canRecord(studio, busyEnv()).ok ? $btn('record') : $btn('sample'))).focus();
  });
}

// ---------- IPC ----------
window.qos.onStatus((s: TakeStatus) => {
  if (s.phase === 'error') {
    const wasLive = run?.mode === 'live';
    error = { kind: s.errorKind ?? 'sdk', detail: s.detail ?? null, discarded: wasLive };
    if (wasLive) discardRun(false);
    kick();
    requestAnimationFrame(() => byId('err-action').focus());
    return;
  }
  // A stopped (or late running) from the previous session can arrive after a new take began.
  const ev = link.status(s.phase);
  if (!run || run.mode !== 'live' || ev === 'ignore') return;
  if (ev === 'running') run.runner.running(performance.now());
  if (ev === 'stopped' && !run.runner.done) discardRun(false);
});
window.qos.onSample((s: ChestSample) => { if (run?.mode === 'live') run.runner.sample(s, performance.now()); });
window.qos.onValidation((code) => { if (run?.mode === 'live') run.runner.validation(code); });
window.qos.onInsights((n) => { if (run?.mode === 'live') run.runner.insights(n); });
window.qos.onPreview((f) => { if (run?.mode === 'live') { run.preview = f; kick(); } });
void window.qos.hasKey().then((has) => { hasKey = has; kick(); });

// ---------- buttons ----------
const on = (id: string, fn: () => void) => byId(id).addEventListener('click', () => { ensureAudio(); fn(); });
on('allow', () => { dispatch({ type: 'allow' }); focusLaneOrRecord(null); });
on('decline', () => {
  if (run?.mode === 'live') discardRun(); // withdrawing consent turns the camera off at once
  dispatch({ type: 'decline' });
  requestAnimationFrame(() => $btn('sample').focus());
});
on('consent-open', () => {
  if (run) return; // the (i) card opens only between takes
  dispatch({ type: 'reopen-consent' });
  requestAnimationFrame(() => $btn('allow').focus());
});
on('consent-close', () => { dispatch({ type: 'close-consent' }); focusLaneOrRecord(null); });
on('record', () => startRun('live'));
on('sample', () => startRun('sample'));
on('stop', () => discardRun());
on('play', togglePlay);
on('ab-a', () => dispatch({ type: 'slot', slot: 'a' }));
on('ab-b', () => dispatch({ type: 'slot', slot: 'b' }));
on('punch-btn', () => startRun('punch'));
on('keep', () => {
  const t = onAirTake(studio);
  if (!t) return;
  dispatch({ type: 'keep', id: t.id });
  startFinal();
  requestAnimationFrame(() => $btn('replay').focus());
});
on('replay', startFinal);
on('final-back', () => { dispatch({ type: 'leave-final' }); focusLaneOrRecord(studio.kept); });
byId('delete-all').addEventListener('click', (e) => { if ((e as MouseEvent).detail <= 1) deleteAll(); });
on('undo-btn', () => { if (run) return; dispatch({ type: 'undo' }); focusLaneOrRecord(null); });
on('err-close', () => { error = null; kick(); focusLaneOrRecord(null); });
on('err-action', () => {
  const kind = error ? ERRORS[error.kind].action : 'retry';
  error = null;
  // Try again repeats what failed: a punch-in retries the punch-in, not a whole take.
  startRun(kind === 'sample' ? 'sample' : lastKind === 'punch' ? 'punch' : 'live');
  kick();
});
byId('ab').addEventListener('keydown', (e) => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  const slot = studio.onAir === 'a' ? 'b' : 'a';
  dispatch({ type: 'slot', slot });
  $btn(`ab-${studio.onAir}`).focus();
});

// ---------- keys ----------
function act(a: KeyAction): boolean {
  switch (a) {
    case 'record': startRun('live'); return true;
    case 'stop': discardRun(); return true;
    case 'play': togglePlay(); return true;
    case 'slot-a': dispatch({ type: 'slot', slot: 'a' }); return true;
    case 'slot-b': dispatch({ type: 'slot', slot: 'b' }); return true;
    case 'punch': startRun('punch'); return true;
    case 'close':
      if (studio.screen === 'final') { dispatch({ type: 'leave-final' }); focusLaneOrRecord(studio.kept); }
      else { dispatch({ type: 'close-consent' }); focusLaneOrRecord(null); }
      return true;
    case 'select-1': case 'select-2': case 'select-3': case 'select-4': {
      const t = studio.takes[Number(a.slice(-1)) - 1];
      if (t) dispatch({ type: 'select', id: t.id });
      return !!t;
    }
    default: return false;
  }
}

// A held Enter or Space on a focused button would click it again on every repeat (Record then Stop, Keep then Replay).
window.addEventListener('keydown', (e) => {
  if (e.repeat && e.target instanceof HTMLButtonElement && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
}, true);

window.addEventListener('keydown', (e) => {
  const t = e.target as Element | null;
  const target = t instanceof HTMLButtonElement || t instanceof HTMLElement && t.tagName === 'SUMMARY' ? 'button'
    : t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement ? 'field' : 'other';
  if (e.key === 'Escape' && error && !run && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    error = null;
    kick();
    focusLaneOrRecord(null);
    return;
  }
  const a = keyAction({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, repeat: e.repeat, target },
    { live: run !== null, screen: studio.screen });
  if (a === null) return;
  ensureAudio();
  if (act(a)) e.preventDefault();
});

// ---------- the loop ----------
let looping = false;
let lastFrame = 0;
let lastRender = 0;

function kick(): void {
  if (looping) return;
  looping = true;
  lastFrame = performance.now();
  requestAnimationFrame(loop);
}

function needsLoop(now: number): boolean {
  return run !== null || play.playing || studio.undo !== null || (deleteArmedAt !== null && now - deleteArmedAt < STUDIO.deleteAllArmMs);
}

function loop(now: number): void {
  const dtS = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  if (deleteArmedAt !== null && now - deleteArmedAt > STUDIO.deleteAllArmMs) deleteArmedAt = null;
  if (studio.undo) studio = reduce(studio, { type: 'tick', now });

  let liveInput = null;
  if (run) {
    const r = run;
    if (r.feed) {
      const p = r.feed.poll(now);
      if (p.running) r.runner.running(now);
      for (const c of p.validation) r.runner.validation(c);
      for (const s of p.samples) r.runner.sample(s, now);
    }
    const frame = r.runner.step(now);
    r.frameWind = frame.wind;
    if (r.runner.done) {
      finishRun(r);
    } else {
      liveInput = { mode: r.mode, frame, take: r.runner.take, trace: r.runner.trace, preview: r.preview, punch: r.punch };
    }
  }

  if (play.playing) {
    play.s = play.startS + (now - play.startedAt) / 1000;
    if (play.s >= TAKE.durationS) {
      play.s = TAKE.durationS;
      play.playing = false;
    }
  }

  // Sound: live wind on B while a take runs; A/B at the playhead in playback; bell and water in the final cut.
  if (audio) {
    if (run) {
      audio.mixer.onAir('b');
      audio.mixer.set(0, run.frameWind);
    } else if (play.playing) {
      const wa = studio.a === null ? 0 : windOf(studio.a);
      const wb = studio.b === null ? 0 : windOf(studio.b);
      audio.mixer.onAir(studio.onAir);
      audio.mixer.set(wa, wb);
      if (audio.sfx) {
        if (bellDue(lastBellS, play.s)) audio.sfx.bell();
        audio.sfx.water(waterGain(play.s));
      }
      lastBellS = play.s;
    } else {
      audio.mixer.silence();
      audio.sfx?.water(0);
    }
  }

  if (now - lastRender >= RENDER_MS - 1 || !needsLoop(now)) {
    const vm = buildView({ studio, env: busyEnv(), live: liveInput, play: { s: play.s, playing: play.playing }, error, now });
    screen.render(vm, { deleteArmed: deleteArmedAt }, Math.min(0.1, (now - lastRender) / 1000), now);
    lastRender = now;
  }
  if (needsLoop(now)) requestAnimationFrame(loop);
  else looping = false;
}

function windOf(id: number): number {
  const t = studio.takes.find((x) => x.id === id);
  return t ? windAt(t, play.s) : 0;
}

// The first paint, before any input.
kick();
