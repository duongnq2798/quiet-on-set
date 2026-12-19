// Timeline of one take in renderer time. Spec §5: calibrate 4 s, countdown 3 s, perform 20 s (or the punch window).
import { TAKE } from './take';

export const FLOW = { calibrateMs: 4000, countdownMs: 3000 } as const;

export type FlowPhase = 'idle' | 'opening' | 'calibrating' | 'countdown' | 'performing' | 'done';

export interface FlowView {
  phase: FlowPhase;
  phaseElapsedMs: number;
  /** Scene time in seconds while performing, otherwise null. */
  sceneS: number | null;
}

export class TakeFlow {
  private openedAt: number | null = null;
  private runningAt: number | null = null;

  constructor(private readonly from = 0, private readonly to: number = TAKE.durationS) {}

  get fromS(): number {
    return this.from;
  }

  get toS(): number {
    return this.to;
  }

  open(nowMs: number): void {
    this.openedAt = nowMs;
  }

  running(nowMs: number): void {
    if (this.runningAt === null) this.runningAt = nowMs;
  }

  view(nowMs: number): FlowView {
    if (this.openedAt === null) return { phase: 'idle', phaseElapsedMs: 0, sceneS: null };
    if (this.runningAt === null) return { phase: 'opening', phaseElapsedMs: nowMs - this.openedAt, sceneS: null };
    const t = nowMs - this.runningAt;
    if (t < FLOW.calibrateMs) return { phase: 'calibrating', phaseElapsedMs: t, sceneS: null };
    const c = t - FLOW.calibrateMs;
    if (c < FLOW.countdownMs) return { phase: 'countdown', phaseElapsedMs: c, sceneS: null };
    const p = c - FLOW.countdownMs;
    const sceneS = this.from + p / 1000;
    if (sceneS >= this.to) return { phase: 'done', phaseElapsedMs: p - (this.to - this.from) * 1000, sceneS: null };
    return { phase: 'performing', phaseElapsedMs: p, sceneS };
  }
}
