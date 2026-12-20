import { describe, expect, it } from 'vitest';
import { LiveLink } from '../../src/renderer/take/liveLink';

describe('LiveLink', () => {
  it('a stopped from the previous session, before this take opened, is ignored', () => {
    const l = new LiveLink();
    l.begin();
    expect(l.status('stopped')).toBe('ignore');
    expect(l.status('running')).toBe('ignore');
    expect(l.status('opening')).toBe('opening');
    expect(l.status('running')).toBe('running');
    expect(l.status('stopped')).toBe('stopped');
  });

  it('an error before opening still belongs to this start (no key, no camera, bad key)', () => {
    const l = new LiveLink();
    l.begin();
    expect(l.status('error')).toBe('error');
  });

  it('with no take running, statuses are ignored except errors', () => {
    const l = new LiveLink();
    expect(l.status('stopped')).toBe('ignore');
    expect(l.status('error')).toBe('error');
  });

  it('a start that opened after its take was discarded is told to stop', () => {
    const l = new LiveLink();
    const first = l.begin();
    l.end();
    expect(l.afterStart(first, true)).toBe('stop');
    const second = l.begin();
    expect(l.afterStart(second, true)).toBe('keep');
    expect(l.afterStart(second, false)).toBe('discard');
    l.end();
    expect(l.afterStart(second, false)).toBe('keep');
  });
});
