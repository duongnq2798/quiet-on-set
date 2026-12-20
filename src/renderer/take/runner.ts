// One take in renderer time: engine + flow + recorder + calibration. Used for live, sample and punch-in.
import type { ChestSample } from '../../shared/ipc';
import { calibrate } from '../breath/calibrator';
import { BreathEngine } from '../breath/engine';
import type { GateReading } from '../breath/gate';
import { TakeFlow, type FlowView } from './flow';
import { TakeRecorder } from './recorder';
import { reasonOf, TAKE, type Take } from './take';

export interface RunnerFrame extends FlowView { wind: number; gate: GateReading }

const TRACE_MS = 10_000;

export class TakeRunner {
  readonly trace: ChestSample[] = [];
  private readonly flow: TakeFlow;
  private readonly engine = new BreathEngine();
  private readonly recorder: TakeRecorder;
  private calStartT: number | null = null;
  private calibrated = false;
  private finished = false;

  constructor(readonly take: Take, fromS = 0, toS: number = TAKE.durationS) {
    this.flow = new TakeFlow(fromS, toS);
    this.recorder = new TakeRecorder(take, fromS, toS);
  }

  get done(): boolean { return this.finished; }
  open(now: number): void { this.flow.open(now); }
  running(now: number): void { this.flow.running(now); }
  validation(code: number): void { this.engine.pushValidation(code); }
  insights(n: number): void { this.take.insights = n; }

  sample(s: ChestSample, arrival: number): void {
    this.engine.pushSample(s, arrival);
    this.trace.push(s);
    let drop = 0;
    while (drop < this.trace.length && this.trace[drop].tMs < s.tMs - TRACE_MS) drop++;
    if (drop) this.trace.splice(0, drop);
  }

  step(now: number): RunnerFrame {
    const v = this.flow.view(now);
    const f = this.engine.step(now);
    if (v.phase === 'calibrating' && this.calStartT === null) this.calStartT = this.engine.lastSampleTMs;
    if (!this.calibrated && (v.phase === 'countdown' || v.phase === 'performing' || v.phase === 'done')) {
      this.calibrated = true;
      const cal = this.calStartT === null ? this.engine.calibration : calibrate(this.engine.slopesSince(this.calStartT), this.calStartT);
      this.engine.setCalibration(cal);
      this.take.calibration = cal;
    }
    if (v.phase === 'performing' && v.sceneS !== null) this.recorder.write(v.sceneS, f.wind, reasonOf(f.gate), f.gate.validation);
    if (v.phase === 'done' && !this.finished) {
      this.recorder.finish();
      this.finished = true;
    }
    const live = v.phase === 'countdown' || v.phase === 'performing';
    return { ...v, wind: live ? f.wind : 0, gate: f.gate };
  }
}
