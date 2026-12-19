// Decides whether breath may drive the wind right now. Spec §5, Gate table.

export const GATE = { staleMs: 300, slopeMin: 8, slopeScaleMul: 3, consecutive: 2, holdoverMs: 1500 } as const;

export type GateState = 'ok' | 'hold' | 'lost';
export type GateReason = 'ok' | 'no-signal' | 'validation' | 'still';

export interface GateReading {
  state: GateState;
  reason: GateReason;
  /** Last SDK validation code (0 = OK); lets the UI show the SDK's own hint. */
  validation: number;
  /** True exactly once, when the gate opens again after a hold or loss. */
  reopened: boolean;
}

export function slopeLimit(scale: number): number {
  return Math.max(GATE.slopeMin, GATE.slopeScaleMul * scale);
}

const OK: GateReading = Object.freeze({ state: 'ok', reason: 'ok', validation: 0, reopened: false });

export class Gate {
  private validation = 0;
  private overCount = 0;
  private lastSampleAt: number | null = null;
  private held: GateReading | null = null;
  private holdUntil = -Infinity;

  onValidation(code: number): void {
    this.validation = code;
  }

  onSample(arrivalMs: number, slope: number | null, scale: number): void {
    this.lastSampleAt = arrivalMs;
    if (slope === null) return;
    this.overCount = Math.abs(slope) > slopeLimit(scale) ? this.overCount + 1 : 0;
  }

  read(nowMs: number): GateReading {
    const raw = this.rawReading(nowMs);
    if (raw) {
      this.held = raw;
      this.holdUntil = nowMs + GATE.holdoverMs;
      return raw;
    }
    if (this.held) {
      if (nowMs < this.holdUntil) return this.held;
      this.held = null;
      return { ...OK, reopened: true };
    }
    return { ...OK };
  }

  private rawReading(nowMs: number): GateReading | null {
    if (this.lastSampleAt === null || nowMs - this.lastSampleAt > GATE.staleMs) {
      return { state: 'lost', reason: 'no-signal', validation: this.validation, reopened: false };
    }
    if (this.validation !== 0) return { state: 'hold', reason: 'validation', validation: this.validation, reopened: false };
    if (this.overCount >= GATE.consecutive) return { state: 'hold', reason: 'still', validation: 0, reopened: false };
    return null;
  }
}
