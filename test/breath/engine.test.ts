import { describe, expect, it } from 'vitest';
import { BreathEngine } from '../../src/renderer/breath/engine';

describe('BreathEngine', () => {
  it('turns a steady exhale into wind and keeps slopes for calibration', () => {
    const e = new BreathEngine();
    let wind = 0;
    for (let i = 0; i < 60; i++) {
      const t = i * 33;
      e.pushSample({ tMs: t, chest: 10 - i * 0.08 }, t);
      wind = e.step(t).wind;
    }
    expect(wind).toBeGreaterThan(0.3);
    expect(e.lastSampleTMs).toBe(59 * 33);
    expect(e.slopesSince(1000).length).toBeGreaterThan(20);
  });

  it('closes the gate and drops the wind on a validation code', () => {
    const e = new BreathEngine();
    for (let i = 0; i < 60; i++) {
      e.pushSample({ tMs: i * 33, chest: 10 - i * 0.08 }, i * 33);
      e.step(i * 33);
    }
    e.pushValidation(12);
    let f = e.step(60 * 33);
    for (let t = 61 * 33; t < 61 * 33 + 1500; t += 33) {
      e.pushSample({ tMs: t, chest: 5 }, t);
      f = e.step(t);
    }
    expect(f.gate).toMatchObject({ state: 'hold', reason: 'validation', validation: 12 });
    expect(f.wind).toBeLessThan(0.01);
  });

  it('keeps only the last 10 s of slopes', () => {
    const e = new BreathEngine();
    for (let i = 0; i < 400; i++) e.pushSample({ tMs: i * 33, chest: Math.sin(i / 10) }, i * 33);
    expect(e.slopesSince(0)[0].tMs).toBeGreaterThanOrEqual(399 * 33 - 10_000);
  });
});
