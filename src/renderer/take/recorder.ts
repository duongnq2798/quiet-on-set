import { frameIndex, TAKE, type Take } from './take';

/** Writes wind into a take at scene time. Frames skipped by a slow renderer get the next value. */
export class TakeRecorder {
  private lastFrame = -1;

  constructor(private readonly take: Take, private readonly fromS = 0, private readonly toS: number = TAKE.durationS) {}

  write(tS: number, wind: number, gated: boolean): void {
    if (tS < this.fromS || tS >= this.toS) return;
    const f = frameIndex(tS);
    const start = this.lastFrame < 0 || f <= this.lastFrame ? f : this.lastFrame + 1;
    for (let i = start; i <= f; i++) {
      this.take.wind[i] = wind;
      this.take.gated[i] = gated ? 1 : 0;
    }
    this.lastFrame = Math.max(this.lastFrame, f);
  }
}
