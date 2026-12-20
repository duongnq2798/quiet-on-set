// Keyboard map. Pure: the controller passes what it knows about the event and the screen.
export interface KeyInput { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; repeat: boolean; target: 'button' | 'field' | 'other' }
export interface KeyContext { live: boolean; screen: 'consent' | 'studio' | 'final' }
export type KeyAction = 'record' | 'stop' | 'play' | 'slot-a' | 'slot-b' | 'punch' | 'close'
  | 'select-1' | 'select-2' | 'select-3' | 'select-4' | null;

export function keyAction(k: KeyInput, c: KeyContext): KeyAction {
  if (k.ctrlKey || k.metaKey || k.altKey || k.repeat) return null;
  if (k.key === 'Escape') return c.live ? 'stop' : c.screen === 'studio' ? null : 'close';
  if (c.live || c.screen !== 'studio' || k.target === 'field') return null;
  switch (k.key.toLowerCase()) {
    case 'r': return 'record';
    case 'a': return 'slot-a';
    case 'b': return 'slot-b';
    case 'p': return 'punch';
    case ' ': return k.target === 'button' ? null : 'play';
    case '1': case '2': case '3': case '4': return `select-${k.key}` as KeyAction;
    default: return null;
  }
}
