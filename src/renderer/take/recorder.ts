import { frameIndex, TAKE, type Take } from './take';

/** A gap between writes longer than this is a renderer stall, not a hiccup. */
export const RECORDER = { stallS: 0.25 } as const;

/**
 * Writes wind into a take at scene time. Frames skipped by a short hiccup get the next value;
 * frames skipped by a stall, or never reached before finish(), are recorded as gated silence.
 */
export class TakeRecorder {
  private lastFrame = -1;
  private lastT = -Infinity;

  constructor(private readonly take: Take, private readonly fromS = 0, private readonly toS: number = TAKE.durationS) {}

  write(tS: number, wind: number, gated: boolean): void {
    if (tS < this.fromS || tS >= this.toS) return;
    const f = frameIndex(tS);
    if (this.lastFrame >= 0 && f > this.lastFrame + 1) {
      const stalled = tS - this.lastT > RECORDER.stallS;
      for (let i = this.lastFrame + 1; i < f; i++) this.set(i, stalled ? 0 : wind, stalled || gated);
    }
    this.set(f, wind, gated);
    this.lastFrame = Math.max(this.lastFrame, f);
    this.lastT = tS;
  }

  /** Close the window: frames never written up to toS become gated silence. */
  finish(): void {
    const end = Math.min(TAKE.frames, Math.ceil(this.toS * TAKE.fps - 1e-9));
    const start = this.lastFrame < 0 ? frameIndex(this.fromS) : this.lastFrame + 1;
    for (let i = start; i < end; i++) this.set(i, 0, true);
    this.lastFrame = Math.max(this.lastFrame, end - 1);
  }

  private set(i: number, wind: number, gated: boolean): void {
    this.take.wind[i] = wind;
    this.take.gated[i] = gated ? 1 : 0;
  }
}
