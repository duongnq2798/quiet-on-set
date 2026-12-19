import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadFixture } from './helpers/fixtures';

describe('fixtures', () => {
  it('run2 has every guided phase and strictly increasing samples', () => {
    const fx = loadFixture('run2');
    expect(fx.phases.map((p) => p.name)).toEqual(['framing', 'warmup', 'breath', 'shoulder', 'talk', 'cover']);
    expect(fx.samples.length).toBeGreaterThan(6000);
    expect(fx.samples[0].tMs).toBe(0);
    for (let i = 1; i < fx.samples.length; i++) expect(fx.samples[i].tMs).toBeGreaterThan(fx.samples[i - 1].tMs);
    expect(fx.keys.filter((k) => k.key === 'C' && !k.down)).toHaveLength(3);
    expect(fx.keys.filter((k) => k.key === 'Space' && k.down).length).toBeGreaterThanOrEqual(18);
  });
  it('shorts has the three short sessions', () => {
    expect(loadFixture('shorts').phases.map((p) => p.name)).toEqual(['short1', 'short2', 'short3']);
  });
  it('sample take is 27 s of samples starting at 0 with a validation code at 0', () => {
    const s = JSON.parse(fs.readFileSync(new URL('../assets/sample-take.json', import.meta.url), 'utf8'));
    expect(s.samples[0].tMs).toBeGreaterThanOrEqual(0);
    expect(s.samples.at(-1).tMs).toBeGreaterThan(26000);
    expect(s.validation[0].tMs).toBe(0);
  });
});
