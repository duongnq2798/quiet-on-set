// Everything the studio remembers between frames. Pure: (state, action) → state.
import type { Take } from '../take/take';

export const STUDIO = { maxTakes: 4, undoMs: 5000, deleteAllMinMs: 600, deleteAllArmMs: 3000 } as const;
export type Slot = 'a' | 'b';

export interface StudioState {
  consent: 'unasked' | 'allowed' | 'declined';
  screen: 'consent' | 'studio' | 'final';
  takes: Take[];
  a: number | null;
  b: number | null;
  onAir: Slot;
  kept: number | null;
  punchCue: string | null;
  undo: { take: Take; index: number; at: number } | null;
}

export type StudioAction =
  | { type: 'allow' } | { type: 'decline' } | { type: 'reopen-consent' } | { type: 'close-consent' }
  | { type: 'add'; take: Take }
  | { type: 'slot'; slot: Slot } | { type: 'select'; id: number }
  | { type: 'cue'; cue: string | null }
  | { type: 'keep'; id: number } | { type: 'leave-final' }
  | { type: 'delete'; id: number; now: number } | { type: 'undo' } | { type: 'tick'; now: number } | { type: 'delete-all' }
  | { type: 'run-start' };

export type Allowed = { ok: true } | { ok: false; why: string };
export interface StudioEnv { hasKey: boolean; busy: boolean }

export const initialStudio = (): StudioState => ({
  consent: 'unasked', screen: 'consent', takes: [], a: null, b: null, onAir: 'b', kept: null, punchCue: null, undo: null,
});

export const onAirId = (s: StudioState): number | null => (s.onAir === 'a' ? s.a : s.b);
export const onAirTake = (s: StudioState): Take | null => s.takes.find((t) => t.id === onAirId(s)) ?? null;
const has = (s: StudioState, id: number) => s.takes.some((t) => t.id === id);
const other = (slot: Slot): Slot => (slot === 'a' ? 'b' : 'a');

function repair(s: StudioState): StudioState {
  const a = s.a !== null && has(s, s.a) ? s.a : null;
  const b = s.b !== null && has(s, s.b) ? s.b : null;
  let next: StudioState = { ...s, a, b, kept: s.kept !== null && has(s, s.kept) ? s.kept : null };
  if (onAirId(next) === null) {
    if ((next.onAir === 'a' ? b : a) !== null) next = { ...next, onAir: other(next.onAir) };
    else if (next.takes.length) next = { ...next, b: next.takes[next.takes.length - 1].id, onAir: 'b' };
  }
  return next;
}

const LOCKED_IN_FINAL = new Set<StudioAction['type']>(['select', 'slot', 'delete', 'delete-all', 'undo']);

export function reduce(s: StudioState, a: StudioAction): StudioState {
  // The final cut plays the kept take: nothing may change which take that is while it shows.
  if (s.screen === 'final' && LOCKED_IN_FINAL.has(a.type)) return s;
  switch (a.type) {
    case 'allow': return { ...s, consent: 'allowed', screen: 'studio' };
    case 'decline': return { ...s, consent: 'declined', screen: 'studio' };
    case 'reopen-consent': return { ...s, screen: 'consent' };
    case 'close-consent': return s.consent === 'unasked' ? s : { ...s, screen: 'studio' };
    case 'add': {
      if (s.takes.length >= STUDIO.maxTakes) return s;
      return { ...s, takes: [...s.takes, a.take], a: onAirId(s), b: a.take.id, onAir: 'b', undo: null };
    }
    case 'slot': return (a.slot === 'a' ? s.a : s.b) === null ? s : { ...s, onAir: a.slot };
    case 'select': {
      if (!has(s, a.id)) return s;
      if (s.a === a.id) return { ...s, onAir: 'a' };
      if (s.b === a.id) return { ...s, onAir: 'b' };
      const slot = other(s.onAir);
      return { ...s, [slot]: a.id, onAir: slot };
    }
    case 'cue': return { ...s, punchCue: a.cue };
    case 'keep': {
      if (!has(s, a.id)) return s;
      return { ...reduce(s, { type: 'select', id: a.id }), kept: a.id, screen: 'final' };
    }
    case 'leave-final': return { ...s, screen: 'studio' };
    case 'delete': {
      const index = s.takes.findIndex((t) => t.id === a.id);
      if (index < 0) return s;
      return repair({ ...s, takes: s.takes.filter((t) => t.id !== a.id), undo: { take: s.takes[index], index, at: a.now } });
    }
    case 'undo': {
      if (!s.undo) return s;
      const takes = [...s.takes];
      takes.splice(Math.min(s.undo.index, takes.length), 0, s.undo.take);
      return repair({ ...s, takes, undo: null });
    }
    case 'tick': return s.undo && a.now - s.undo.at >= STUDIO.undoMs ? { ...s, undo: null } : s;
    case 'run-start': return s.undo ? { ...s, undo: null } : s; // an undo landing mid-run could push the new take out
    case 'delete-all': return { ...s, takes: [], a: null, b: null, onAir: 'b', kept: null, punchCue: null, undo: null };
  }
}

const LIMIT = 'Four takes is the limit. Delete one to record another.';

const FINAL_FIRST = 'Leave the final cut first.';

export function canRecord(s: StudioState, env: StudioEnv): Allowed {
  if (s.screen === 'final') return { ok: false, why: FINAL_FIRST };
  if (s.consent !== 'allowed') return { ok: false, why: 'Camera not allowed. Open the consent card (i) to change that.' };
  if (!env.hasKey) return { ok: false, why: 'No API key. Add PRESAGE_API_KEY to .env, or play the sample.' };
  if (env.busy) return { ok: false, why: 'A take is running.' };
  if (s.takes.length >= STUDIO.maxTakes) return { ok: false, why: LIMIT };
  return { ok: true };
}

export function canSample(s: StudioState, env: StudioEnv): Allowed {
  if (s.screen === 'final') return { ok: false, why: FINAL_FIRST };
  if (env.busy) return { ok: false, why: 'A take is running.' };
  if (s.takes.length >= STUDIO.maxTakes) return { ok: false, why: LIMIT };
  return { ok: true };
}

export function canPunch(s: StudioState, env: StudioEnv): Allowed {
  const take = onAirTake(s);
  if (!take) return { ok: false, why: 'Pick a take first.' };
  if (!s.punchCue) return { ok: false, why: 'Pick a cue to punch in on.' };
  return take.source === 'sample' ? canSample(s, env) : canRecord(s, env);
}

/** Delete all is two presses: the second must come 600 ms to 3 s after the first (not a double-click, not a held Enter). */
export function deleteAllStep(armedAt: number | null, now: number): 'arm' | 'ignore' | 'confirm' {
  if (armedAt === null || now - armedAt > STUDIO.deleteAllArmMs) return 'arm';
  return now - armedAt < STUDIO.deleteAllMinMs ? 'ignore' : 'confirm';
}
