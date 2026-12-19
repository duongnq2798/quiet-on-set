import { describe, expect, it } from 'vitest';
import { pinkNoise, WIND_AUDIO, windCutoff, windGain } from '../../src/renderer/audio/wind';

describe('wind audio mapping', () => {
  it('gain is 0 at rest, max at full wind, monotonic and clamped', () => {
    expect(windGain(0)).toBe(0);
    expect(windGain(1.2)).toBeCloseTo(WIND_AUDIO.gainMax);
    expect(windGain(5)).toBeCloseTo(WIND_AUDIO.gainMax);
    expect(windGain(-1)).toBe(0);
    expect(windGain(0.6)).toBeLessThan(windGain(0.9));
  });
  it('cutoff spans 400 → 2400 Hz exponentially', () => {
    expect(windCutoff(0)).toBeCloseTo(400);
    expect(windCutoff(1.2)).toBeCloseTo(2400);
    expect(windCutoff(0.6)).toBeCloseTo(Math.sqrt(400 * 2400));
  });
  it('pink noise is deterministic, bounded and not silent', () => {
    const a = pinkNoise(48000, 7);
    expect(Array.from(a.slice(0, 5))).toEqual(Array.from(pinkNoise(48000, 7).slice(0, 5)));
    expect(a.reduce((m, x) => Math.max(m, Math.abs(x)), 0)).toBeLessThanOrEqual(1);
    const rms = Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);
    expect(rms).toBeGreaterThan(0.05);
  });
});
