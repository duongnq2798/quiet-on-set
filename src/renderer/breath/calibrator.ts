// 4 s guided breath (2 s in, 2 s out) → trace polarity and the player's exhale slope scale. Spec §5.

export interface Calibration {
  /** 1: inhaling raises the trace. The exhale-direction slope is -polarity * slope. */
  polarity: 1 | -1;
  scale: number;
  confident: boolean;
}

export interface SlopePoint {
  tMs: number;
  slope: number;
}

export const CALIBRATION = {
  durationMs: 4000,
  confidence: 0.5,
  scaleMin: 1,
  scaleMax: 6,
  scalePercentile: 0.8,
  minExhalePoints: 10,
} as const;

/** Measured in the spike: inhaling raises the chest trace. */
export const DEFAULT_CALIBRATION: Readonly<Calibration> = Object.freeze({ polarity: 1, scale: 2.5, confident: false });

export function calibrate(points: SlopePoint[], startMs: number): Calibration {
  const mid = startMs + CALIBRATION.durationMs / 2;
  const end = startMs + CALIBRATION.durationMs;
  let first = 0;
  let second = 0;
  let total = 0;
  for (const p of points) {
    if (p.tMs < startMs || p.tMs >= end) continue;
    total += Math.abs(p.slope);
    if (p.tMs < mid) first += p.slope;
    else second += p.slope;
  }
  const diff = first - second;
  if (total === 0 || Math.abs(diff) <= CALIBRATION.confidence * total) return { ...DEFAULT_CALIBRATION };

  const polarity: 1 | -1 = diff > 0 ? 1 : -1;
  const exhale = points
    .filter((p) => p.tMs >= mid && p.tMs < end)
    .map((p) => -polarity * p.slope)
    .filter((v) => v > 0)
    .sort((a, b) => a - b);
  if (exhale.length < CALIBRATION.minExhalePoints) return { polarity, scale: DEFAULT_CALIBRATION.scale, confident: true };
  const p = exhale[Math.min(exhale.length - 1, Math.floor(CALIBRATION.scalePercentile * exhale.length))];
  return { polarity, scale: Math.min(CALIBRATION.scaleMax, Math.max(CALIBRATION.scaleMin, p)), confident: true };
}
