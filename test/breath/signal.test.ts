import { describe, expect, it } from 'vitest';
import { ChestSignal } from '../../src/renderer/breath/signal';

const feed = (sig: ChestSignal, f: (tS: number) => number, fromS: number, toS: number) => {
  const out: { tS: number; slope: number | null }[] = [];
  for (let tS = fromS; tS < toS; tS += 1 / 30) out.push({ tS, slope: sig.push(tS * 1000, f(tS)) });
  return out;
};

describe('ChestSignal', () => {
  it('returns null for the first sample, a number after', () => {
    const s = new ChestSignal();
    expect(s.push(0, 1)).toBeNull();
    expect(typeof s.push(33, 1.1)).toBe('number');
  });

  it('slope follows the derivative of a 0.25 Hz breath, lagged by the smoothing', () => {
    const s = new ChestSignal();
    const f = 0.25;
    const out = feed(s, (t) => Math.sin(2 * Math.PI * f * t), 0, 30).filter((o) => o.tS > 10);
    const agree = out.filter((o) => Math.sign(o.slope!) === Math.sign(Math.cos(2 * Math.PI * f * (o.tS - 0.15))));
    expect(agree.length / out.length).toBeGreaterThan(0.9);
  });

  it('ignores non-increasing timestamps and non-finite values without changing state', () => {
    const s = new ChestSignal();
    s.push(0, 0);
    const a = s.push(33, 1);
    expect(s.push(33, 5)).toBeNull();
    expect(s.push(20, 5)).toBeNull();
    expect(s.push(50, Number.NaN)).toBeNull();
    expect(s.lastTMs).toBe(33);
    expect(a).not.toBeNull();
  });

  it('re-seeds after a gap longer than 500 ms', () => {
    const s = new ChestSignal();
    s.push(0, 0);
    s.push(33, 1);
    expect(s.push(600, 50)).toBeNull();
    expect(s.push(633, 50.1)).not.toBeNull();
  });

  it('reset() makes the next sample re-seed', () => {
    const s = new ChestSignal();
    s.push(0, 0);
    s.push(33, 1);
    s.reset();
    expect(s.push(66, 900)).toBeNull();
  });
});
