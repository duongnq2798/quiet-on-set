// Everything the screen shows for one frame, computed from state. Pure, so every state can be tested
// and the design harness can build any state without a camera.
import type { ChestSample, PreviewFrame } from '../../shared/ipc';
import { cueById } from '../scene/cues';
import { ERRORS, validationHint, type ErrorState } from '../studio/errors';
import {
  canPunch, canRecord, canSample, onAirId, onAirTake, STUDIO,
  type Allowed, type StudioEnv, type StudioState,
} from '../studio/studio';
import { FLOW, type FlowPhase } from '../take/flow';
import { lightShare, takeNotes } from '../take/notes';
import { punchWindow } from '../take/punchIn';
import type { RunnerFrame } from '../take/runner';
import { frameIndex, REASON, TAKE, windAt, type Take } from '../take/take';

export type Mode = 'idle' | 'live' | 'sample-run' | 'playback' | 'final';

export interface LaneView {
  id: number; key: number; label: string; source: 'live' | 'sample'; slot: 'a' | 'b' | null; onAir: boolean;
  wind: Float32Array; reasons: Uint8Array; upToS: number | null; fromS: number; notes: string[]; kept: boolean;
  /** Second line under the live lane's name: live, playback, or the punch window. */
  sub?: string;
}

export interface LogRow { label: string; calibration: string; lightPct: number; insights: number }

export interface ViewModel {
  screen: 'consent' | 'studio' | 'final';
  consent: StudioState['consent'];
  mode: Mode;
  phase: FlowPhase;
  phaseLeftMs: number;
  camera: { on: boolean; title: 'Camera on' | 'Camera off'; line: string; preview: PreviewFrame | null; hint: string | null };
  lamp: { sign: 'CAMERA OFF' | 'QUIET ON SET'; lit: boolean; why: string };
  playbackTag: boolean;
  sceneTag: string | null;
  /** The (i) consent card can open only between takes. */
  infoAllowed: boolean;
  sceneSay: { big: string; small: string } | null;
  sceneS: number | null;
  wind: number;
  trace: ChestSample[] | null;
  kept: { written: number; total: number; lightShare: number; insights: number } | null;
  numbers: { label: string; values: Float32Array; reasons: Uint8Array; litS: number } | null;
  log: LogRow[];
  lanes: LaneView[];
  liveLaneOnly: boolean;
  ab: { a: { id: number; label: string } | null; b: { id: number; label: string } | null; onAir: 'a' | 'b' };
  playheadS: number;
  playing: boolean;
  cue: string | null;
  punch: { fromS: number; toS: number } | null;
  record: Allowed;
  sample: Allowed;
  punchAllowed: Allowed;
  onAirLabel: string | null;
  error: { title: string; hint: string; detail: string | null; action: 'retry' | 'sample' | null; discarded: boolean } | null;
  undo: { label: string; leftMs: number } | null;
  finalTitle: string | null;
  announce: string;
}

export interface LiveInput {
  mode: 'live' | 'sample-run';
  frame: RunnerFrame;
  take: Take;
  trace: ChestSample[];
  preview: PreviewFrame | null;
  punch: { fromS: number; toS: number } | null;
}

export interface BuildInput {
  studio: StudioState;
  env: StudioEnv;
  live: LiveInput | null;
  play: { s: number; playing: boolean };
  error: ErrorState | null;
  now: number;
}

/** Why the light is on, in the product voice. */
export function lightWhy(reason: number, validation: number): string {
  if (reason === REASON.still) return 'Movement or talking';
  if (reason === REASON.validation) return validationHint(validation) ?? 'Framing';
  if (reason === REASON.noSignal) return 'Signal lost';
  return '';
}

const REASON_OF_GATE = { ok: REASON.ok, still: REASON.still, validation: REASON.validation, 'no-signal': REASON.noSignal } as const;

const PHASE_SAY: Record<FlowPhase, string> = {
  idle: '', opening: 'Camera on. Finding you.', calibrating: 'Calibrating. Breathe in, then out.',
  countdown: 'Quiet on set. Count-in.', performing: 'Rolling.', done: 'Take finished.',
};

function lanesOf(s: StudioState): LaneView[] {
  const air = onAirId(s);
  return s.takes.map((t, i) => ({
    id: t.id, key: i + 1, label: t.label, source: t.source,
    slot: s.a === t.id ? 'a' : s.b === t.id ? 'b' : null,
    onAir: t.id === air, wind: t.wind, reasons: t.reasons, upToS: null, fromS: 0,
    notes: takeNotes(t).filter((n) => !/calibrat/i.test(n)), // calibration has its own column in the log
    kept: s.kept === t.id,
  }));
}

function litSeconds(t: Take): number {
  return Math.round(lightShare(t) * TAKE.durationS * 10) / 10;
}

export function buildView(input: BuildInput): ViewModel {
  const { studio: s, env, live, play, error } = input;
  const air = onAirTake(s);
  const mode: Mode = live ? live.mode : s.screen === 'final' ? 'final' : air ? 'playback' : 'idle';
  const f = live?.frame ?? null;
  const phase: FlowPhase = f ? f.phase : 'idle';
  const phaseLeftMs = !f ? 0
    : f.phase === 'calibrating' ? Math.max(0, FLOW.calibrateMs - f.phaseElapsedMs)
      : f.phase === 'countdown' ? Math.max(0, FLOW.countdownMs - f.phaseElapsedMs) : 0;

  // Camera: on only for a live take; the sample never claims it.
  const lastLive = [...s.takes].reverse().find((t) => t.source === 'live') ?? null;
  const camOn = live?.mode === 'live';
  const camera: ViewModel['camera'] = camOn
    ? {
      on: true, title: 'Camera on',
      line: phase === 'opening' ? 'Finding you' : f!.gate.reason === 'no-signal' ? 'Looking for your chest again' : 'Reading your chest',
      // main stops previews 7 s into running; the last frame must not sit there frozen through the scene
      preview: phase === 'opening' || phase === 'calibrating' || phase === 'countdown' ? live!.preview : null,
      hint: validationHint(f!.gate.validation),
    }
    : {
      on: false, title: 'Camera off', preview: null, hint: null,
      line: live?.mode === 'sample-run' ? 'Playing the sample. The camera stays off.'
        : lastLive ? `Off since ${lastLive.label} ended.` : 'Nothing is reading you.',
    };

  // The lamp: red only while a take performs with the gate closed (never in the count-in or playback).
  const lit = !!f && phase === 'performing' && f.gate.state !== 'ok';
  const lamp: ViewModel['lamp'] = !live || error
    ? { sign: 'CAMERA OFF', lit: false, why: 'Lights on movement or talk' }
    : lit
      ? { sign: 'QUIET ON SET', lit: true, why: `ON · ${lightWhy(REASON_OF_GATE[f!.gate.reason], f!.gate.validation)}` }
      : { sign: 'QUIET ON SET', lit: false, why: live.mode === 'sample-run' ? 'Sample · light off' : 'Camera on · light off' };

  const sceneS = f ? f.sceneS : mode === 'playback' || mode === 'final' ? play.s : null;
  const wind = f ? f.wind : air && (mode === 'playback' || mode === 'final') ? windAt(air, play.s) : 0;

  // What is kept so far, during a run.
  let kept: ViewModel['kept'] = null;
  if (live) {
    const from = live.punch?.fromS ?? 0;
    const total = Math.round(((live.punch?.toS ?? TAKE.durationS) - from) * TAKE.fps);
    const written = phase === 'performing' && f!.sceneS !== null ? Math.min(total, Math.max(0, Math.floor((f!.sceneS - from) * TAKE.fps))) : 0;
    const start = frameIndex(from);
    let n = 0;
    for (let i = start; i < start + written; i++) if (live.take.reasons[i] >= 1 && live.take.reasons[i] <= 3) n++;
    kept = { written, total, lightShare: written ? n / written : 0, insights: live.take.insights };
  }

  let lanes = lanesOf(s);
  const liveLaneOnly = !!live;
  if (live) {
    lanes = [{
      id: live.take.id, key: 0,
      label: live.punch ? air?.label ?? live.take.label : live.mode === 'sample-run' ? `${live.take.label}, sample` : live.take.label,
      sub: live.punch ? `punch ${live.punch.fromS}–${live.punch.toS}\u00a0s` : live.take.source === 'sample' ? 'playback' : 'live',
      source: live.take.source, slot: null, onAir: true, wind: live.take.wind, reasons: live.take.reasons,
      upToS: f!.sceneS ?? (phase === 'done' ? TAKE.durationS : live.punch?.fromS ?? 0), fromS: live.punch?.fromS ?? 0,
      notes: [], kept: false,
    }];
  }

  const slot = (id: number | null) => {
    const t = id === null ? null : s.takes.find((x) => x.id === id) ?? null;
    return t ? { id: t.id, label: t.label } : null;
  };

  const cue = cueById(s.punchCue);
  const punch = live?.punch ?? (cue ? punchWindow(cue.atS) : null);
  const errCopy = error ? ERRORS[error.kind] : null;
  const undo = s.undo ? { label: `${s.undo.take.label} deleted`, leftMs: Math.max(0, STUDIO.undoMs - (input.now - s.undo.at)) } : null;
  const keptTake = s.kept === null ? null : s.takes.find((t) => t.id === s.kept) ?? null;

  const numbersTake = live ? null : air;
  const announce = errCopy ? `${errCopy.title}. ${errCopy.hint}${error!.discarded ? ' The take was not kept.' : ''}`
    : live ? `${PHASE_SAY[phase]}${lit ? ` Light on: ${lightWhy(REASON_OF_GATE[f!.gate.reason], f!.gate.validation)}.` : ''}`
      : undo ? `${undo.label}. Undo is available for 5 seconds.`
        : s.screen === 'final' && keptTake ? `Final cut: ${keptTake.label}.`
          : s.screen === 'consent' ? 'Camera off. Before the camera opens.'
            : s.takes.length ? `${s.takes.length} ${s.takes.length === 1 ? 'take' : 'takes'}. ${air ? `${air.label} on air.` : ''}`.trim()
              : 'Camera off.';

  return {
    screen: s.screen,
    infoAllowed: !live,
    consent: s.consent,
    mode, phase, phaseLeftMs, camera, lamp,
    playbackTag: !error && (mode === 'sample-run' || ((mode === 'playback' || mode === 'final') && air?.source === 'sample')),
    sceneTag: mode === 'live' ? (phase !== 'performing' ? null : live!.punch ? `Punch-in on ${air?.label ?? 'the take'} · ${live!.punch.fromS.toFixed(1)}–${live!.punch.toS.toFixed(1)} s` : 'Live take')
      : mode === 'sample-run' ? null
        : mode === 'playback' ? (input.play.playing ? `Playing ${air!.label}` : `${air!.label} cued`)
          : null,
    sceneSay: mode === 'idle' ? { big: 'This scene has no wind yet', small: 'Breathe out, silently, and the sail fills.' }
      : phase === 'opening' ? { big: 'Find your frame', small: 'The scene waits for calibration and a 3 s count-in.' } : null,
    sceneS, wind,
    trace: live ? live.trace : null,
    kept,
    numbers: numbersTake ? { label: numbersTake.label, values: numbersTake.wind, reasons: numbersTake.reasons, litS: litSeconds(numbersTake) } : null,
    log: s.takes.map((t) => ({
      label: t.label,
      calibration: t.calibration ? (t.calibration.confident ? 'From your breath' : 'Default') : t.source === 'sample' ? 'Default' : 'Default',
      lightPct: Math.round(lightShare(t) * 100),
      insights: t.insights,
    })),
    lanes, liveLaneOnly,
    ab: { a: slot(s.a), b: slot(s.b), onAir: s.onAir },
    playheadS: live ? (f!.sceneS ?? live.punch?.fromS ?? 0) : play.s,
    playing: play.playing,
    cue: s.punchCue,
    punch,
    record: canRecord(s, env),
    sample: canSample(s, env),
    punchAllowed: canPunch(s, env),
    onAirLabel: air?.label ?? null,
    error: errCopy ? { title: errCopy.title, hint: errCopy.hint, detail: error!.detail, action: errCopy.action, discarded: error!.discarded } : null,
    undo,
    finalTitle: s.screen === 'final' && keptTake ? keptTake.label : null,
    announce,
  };
}
