// Exhale slope → wind 0..1.2, then attack/release smoothing. Spec §5.
import type { Calibration } from './calibrator';
import { slopeLimit } from './gate';

export const WIND = { floor: 0.12, max: 1.2, riseTauS: 0.08, fallTauS: 0.4, gateTauS: 0.3 } as const;

export function windTarget(slope: number | null, cal: Calibration): number {
  if (slope === null || Math.abs(slope) > slopeLimit(cal.scale)) return 0;
  const raw = Math.max(0, -cal.polarity * slope) / cal.scale;
  return raw < WIND.floor ? 0 : Math.min(WIND.max, raw);
}

export class WindSmoother {
  value = 0;

  step(target: number, gateOk: boolean, dtS: number): number {
    if (!(dtS > 0)) return this.value;
    const goal = gateOk ? target : 0;
    const tau = !gateOk ? WIND.gateTauS : goal > this.value ? WIND.riseTauS : WIND.fallTauS;
    this.value += (goal - this.value) * (1 - Math.exp(-dtS / tau));
    return this.value;
  }

  reset(): void {
    this.value = 0;
  }
}
