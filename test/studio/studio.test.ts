import { describe, expect, it } from 'vitest';
import { canPunch, canRecord, canSample, deleteAllStep, initialStudio, onAirId, reduce, STUDIO, type StudioState } from '../../src/renderer/studio/studio';
import { createTake } from '../../src/renderer/take/take';

const t = (id: number, source: 'live' | 'sample' = 'live') => createTake(id, `Take ${id}`, source);
const run = (s: StudioState, ...acts: Parameters<typeof reduce>[1][]) => acts.reduce(reduce, s);
const env = { hasKey: true, busy: false };

describe('studio', () => {
  it('consent: allow opens the studio, decline keeps the sample only', () => {
    expect(run(initialStudio(), { type: 'allow' })).toMatchObject({ consent: 'allowed', screen: 'studio' });
    const d = run(initialStudio(), { type: 'decline' });
    expect(canRecord(d, env)).toEqual({ ok: false, why: 'Camera not allowed. Open the consent card (i) to change that.' });
    expect(run(d, { type: 'reopen-consent' }).screen).toBe('consent');
    expect(run(initialStudio(), { type: 'close-consent' }).screen).toBe('consent');
  });

  it('a new take goes on B and on air; the previous on-air take moves to A', () => {
    const s = run(initialStudio(), { type: 'allow' }, { type: 'add', take: t(1) }, { type: 'add', take: t(2) });
    expect([s.a, s.b, s.onAir]).toEqual([1, 2, 'b']);
    expect(run(s, { type: 'slot', slot: 'a' }).onAir).toBe('a');
  });

  it('selecting a lane outside the slots replaces the slot that is not on air', () => {
    let s = run(initialStudio(), { type: 'allow' }, { type: 'add', take: t(1) }, { type: 'add', take: t(2) }, { type: 'add', take: t(3) });
    expect([s.a, s.b]).toEqual([2, 3]);
    s = reduce(s, { type: 'select', id: 1 });
    expect([s.a, s.b, s.onAir, onAirId(s)]).toEqual([1, 3, 'a', 1]);
    expect(reduce(s, { type: 'select', id: 3 }).onAir).toBe('b');
  });

  it('deleting the take on air repairs the slots, and undo restores it in place', () => {
    let s = run(initialStudio(), { type: 'allow' }, { type: 'add', take: t(1) }, { type: 'add', take: t(2) });
    s = reduce(s, { type: 'delete', id: 2, now: 1000 });
    expect(s.takes.map((x) => x.id)).toEqual([1]);
    expect(onAirId(s)).toBe(1);
    s = reduce(s, { type: 'undo' });
    expect(s.takes.map((x) => x.id)).toEqual([1, 2]);
    expect(s.undo).toBeNull();
  });

  it('undo expires after 5 s', () => {
    let s = run(initialStudio(), { type: 'allow' }, { type: 'add', take: t(1) }, { type: 'delete', id: 1, now: 0 });
    expect(reduce(s, { type: 'tick', now: STUDIO.undoMs - 1 }).undo).not.toBeNull();
    s = reduce(s, { type: 'tick', now: STUDIO.undoMs });
    expect(s.undo).toBeNull();
    expect(onAirId(s)).toBeNull();
  });

  it('keep goes to the final cut with that take on air; deleting the kept take clears it', () => {
    let s = run(initialStudio(), { type: 'allow' }, { type: 'add', take: t(1) }, { type: 'add', take: t(2) }, { type: 'keep', id: 1 });
    expect([s.screen, s.kept, onAirId(s)]).toEqual(['final', 1, 1]);
    s = run(s, { type: 'leave-final' }, { type: 'delete', id: 1, now: 0 });
    expect(s.kept).toBeNull();
  });

  it('stops at four takes and says why', () => {
    const s = run(initialStudio(), { type: 'allow' }, ...[1, 2, 3, 4].map((i) => ({ type: 'add' as const, take: t(i) })));
    expect(canRecord(s, env)).toEqual({ ok: false, why: 'Four takes is the limit. Delete one to record another.' });
    expect(reduce(s, { type: 'add', take: t(5) }).takes).toHaveLength(4);
  });

  it('record needs consent, a key and no take running', () => {
    const s = reduce(initialStudio(), { type: 'allow' });
    expect(canRecord(s, env)).toEqual({ ok: true });
    expect(canRecord(s, { hasKey: false, busy: false })).toEqual({ ok: false, why: 'No API key. Add PRESAGE_API_KEY to .env, or play the sample.' });
    expect(canRecord(s, { hasKey: true, busy: true })).toEqual({ ok: false, why: 'A take is running.' });
  });

  it('punch-in needs a take on air and a cue; a sample take needs no camera', () => {
    let s = run(initialStudio(), { type: 'decline' }, { type: 'add', take: t(1, 'sample') });
    expect(canPunch(s, env)).toEqual({ ok: false, why: 'Pick a cue to punch in on.' });
    s = reduce(s, { type: 'cue', cue: 'sail' });
    expect(canPunch(s, env)).toEqual({ ok: true });
    s = run(initialStudio(), { type: 'decline' }, { type: 'add', take: t(1, 'live') }, { type: 'cue', cue: 'sail' });
    expect(canPunch(s, env).ok).toBe(false);
  });

  it('delete all empties everything', () => {
    const s = run(initialStudio(), { type: 'allow' }, { type: 'add', take: t(1) }, { type: 'delete-all' });
    expect([s.takes.length, s.a, s.b, s.kept, s.undo]).toEqual([0, null, null, null, null]);
  });

  it('starting a run clears a pending undo, so a later Undo cannot push out the new take', () => {
    const four = run(initialStudio(), { type: 'allow' }, { type: 'add', take: t(1) }, { type: 'add', take: t(2) }, { type: 'add', take: t(3) }, { type: 'add', take: t(4) });
    const s = run(four, { type: 'delete', id: 2, now: 0 }, { type: 'run-start' });
    expect(s.undo).toBeNull();
    const after = run(s, { type: 'undo' }, { type: 'add', take: t(5) });
    expect(after.takes.map((x) => x.id)).toEqual([1, 3, 4, 5]);
  });

  it('nothing records or plays the sample from the final cut', () => {
    const s = run(initialStudio(), { type: 'allow' }, { type: 'add', take: t(1) }, { type: 'keep', id: 1 });
    expect(s.screen).toBe('final');
    expect(canRecord(s, env)).toEqual({ ok: false, why: 'Leave the final cut first.' });
    expect(canSample(s, env)).toEqual({ ok: false, why: 'Leave the final cut first.' });
  });

  it('delete all needs a second press at least 600 ms after the first, within 3 s', () => {
    expect(deleteAllStep(null, 1000)).toBe('arm');
    expect(deleteAllStep(1000, 1200)).toBe('ignore'); // a double-click or a held Enter
    expect(deleteAllStep(1000, 1700)).toBe('confirm');
    expect(deleteAllStep(1000, 4100)).toBe('arm'); // expired
  });

  it('the final cut is locked: no select, slot change, delete or delete-all while it plays', () => {
    const s = run(initialStudio(), { type: 'allow' }, { type: 'add', take: t(1) }, { type: 'add', take: t(2) }, { type: 'keep', id: 2 });
    expect(s.screen).toBe('final');
    const after = run(s, { type: 'select', id: 1 }, { type: 'slot', slot: 'a' }, { type: 'delete', id: 2, now: 0 }, { type: 'delete-all' });
    expect(after).toBe(s);
  });
});
