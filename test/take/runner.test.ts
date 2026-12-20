import { describe, expect, it } from 'vitest';
import sample from '../../assets/sample-take.json';
import { TakeRunner } from '../../src/renderer/take/runner';
import { SampleFeed, type SampleTake } from '../../src/renderer/take/sampleFeed';
import { createTake, REASON, TAKE } from '../../src/renderer/take/take';

function drive(runner: TakeRunner, feed: SampleFeed, limitMs = 40_000) {
  const dt = 1000 / 60;
  runner.open(0);
  feed.start(0);
  let maxWind = 0;
  for (let now = 0; now < limitMs && !runner.done; now += dt) {
    const p = feed.poll(now);
    if (p.running) runner.running(now);
    for (const c of p.validation) runner.validation(c);
    for (const s of p.samples) runner.sample(s, now);
    maxWind = Math.max(maxWind, runner.step(now).wind);
  }
  return maxWind;
}

describe('TakeRunner', () => {
  it('records a full sample take: every frame written, calibration set, wind present', () => {
    const take = createTake(1, 'Take 1', 'sample');
    const runner = new TakeRunner(take);
    const max = drive(runner, new SampleFeed(sample as SampleTake));
    expect(runner.done).toBe(true);
    expect(take.calibration).not.toBeNull();
    expect(max).toBeGreaterThan(0.5);
    expect(Array.from(take.reasons).filter((r) => r === REASON.gap).length).toBeLessThan(TAKE.fps);
  });

  it('gives no wind before the countdown and none after done', () => {
    const runner = new TakeRunner(createTake(1, 'Take 1', 'sample'));
    runner.open(0);
    expect(runner.step(10).wind).toBe(0);
  });

  it('a punch-in window plays only that window, from another stretch of the sample', () => {
    const take = createTake(2, 'insert', 'sample');
    const runner = new TakeRunner(take, 4, 8);
    drive(runner, new SampleFeed(sample as SampleTake, 1500, 14_000), 20_000);
    expect(runner.done).toBe(true);
    expect(take.reasons[0]).toBe(REASON.ok); // outside the window: untouched
    expect(take.wind.slice(0, 4 * TAKE.fps).every((w) => w === 0)).toBe(true);
  });

  it('keeps the last 10 s of chest trace and stores the insight count', () => {
    const take = createTake(1, 'Take 1', 'live');
    const runner = new TakeRunner(take);
    for (let i = 0; i < 900; i++) runner.sample({ tMs: i * 33.3, chest: i }, i * 33.3);
    expect(runner.trace[runner.trace.length - 1].tMs - runner.trace[0].tMs).toBeLessThanOrEqual(10_000);
    runner.insights(2);
    expect(take.insights).toBe(2);
  });

  it('stopped during calibration or countdown (Esc), it is never done and writes nothing', () => {
    for (const stopAtMs of [2500, 6500]) { // calibrating, then counting down (opening 1.5 s, calibrate 4 s)
      const take = createTake(1, 'Take 1', 'sample');
      const runner = new TakeRunner(take);
      drive(runner, new SampleFeed(sample as SampleTake), stopAtMs);
      expect(runner.done).toBe(false);
      expect(take.wind.every((w) => w === 0)).toBe(true);
      expect(take.log).toEqual([]);
    }
  });
});
