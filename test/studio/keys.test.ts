import { describe, expect, it } from 'vitest';
import { keyAction, type KeyInput } from '../../src/renderer/studio/keys';

const k = (key: string, more: Partial<KeyInput> = {}): KeyInput => ({ key, ctrlKey: false, metaKey: false, altKey: false, repeat: false, target: 'other', ...more });
const studio = { live: false, screen: 'studio' as const };

describe('keys', () => {
  it('maps the studio keys', () => {
    expect(['r', 'R', ' ', 'a', 'B', 'p', '3'].map((x) => keyAction(k(x), studio))).toEqual(['record', 'record', 'play', 'slot-a', 'slot-b', 'punch', 'select-3']);
  });
  it('ignores modifiers and auto-repeat', () => {
    expect(keyAction(k('r', { ctrlKey: true }), studio)).toBeNull();
    expect(keyAction(k('r', { repeat: true }), studio)).toBeNull();
    expect(keyAction(k('Escape', { altKey: true }), { live: true, screen: 'studio' })).toBeNull();
  });
  it('Esc stops in every live phase and nothing else works while live', () => {
    const live = { live: true, screen: 'studio' as const };
    expect(keyAction(k('Escape'), live)).toBe('stop');
    expect(keyAction(k('r'), live)).toBeNull();
    expect(keyAction(k(' '), live)).toBeNull();
  });
  it('Space on a focused button is left to the button', () => {
    expect(keyAction(k(' ', { target: 'button' }), studio)).toBeNull();
    expect(keyAction(k('r', { target: 'button' }), studio)).toBe('record');
  });
  it('Esc closes the consent card and the final cut; letters do nothing there', () => {
    expect(keyAction(k('Escape'), { live: false, screen: 'consent' })).toBe('close');
    expect(keyAction(k('Escape'), { live: false, screen: 'final' })).toBe('close');
    expect(keyAction(k('r'), { live: false, screen: 'final' })).toBeNull();
  });
  it('ignores 5 and above', () => {
    expect(keyAction(k('5'), studio)).toBeNull();
  });
});
