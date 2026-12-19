// Detrended, smoothed chest trace → slope (trace units per second). Spec §5.

export const SIGNAL = { baselineTauS: 6, smoothTauS: 0.15, gapResetMs: 500 } as const;

export class ChestSignal {
  private base: number | null = null;
  private smooth: number | null = null;
  private last: number | null = null;

  get lastTMs(): number | null {
    return this.last;
  }

  /** Feed one sample (SDK clock, ms). Returns the slope, or null while (re)seeding or when the sample is invalid. */
  push(tMs: number, value: number): number | null {
    if (!Number.isFinite(tMs) || !Number.isFinite(value)) return null;
    if (this.last !== null && tMs <= this.last) return null;
    if (this.last !== null && tMs - this.last > SIGNAL.gapResetMs) {
      this.base = null;
      this.smooth = null;
    }
    const dtS = this.last === null ? 1 / 30 : (tMs - this.last) / 1000;
    this.last = tMs;
    this.base = this.base === null ? value : this.base + (value - this.base) * Math.min(1, dtS / SIGNAL.baselineTauS);
    const dev = value - this.base;
    const prev = this.smooth;
    this.smooth = prev === null ? dev : prev + (dev - prev) * Math.min(1, dtS / SIGNAL.smoothTauS);
    return prev === null ? null : (this.smooth - prev) / dtS;
  }

  /** Forget the baseline; the next sample seeds it again. Keeps the last timestamp so old samples stay rejected. */
  reset(): void {
    this.base = null;
    this.smooth = null;
  }
}
