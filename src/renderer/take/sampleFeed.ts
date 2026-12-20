// Stands in for the main process in sample mode: the bundled recording, released in real time.
import type { ChestSample } from '../../shared/ipc';

export interface SampleTake {
  samples: ChestSample[];
  validation: { tMs: number; code: number }[];
}

export interface FeedPoll {
  running: boolean;
  samples: ChestSample[];
  validation: number[];
  ended: boolean;
}

export class SampleFeed {
  private startAt: number | null = null;
  private si = 0;
  private vi = 0;

  /** offsetMs starts the playback later in the recording (a punch-in uses another stretch), re-based to zero. */
  constructor(private readonly data: SampleTake, private readonly openingMs = 1500, private readonly offsetMs = 0) {}

  start(nowMs: number): void {
    this.startAt = nowMs;
    this.si = this.data.samples.findIndex((s) => s.tMs >= this.offsetMs);
    if (this.si < 0) this.si = this.data.samples.length;
    this.vi = this.data.validation.findIndex((v) => v.tMs >= this.offsetMs);
    if (this.vi < 0) this.vi = this.data.validation.length;
  }

  poll(nowMs: number): FeedPoll {
    if (this.startAt === null) return { running: false, samples: [], validation: [], ended: false };
    const zero = this.startAt + this.openingMs;
    if (nowMs < zero) return { running: false, samples: [], validation: [], ended: false };
    const t = nowMs - zero;
    const samples: ChestSample[] = [];
    while (this.si < this.data.samples.length && this.data.samples[this.si].tMs - this.offsetMs <= t) {
      const s = this.data.samples[this.si++];
      samples.push({ tMs: zero + s.tMs - this.offsetMs, chest: s.chest });
    }
    const validation: number[] = [];
    while (this.vi < this.data.validation.length && this.data.validation[this.vi].tMs - this.offsetMs <= t) validation.push(this.data.validation[this.vi++].code);
    return { running: true, samples, validation, ended: this.si >= this.data.samples.length };
  }
}
