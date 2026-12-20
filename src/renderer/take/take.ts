// A take is the wind envelope (30 points per second), why each frame gave no wind, and the
// light log. RAM only.
import type { Calibration } from '../breath/calibrator';
import type { GateReading } from '../breath/gate';

export const TAKE = { fps: 30, durationS: 20, frames: 600 } as const;

export interface Take {
  id: number;
  label: string;
  source: 'live' | 'sample';
  wind: Float32Array;
  gated: Uint8Array;
  /** Per frame: a REASON value. */
  reasons: Uint8Array;
  calibration: Calibration | null;
  insights: number;
  log: TakeLogEntry[];
  /** For a punch-in: what it was made from, in plain words. */
  derivedFrom: string | null;
}

/** Why a frame gave no wind. ok = it could. gap = no frames arrived (stall, early end). */
export const REASON = { ok: 0, still: 1, validation: 2, noSignal: 3, gap: 4 } as const;
export type Reason = (typeof REASON)[keyof typeof REASON];

export function reasonOf(g: GateReading): Reason {
  return g.reason === 'still' ? REASON.still
    : g.reason === 'validation' ? REASON.validation
      : g.reason === 'no-signal' ? REASON.noSignal : REASON.ok;
}

export interface TakeLogEntry { tS: number; light: 'on' | 'off'; reason: Reason; validation: number }

export function createTake(id: number, label: string, source: 'live' | 'sample'): Take {
  return {
    id, label, source,
    wind: new Float32Array(TAKE.frames), gated: new Uint8Array(TAKE.frames), reasons: new Uint8Array(TAKE.frames),
    calibration: null, insights: 0, log: [], derivedFrom: null,
  };
}

export function frameIndex(tS: number): number {
  return Math.min(TAKE.frames - 1, Math.max(0, Math.floor(tS * TAKE.fps)));
}

export function windAt(take: Take, tS: number): number {
  const x = Math.min(TAKE.frames - 1, Math.max(0, tS * TAKE.fps));
  const i = Math.floor(x);
  const j = Math.min(TAKE.frames - 1, i + 1);
  return take.wind[i] + (take.wind[j] - take.wind[i]) * (x - i);
}

export function gatedAt(take: Take, tS: number): boolean {
  return take.gated[frameIndex(tS)] === 1;
}
