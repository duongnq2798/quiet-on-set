import { describe, expect, it } from 'vitest';
import { lightShare, stretches, takeNotes } from '../../src/renderer/take/notes';
import { createTake, REASON } from '../../src/renderer/take/take';

const take = () => createTake(1, 'Take 1', 'live');

describe('take notes', () => {
  it('says where the most wind was and where the light was on', () => {
    const t = take();
    t.wind[309] = 1.1;
    t.reasons.fill(REASON.still, 231, 279);
    t.reasons.fill(REASON.gap, 570, 600);
    t.calibration = { polarity: 1, scale: 2.5, confident: false };
    expect(takeNotes(t)).toEqual([
      'Most wind at 10.3 s.',
      'Light on 7.7–9.3 s: movement or talking.',
      'No signal 19.0–20.0 s.',
      'Default calibration: the calibration breath was too even to read.',
    ]);
  });

  it('says so when there was no wind', () => {
    expect(takeNotes(take())[0]).toBe('No wind in this take.');
  });

  it('skips stretches shorter than 0.3 s and counts the overflow', () => {
    const t = take();
    t.reasons.fill(REASON.still, 10, 14); // 0.13 s: skipped
    for (const a of [60, 120, 180, 240, 300]) t.reasons.fill(REASON.validation, a, a + 15);
    const notes = takeNotes(t);
    expect(notes.filter((n) => n.startsWith('Light on'))).toHaveLength(3);
    expect(notes).toContain('2 more stretches.');
    expect(notes).toContain('Light on 2.0–2.5 s: framing.');
  });

  it('splits stretches by reason and measures the light share without gaps', () => {
    const t = take();
    t.reasons.fill(REASON.still, 0, 30);
    t.reasons.fill(REASON.noSignal, 30, 60);
    t.reasons.fill(REASON.gap, 60, 90);
    expect(stretches(t).map((s) => s.reason)).toEqual([1, 3, 4]);
    expect(lightShare(t)).toBeCloseTo(60 / 600, 6);
  });

  it('names a punch-in and a confident calibration', () => {
    const t = take();
    t.calibration = { polarity: -1, scale: 3, confident: true };
    t.derivedFrom = 'Take 1 with 4.0–8.0 s re-recorded';
    expect(takeNotes(t).slice(-2)).toEqual(['Calibrated from your breath.', 'Take 1 with 4.0–8.0 s re-recorded.']);
  });
});
