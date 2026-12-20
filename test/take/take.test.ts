import { describe, expect, it } from 'vitest';
import { createTake, frameIndex, gatedAt, TAKE, windAt } from '../../src/renderer/take/take';
import { TakeRecorder } from '../../src/renderer/take/recorder';
import { applyPunch, punchWindow } from '../../src/renderer/take/punchIn';
import { REASON, reasonOf } from '../../src/renderer/take/take';

describe('take', () => {
  it('has 600 frames at 30 fps, clamps indices and interpolates', () => {
    const t = createTake(1, 'Take 1', 'live');
    expect(t.wind.length).toBe(TAKE.frames);
    expect(frameIndex(-1)).toBe(0);
    expect(frameIndex(25)).toBe(599);
    t.wind[30] = 1;
    expect(windAt(t, 1)).toBeCloseTo(1);
    expect(windAt(t, 1 - 1 / 60)).toBeCloseTo(0.5);
  });
});

describe('TakeRecorder', () => {
  it('fills frames skipped by a short renderer hiccup with the next value', () => {
    const t = createTake(1, 'Take 1', 'live');
    const r = new TakeRecorder(t);
    r.write(0, 0.2, REASON.ok);
    r.write(0.2, 0.8, REASON.ok); // 200 ms between frames
    for (let i = 1; i <= 6; i++) expect(t.wind[i]).toBeCloseTo(0.8);
    expect(gatedAt(t, 0.1)).toBe(false);
    expect(t.wind[0]).toBeCloseTo(0.2);
  });
  it('marks a long stall as gated silence instead of inventing wind', () => {
    const t = createTake(1, 'Take 1', 'live');
    const r = new TakeRecorder(t);
    r.write(0, 0.2, REASON.ok);
    r.write(1, 0.8, REASON.ok); // renderer stalled for a second
    for (let i = 1; i < 30; i++) {
      expect(t.wind[i]).toBe(0);
      expect(t.gated[i]).toBe(1);
    }
    expect(t.wind[30]).toBeCloseTo(0.8);
    expect(t.gated[30]).toBe(0);
  });
  it('finish() marks frames never written up to the end of its window as gated', () => {
    const t = createTake(1, 'Take 1', 'live');
    const r = new TakeRecorder(t);
    r.write(10, 0.5, REASON.ok);
    r.finish();
    expect(t.wind[300]).toBeCloseTo(0.5);
    expect(t.gated[301]).toBe(1);
    expect(t.gated[599]).toBe(1);
    expect(t.wind[599]).toBe(0);
    const p = createTake(2, 'Punch', 'live');
    const q = new TakeRecorder(p, 4, 8);
    q.write(4, 1, REASON.ok);
    q.finish();
    expect(p.gated[239]).toBe(1);
    expect(p.gated[240]).toBe(0);
  });
  it('ignores writes outside its window', () => {
    const t = createTake(1, 'Punch', 'live');
    const r = new TakeRecorder(t, 4, 8);
    r.write(3.9, 1, REASON.ok);
    r.write(8, 1, REASON.ok);
    expect(Math.max(...t.wind)).toBe(0);
    r.write(4, 1, REASON.ok);
    expect(t.wind[120]).toBe(1);
  });
});

describe('punch-in', () => {
  it('window is 2 s either side of the cue, clamped to the scene', () => {
    expect(punchWindow(6)).toEqual({ fromS: 4, toS: 8 });
    expect(punchWindow(1)).toEqual({ fromS: 0, toS: 3 });
    expect(punchWindow(19)).toEqual({ fromS: 17, toS: 20 });
  });
  it('replaces the window with a short crossfade and leaves the rest alone', () => {
    const base = createTake(1, 'Take 1', 'live');
    base.wind.fill(0.2);
    const insert = createTake(9, 'insert', 'live');
    insert.wind.fill(1);
    insert.gated.fill(1);
    const out = applyPunch(base, insert, 4, 8, 3, 'Take 1 + punch');
    expect(out.id).toBe(3);
    expect(base.wind[150]).toBeCloseTo(0.2);
    expect(out.wind[100]).toBeCloseTo(0.2);
    expect(out.wind[180]).toBeCloseTo(1);
    expect(out.gated[180]).toBe(1);
    expect(out.wind[121]).toBeGreaterThan(0.2);
    expect(out.wind[121]).toBeLessThan(1);
    expect(out.wind[240]).toBeCloseTo(0.2);
  });
});

describe('reasons and log', () => {
  it('maps gate readings to reasons', () => {
    const g = (reason: 'ok' | 'still' | 'validation' | 'no-signal') => ({ state: reason === 'ok' ? 'ok' : 'hold', reason, validation: 0, reopened: false }) as const;
    expect([g('ok'), g('still'), g('validation'), g('no-signal')].map(reasonOf)).toEqual([0, 1, 2, 3]);
  });

  it('stores the reason per frame and logs light changes once', () => {
    const t = createTake(1, 'Take 1', 'live');
    const r = new TakeRecorder(t);
    r.write(1.0, 0.5, REASON.ok);
    r.write(1.0 + 1 / 30, 0, REASON.still, 0);
    r.write(1.0 + 2 / 30, 0, REASON.still, 0);
    r.write(1.0 + 3 / 30, 0.2, REASON.ok);
    expect(t.reasons[frameIndex(1.0 + 1 / 30)]).toBe(REASON.still);
    expect(t.gated[frameIndex(1.0 + 1 / 30)]).toBe(1);
    expect(t.log.map((e) => e.light)).toEqual(['on', 'off']);
    expect(t.log[0].tS).toBeCloseTo(1.0 + 1 / 30, 3);
  });

  it('marks a stall and an early finish as gap, not light', () => {
    const t = createTake(1, 'Take 1', 'live');
    const r = new TakeRecorder(t);
    r.write(0, 0.2, REASON.ok);
    r.write(1, 0.8, REASON.ok);
    r.finish();
    expect(t.reasons[frameIndex(0.5)]).toBe(REASON.gap);
    expect(t.reasons[frameIndex(19.9)]).toBe(REASON.gap);
    expect(t.log).toEqual([]);
  });

  it('punch-in carries reasons and merges the log by window', () => {
    const base = createTake(1, 'Take 1', 'live');
    const ins = createTake(9, 'insert', 'live');
    base.reasons.fill(REASON.still, 0, 30);
    base.log.push({ tS: 0, light: 'on', reason: REASON.still, validation: 0 }, { tS: 5, light: 'off', reason: REASON.ok, validation: 0 });
    ins.reasons.fill(REASON.validation, 120, 240);
    ins.log.push({ tS: 4.5, light: 'on', reason: REASON.validation, validation: 7 });
    const out = applyPunch(base, ins, 4, 8, 2, 'Take 2');
    expect(out.reasons[frameIndex(6)]).toBe(REASON.validation);
    expect(out.reasons[frameIndex(0.5)]).toBe(REASON.still);
    expect(out.log.map((e) => e.tS)).toEqual([0, 4.5]);
    expect(out.derivedFrom).toBe('Take 1 with 4.0–8.0 s re-recorded');
  });
});
