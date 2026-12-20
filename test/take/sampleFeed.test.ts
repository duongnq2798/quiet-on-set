import { describe, expect, it } from 'vitest';
import { SampleFeed } from '../../src/renderer/take/sampleFeed';

const data = {
  samples: [{ tMs: 0, chest: 1 }, { tMs: 33, chest: 2 }, { tMs: 66, chest: 3 }],
  validation: [{ tMs: 0, code: 0 }, { tMs: 40, code: 12 }],
};

describe('SampleFeed', () => {
  it('opens, then releases samples and validation codes on time, then ends', () => {
    const f = new SampleFeed(data, 1000);
    f.start(500);
    expect(f.poll(1400)).toEqual({ running: false, samples: [], validation: [], ended: false });
    const a = f.poll(1500);
    expect(a.running).toBe(true);
    expect(a.samples.map((s) => s.chest)).toEqual([1]);
    expect(a.validation).toEqual([0]);
    const b = f.poll(1540);
    expect(b.samples.map((s) => s.chest)).toEqual([2]);
    expect(b.validation).toEqual([12]);
    expect(f.poll(1566).samples.map((s) => s.chest)).toEqual([3]);
    expect(f.poll(1600).ended).toBe(true);
  });
  it('re-times samples onto the feed clock so tMs keeps increasing across runs', () => {
    const f = new SampleFeed(data, 0);
    f.start(10_000);
    expect(f.poll(10_000).samples[0].tMs).toBe(10_000);
    const g = new SampleFeed(data, 0);
    g.start(20_000);
    expect(g.poll(20_033).samples.map((s) => s.tMs)).toEqual([20_000, 20_033]);
  });

  it('starts later in the recording with an offset, re-based to zero', () => {
    const data = { samples: [{ tMs: 0, chest: 1 }, { tMs: 5000, chest: 2 }, { tMs: 6000, chest: 3 }], validation: [] };
    const f = new SampleFeed(data, 0, 5000);
    f.start(0);
    expect(f.poll(1).samples).toEqual([{ tMs: 0, chest: 2 }]);
    expect(f.poll(1001).samples).toEqual([{ tMs: 1000, chest: 3 }]);
  });
});
