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
  const a = Math.round(fromS * TAKE.fps);
  const b = Math.round(toS * TAKE.fps);
  const fade = Math.max(1, Math.round(PUNCH.crossfadeS * TAKE.fps));
  for (let i = a; i < b && i < TAKE.frames; i++) {
    const w = Math.min(1, (i - a + 1) / fade, (b - i) / fade);
    out.wind[i] = base.wind[i] * (1 - w) + insert.wind[i] * w;
    out.gated[i] = w >= 0.5 ? insert.gated[i] : base.gated[i];
  }
  return out;
}
