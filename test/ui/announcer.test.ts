import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Announcer } from '../../src/renderer/ui/announcer';

describe('Announcer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('a message held back by the 1 s limit is still spoken when nothing else comes', () => {
    const el = { textContent: '' } as unknown as Node;
    const a = new Announcer(el, () => Date.now());
    a.say('Rolling.', Date.now());
    expect(el.textContent).toBe('Rolling.');
    vi.advanceTimersByTime(300);
    a.say('Take finished.', Date.now()); // too soon: held, and the loop may stop now
    expect(el.textContent).toBe('Rolling.');
    vi.advanceTimersByTime(800);
    expect(el.textContent).toBe('Take finished.');
  });
});
