import { createTake, TAKE, type Take } from './take';

export const PUNCH = { preS: 2, postS: 2, crossfadeS: 0.15 } as const;

export function punchWindow(cueS: number): { fromS: number; toS: number } {
  return { fromS: Math.max(0, cueS - PUNCH.preS), toS: Math.min(TAKE.durationS, cueS + PUNCH.postS) };
}

/** New take = base, with [fromS, toS) taken from insert and 150 ms crossfades at both edges. */
export function applyPunch(base: Take, insert: Take, fromS: number, toS: number, id: number, label: string): Take {
  const out = createTake(id, label, base.source);
  out.wind.set(base.wind);
  out.gated.set(base.gated);
  out.reasons.set(base.reasons);
  out.calibration = base.calibration;
  out.insights = base.insights + insert.insights;
  out.log = [
    ...base.log.filter((e) => e.tS < fromS || e.tS >= toS),
    ...insert.log.filter((e) => e.tS >= fromS && e.tS < toS),
  ].sort((x, y) => x.tS - y.tS);
  out.derivedFrom = `${base.label} with ${fromS.toFixed(1)}–${toS.toFixed(1)} s re-recorded`;
  const a = Math.round(fromS * TAKE.fps);
  const b = Math.round(toS * TAKE.fps);
  const fade = Math.max(1, Math.round(PUNCH.crossfadeS * TAKE.fps));
  for (let i = a; i < b && i < TAKE.frames; i++) {
    const w = Math.min(1, (i - a + 1) / fade, (b - i) / fade);
    out.wind[i] = base.wind[i] * (1 - w) + insert.wind[i] * w;
    const fromInsert = w >= 0.5;
    out.gated[i] = fromInsert ? insert.gated[i] : base.gated[i];
    out.reasons[i] = fromInsert ? insert.reasons[i] : base.reasons[i];
  }
  return out;
}
