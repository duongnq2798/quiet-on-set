import { frameIndex, REASON, TAKE, type Reason, type Take } from './take';

/** A gap between writes longer than this is a renderer stall, not a hiccup. */
export const RECORDER = { stallS: 0.25 } as const;

/**
 * Writes wind into a take at scene time. Frames skipped by a short hiccup get the next value and
 * reason; frames skipped by a stall, or never reached before finish(), are silence with REASON.gap.
 * Light changes (a reason of 1-3 starting or ending) go to the take log once each; gaps never do.
 */
export class TakeRecorder {
  private lastFrame = -1;
  private lastT = -Infinity;
  private lit = false;

  constructor(private readonly take: Take, private readonly fromS = 0, private readonly toS: number = TAKE.durationS) {}

  write(tS: number, wind: number, reason: Reason, validation = 0): void {
    if (tS < this.fromS || tS >= this.toS) return;
    const f = frameIndex(tS);
    if (this.lastFrame >= 0 && f > this.lastFrame + 1) {
      const stalled = tS - this.lastT > RECORDER.stallS;
      for (let i = this.lastFrame + 1; i < f; i++) this.set(i, stalled ? 0 : wind, stalled ? REASON.gap : reason);
    }
    this.set(f, wind, reason);
    this.log(tS, reason, validation);
    this.lastFrame = Math.max(this.lastFrame, f);
    this.lastT = tS;
  }

  /** Close the window: frames never written up to toS become silence with REASON.gap. */
  finish(): void {
    const end = Math.min(TAKE.frames, Math.ceil(this.toS * TAKE.fps - 1e-9));
    const start = this.lastFrame < 0 ? frameIndex(this.fromS) : this.lastFrame + 1;
    for (let i = start; i < end; i++) this.set(i, 0, REASON.gap);
    this.lastFrame = Math.max(this.lastFrame, end - 1);
  }

  private log(tS: number, reason: Reason, validation: number): void {
    if (reason === REASON.gap) return;
    if (reason !== REASON.ok && !this.lit) {
      this.lit = true;
      this.take.log.push({ tS, light: 'on', reason, validation });
    } else if (reason === REASON.ok && this.lit) {
      this.lit = false;
      this.take.log.push({ tS, light: 'off', reason: REASON.ok, validation });
    }
  }

  private set(i: number, wind: number, reason: Reason): void {
    this.take.wind[i] = wind;
    this.take.gated[i] = reason !== REASON.ok ? 1 : 0;
    this.take.reasons[i] = reason;
  }
}
