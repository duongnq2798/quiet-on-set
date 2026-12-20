// What a take did, in plain words. Never a score.
import { REASON, TAKE, type Reason, type Take } from './take';

export const NOTES = { windyMin: 0.12, maxStretches: 3, minStretchS: 0.3 } as const;

export interface Stretch { fromS: number; toS: number; reason: Reason }

const WHY: Record<1 | 2 | 3, string> = { 1: 'movement or talking', 2: 'framing', 3: 'signal lost' };
const s1 = (x: number) => x.toFixed(1);

export function stretches(take: Take): Stretch[] {
  const out: Stretch[] = [];
  let i = 0;
  while (i < TAKE.frames) {
    const r = take.reasons[i] as Reason;
    if (r === REASON.ok) { i++; continue; }
    let j = i + 1;
    while (j < TAKE.frames && take.reasons[j] === r) j++;
    out.push({ fromS: i / TAKE.fps, toS: j / TAKE.fps, reason: r });
    i = j;
  }
  return out;
}

export function lightShare(take: Take): number {
  let n = 0;
  for (let i = 0; i < TAKE.frames; i++) if (take.reasons[i] >= 1 && take.reasons[i] <= 3) n++;
  return n / TAKE.frames;
}

export function takeNotes(take: Take): string[] {
  let peak = 0;
  let at = 0;
  for (let i = 0; i < TAKE.frames; i++) if (take.wind[i] > peak) { peak = take.wind[i]; at = i; }
  const notes = [peak >= NOTES.windyMin ? `Most wind at ${s1(at / TAKE.fps)} s.` : 'No wind in this take.'];
  const long = stretches(take).filter((s) => s.toS - s.fromS >= NOTES.minStretchS);
  for (const s of long.slice(0, NOTES.maxStretches)) {
    notes.push(s.reason === REASON.gap
      ? `No signal ${s1(s.fromS)}–${s1(s.toS)} s.`
      : `Light on ${s1(s.fromS)}–${s1(s.toS)} s: ${WHY[s.reason as 1 | 2 | 3]}.`);
  }
  if (long.length > NOTES.maxStretches) notes.push(`${long.length - NOTES.maxStretches} more stretches.`);
  if (take.calibration) {
    notes.push(take.calibration.confident ? 'Calibrated from your breath.' : 'Default calibration: the calibration breath was too even to read.');
  }
  if (take.derivedFrom) notes.push(`${take.derivedFrom}.`);
  return notes;
}
