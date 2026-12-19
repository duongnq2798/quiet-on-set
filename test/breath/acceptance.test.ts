// Spec §5 acceptance on the spike recordings (one person, one laptop). Numbers in comments
// are what the 19/12 prototype measured with the same constants.
import { describe, expect, it } from 'vitest';
import { loadFixture, type Fixture } from '../helpers/fixtures';
import { replay, type ReplayFrame } from '../helpers/replay';

const run2 = loadFixture('run2');
const shorts = loadFixture('shorts');
const frames2 = replay(run2);
const framesS = replay(shorts);

/** Frames of a phase, from 2 s after its first chest sample to its last sample. */
function phaseFrames(fx: Fixture, frames: ReplayFrame[], name: string): ReplayFrame[] {
  const p = fx.phases.find((x) => x.name === name)!;
  const inPhase = fx.samples.filter((s) => s.tMs >= p.startMs && s.tMs < p.endMs);
  const a = inPhase[0].tMs + 2000;
  const b = inPhase[inPhase.length - 1].tMs;
  return frames.filter((f) => f.tMs >= a && f.tMs < b);
}
const closedShare = (fs: ReplayFrame[]) => fs.filter((f) => f.state !== 'ok').length / fs.length;
const meanWind = (fs: ReplayFrame[]) => fs.reduce((a, f) => a + f.wind, 0) / Math.max(1, fs.length);
const between = (fs: ReplayFrame[], a: number, b: number) => fs.filter((f) => f.tMs >= a && f.tMs < b);

describe('acceptance on recorded data', () => {
  it('quiet breathing closes the gate less than 5% of the time (prototype: 3.5%)', () => {
    const quiet = [
      ...phaseFrames(run2, frames2, 'warmup'),
      ...phaseFrames(run2, frames2, 'breath'),
      ...['short1', 'short2', 'short3'].flatMap((n) => phaseFrames(shorts, framesS, n)),
    ];
    expect(closedShare(quiet)).toBeLessThan(0.05);
  });

  it('reading aloud closes the gate at least 65% of the time (prototype: 73%)', () => {
    expect(closedShare(phaseFrames(run2, frames2, 'talk'))).toBeGreaterThanOrEqual(0.65);
  });

  it('exhales make wind, and clearly more than inhales (prototype: 15/18, ratio 2.0)', () => {
    const LAG_MS = 400; // the chest leads the key press
    const space = run2.keys.filter((k) => k.key === 'Space');
    const spans: [number, number][] = [];
    for (let i = 0; i + 1 < space.length; i++) {
      if (space[i].down && !space[i + 1].down) spans.push([space[i].tMs - LAG_MS, space[i + 1].tMs - LAG_MS]);
    }
    const rows = spans.slice(0, -1).map(([a, b], i) => ({
      inhale: meanWind(between(frames2, a, b)),
      exhale: meanWind(between(frames2, b, spans[i + 1][0])),
    }));
    const windy = rows.filter((r) => r.exhale > 0.2).length / rows.length;
    const ratio = rows.reduce((s, r) => s + r.exhale, 0) / rows.reduce((s, r) => s + r.inhale, 0);
    expect(windy).toBeGreaterThanOrEqual(0.75);
    expect(ratio).toBeGreaterThanOrEqual(1.8);
  });

  it('no wind in the 1.5 s after uncovering the camera', () => {
    const uncovers = run2.keys.filter((k) => k.key === 'C' && !k.down);
    expect(uncovers).toHaveLength(3);
    for (const u of uncovers) {
      const xs = between(frames2, u.tMs, u.tMs + 1500);
      expect(Math.max(...xs.map((f) => f.wind))).toBeLessThan(0.01);
    }
  });

  it('records how many shoulder rolls the gate catches (known limitation, no pass mark)', () => {
    const rolls = run2.keys.filter((k) => k.key === 'R' && k.down);
    const caught = rolls.filter((r) => between(frames2, r.tMs, r.tMs + 2000).some((f) => f.state !== 'ok')).length;
    console.info(`shoulder rolls caught by the gate: ${caught}/${rolls.length}`);
    expect(rolls.length).toBe(5);
  });
});
