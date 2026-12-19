// Composes signal → gate → wind. Live: arrival/now are performance.now(); replay: sample tMs.
import type { ChestSample } from '../../shared/ipc';
import { DEFAULT_CALIBRATION, type Calibration, type SlopePoint } from './calibrator';
import { Gate, type GateReading } from './gate';
import { ChestSignal } from './signal';
import { WindSmoother, windTarget } from './windMapper';

export interface EngineFrame {
  wind: number;
  gate: GateReading;
}

const KEEP_SLOPES_MS = 10_000;

export class BreathEngine {
  private readonly signal = new ChestSignal();
  private readonly gate = new Gate();
  private readonly smoother = new WindSmoother();
  private cal: Calibration;
  private target = 0;
  private lastStep: number | null = null;
  private slopes: SlopePoint[] = [];

  constructor(cal: Calibration = DEFAULT_CALIBRATION) {
    this.cal = { ...cal };
  }

  get calibration(): Calibration {
    return { ...this.cal };
  }

  setCalibration(cal: Calibration): void {
    this.cal = { ...cal };
  }

  get lastSampleTMs(): number | null {
    return this.signal.lastTMs;
  }

  slopesSince(tMs: number): SlopePoint[] {
    return this.slopes.filter((p) => p.tMs >= tMs);
  }

  pushSample(s: ChestSample, arrivalMs: number): void {
    const slope = this.signal.push(s.tMs, s.chest);
    this.gate.onSample(arrivalMs, slope, this.cal.scale);
    this.target = windTarget(slope, this.cal);
    if (slope !== null) {
      this.slopes.push({ tMs: s.tMs, slope });
      const cutoff = s.tMs - KEEP_SLOPES_MS;
      let drop = 0;
      while (drop < this.slopes.length && this.slopes[drop].tMs < cutoff) drop++;
      if (drop) this.slopes.splice(0, drop);
    }
  }

  pushValidation(code: number): void {
    this.gate.onValidation(code);
  }

  step(nowMs: number): EngineFrame {
    const dtS = this.lastStep === null ? 0 : Math.max(0, (nowMs - this.lastStep) / 1000);
    this.lastStep = nowMs;
    const gate = this.gate.read(nowMs);
    if (gate.reopened) {
      this.signal.reset();
      this.target = 0;
    }
    const wind = this.smoother.step(this.target, gate.state === 'ok', dtS);
    return { wind, gate };
  }
}
