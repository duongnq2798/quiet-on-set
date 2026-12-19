import { DEFAULT_CALIBRATION, type Calibration } from '../../src/renderer/breath/calibrator';
import { BreathEngine } from '../../src/renderer/breath/engine';
import type { GateState } from '../../src/renderer/breath/gate';
import type { Fixture } from './fixtures';

export interface ReplayFrame {
  tMs: number;
  wind: number;
  state: GateState;
}

/** Plays a fixture through the engine at a 60 Hz "render" clock that equals the SDK clock. */
export function replay(fx: Fixture, cal: Calibration = DEFAULT_CALIBRATION, stepMs = 1000 / 60): ReplayFrame[] {
  const engine = new BreathEngine(cal);
  const out: ReplayFrame[] = [];
  let si = 0;
  let vi = 0;
  const t1 = fx.samples[fx.samples.length - 1].tMs;
  for (let now = fx.samples[0].tMs; now <= t1; now += stepMs) {
    while (vi < fx.validation.length && fx.validation[vi].tMs <= now) engine.pushValidation(fx.validation[vi++].code);
    while (si < fx.samples.length && fx.samples[si].tMs <= now) {
      const s = fx.samples[si++];
      engine.pushSample(s, s.tMs);
    }
    const f = engine.step(now);
    out.push({ tMs: now, wind: f.wind, state: f.gate.state });
  }
  return out;
}
