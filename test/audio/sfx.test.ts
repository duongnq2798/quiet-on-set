import { describe, expect, it } from 'vitest';
import { bellDue, SFX, waterGain } from '../../src/renderer/audio/sfx';

describe('sfx schedule', () => {
  it('rings the bell once, when the clock crosses 12.0 s going forward', () => {
    expect(bellDue(11.98, 12.01)).toBe(true);
    expect(bellDue(12.01, 12.04)).toBe(false);
    expect(bellDue(null, 12.01)).toBe(false);
    expect(bellDue(4, 13)).toBe(false); // a seek is not a crossing
  });
  it('raises the water from 17 s to 20 s', () => {
    expect(waterGain(10)).toBe(SFX.waterBase);
    expect(waterGain(20)).toBeCloseTo(SFX.waterMax, 6);
    expect(waterGain(18.5)).toBeGreaterThan(SFX.waterBase);
  });
});
