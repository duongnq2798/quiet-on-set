import { describe, expect, it } from 'vitest';
import { calibrate, DEFAULT_CALIBRATION, type SlopePoint } from '../../src/renderer/breath/calibrator';

const series = (start: number, first: number, second: number): SlopePoint[] => {
  const pts: SlopePoint[] = [];
  for (let t = 0; t < 4000; t += 33) pts.push({ tMs: start + t, slope: t < 2000 ? first : second });
  return pts;
};

describe('calibrate', () => {
  it('inhale up then exhale down → polarity 1, scale from the exhale slope', () => {
    expect(calibrate(series(1000, 3, -3), 1000)).toEqual({ polarity: 1, scale: 3, confident: true });
  });
  it('an inverted trace → polarity -1', () => {
    expect(calibrate(series(0, -2, 2), 0)).toEqual({ polarity: -1, scale: 2, confident: true });
  });
  it('clamps the scale to [1, 6]', () => {
    expect(calibrate(series(0, 20, -20), 0).scale).toBe(6);
    expect(calibrate(series(0, 0.5, -0.5), 0).scale).toBe(1);
  });
  it('no clear breath → defaults, not confident', () => {
    const pts: SlopePoint[] = [];
    for (let t = 0; t < 4000; t += 33) pts.push({ tMs: t, slope: (t / 33) % 2 ? 1 : -1 });
    expect(calibrate(pts, 0)).toEqual(DEFAULT_CALIBRATION);
    expect(calibrate([], 0)).toEqual(DEFAULT_CALIBRATION);
  });
  it('ignores points outside the 4 s window', () => {
    const pts = [...series(5000, 3, -3), { tMs: 0, slope: -500 }, { tMs: 9500, slope: 500 }];
    expect(calibrate(pts, 5000)).toEqual({ polarity: 1, scale: 3, confident: true });
  });
});
