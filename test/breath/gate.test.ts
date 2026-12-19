import { describe, expect, it } from 'vitest';
import { Gate, GATE, slopeLimit } from '../../src/renderer/breath/gate';

describe('slopeLimit', () => {
  it('is max(8, 3 × scale)', () => {
    expect(slopeLimit(2.5)).toBe(8);
    expect(slopeLimit(4)).toBe(12);
  });
});

describe('Gate', () => {
  it('is lost before any sample', () => {
    expect(new Gate().read(0)).toMatchObject({ state: 'lost', reason: 'no-signal' });
  });

  it('is ok with fresh calm samples', () => {
    const g = new Gate();
    g.onSample(100, 1, 2.5);
    expect(g.read(120)).toEqual({ state: 'ok', reason: 'ok', validation: 0, reopened: false });
  });

  it('goes lost when no sample arrives for more than 300 ms', () => {
    const g = new Gate();
    g.onSample(100, 1, 2.5);
    expect(g.read(400).state).toBe('ok');
    expect(g.read(401)).toMatchObject({ state: 'lost', reason: 'no-signal' });
  });

  it('holds on a non-zero validation code and reports it', () => {
    const g = new Gate();
    g.onSample(100, 1, 2.5);
    g.onValidation(12);
    expect(g.read(110)).toMatchObject({ state: 'hold', reason: 'validation', validation: 12 });
  });

  it('holds only after two consecutive over-limit slopes', () => {
    const g = new Gate();
    g.onSample(100, 9, 2.5);
    expect(g.read(101).state).toBe('ok');
    g.onSample(133, -9, 2.5);
    expect(g.read(134)).toMatchObject({ state: 'hold', reason: 'still' });
  });

  it('keeps the last bad reading for the holdover, then reopens once', () => {
    const g = new Gate();
    g.onSample(0, 9, 2.5);
    g.onSample(33, 9, 2.5);
    expect(g.read(40).reason).toBe('still');
    g.onSample(66, 1, 2.5);
    expect(g.read(70).reason).toBe('still');
    for (let t = 100; t < 40 + GATE.holdoverMs; t += 33) {
      g.onSample(t, 1, 2.5);
      expect(g.read(t + 1).state).toBe('hold');
    }
    g.onSample(40 + GATE.holdoverMs, 1, 2.5);
    expect(g.read(40 + GATE.holdoverMs + 1)).toEqual({ state: 'ok', reason: 'ok', validation: 0, reopened: true });
    g.onSample(40 + GATE.holdoverMs + 30, 1, 2.5);
    expect(g.read(40 + GATE.holdoverMs + 31).reopened).toBe(false);
  });

  it('a null slope (re-seeding) does not reset the over-limit count', () => {
    const g = new Gate();
    g.onSample(0, 9, 2.5);
    g.onSample(10, null, 2.5);
    g.onSample(20, 9, 2.5);
    expect(g.read(21).reason).toBe('still');
  });
});
