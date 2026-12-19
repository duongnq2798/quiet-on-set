import { describe, expect, it } from 'vitest';
import { WIND, WindSmoother, windTarget } from '../../src/renderer/breath/windMapper';

const cal = { polarity: 1 as const, scale: 2.5, confident: true };

describe('windTarget', () => {
  it('maps the exhale slope to wind, scaled by calibration', () => {
    expect(windTarget(-2.5, cal)).toBeCloseTo(1);
    expect(windTarget(-1.25, cal)).toBeCloseTo(0.5);
  });
  it('inhaling, tiny slopes and null give no wind', () => {
    expect(windTarget(3, cal)).toBe(0);
    expect(windTarget(-0.2, cal)).toBe(0);
    expect(windTarget(null, cal)).toBe(0);
  });
  it('caps at 1.2, and an over-limit slope gives no wind at all', () => {
    expect(windTarget(-5, cal)).toBe(WIND.max);
    expect(windTarget(-8.5, cal)).toBe(0);
  });
  it('honours inverted polarity', () => {
    expect(windTarget(2.5, { ...cal, polarity: -1 })).toBeCloseTo(1);
  });
});

describe('WindSmoother', () => {
  it('rises to ~63% in 80 ms', () => {
    const s = new WindSmoother();
    expect(s.step(1, true, 0.08)).toBeCloseTo(1 - Math.exp(-1), 3);
  });
  it('falls more slowly than it rises', () => {
    const s = new WindSmoother();
    s.value = 1;
    expect(s.step(0, true, 0.08)).toBeGreaterThan(0.8);
  });
  it('decays toward 0 with tau 0.3 s when the gate is closed, whatever the target', () => {
    const s = new WindSmoother();
    s.value = 1;
    expect(s.step(1, false, 0.3)).toBeCloseTo(Math.exp(-1), 3);
  });
  it('ignores non-positive dt', () => {
    const s = new WindSmoother();
    s.value = 0.5;
    expect(s.step(1, true, 0)).toBe(0.5);
  });
});
