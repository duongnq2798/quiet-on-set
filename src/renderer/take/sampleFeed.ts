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

  constructor(private readonly data: SampleTake, private readonly openingMs = 1500) {}

  start(nowMs: number): void {
    this.startAt = nowMs;
    this.si = 0;
    this.vi = 0;
  }

  poll(nowMs: number): FeedPoll {
    if (this.startAt === null) return { running: false, samples: [], validation: [], ended: false };
    const zero = this.startAt + this.openingMs;
    if (nowMs < zero) return { running: false, samples: [], validation: [], ended: false };
    const t = nowMs - zero;
    const samples: ChestSample[] = [];
    while (this.si < this.data.samples.length && this.data.samples[this.si].tMs <= t) {
      const s = this.data.samples[this.si++];
      samples.push({ tMs: zero + s.tMs, chest: s.chest });
    }
    const validation: number[] = [];
    while (this.vi < this.data.validation.length && this.data.validation[this.vi].tMs <= t) validation.push(this.data.validation[this.vi++].code);
    return { running: true, samples, validation, ended: this.si >= this.data.samples.length };
  }
}
