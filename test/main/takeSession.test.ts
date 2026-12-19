import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION, TakeSession, type TakeSink } from '../../src/main/takeSession';
import { fakeFactory, metricsBuf } from '../helpers/fakeSdk';

function sink() {
  const calls: { ch: string; v: unknown }[] = [];
  const s: TakeSink = {
    status: (v) => calls.push({ ch: 'status', v }),
    sample: (v) => calls.push({ ch: 'sample', v }),
    validation: (v) => calls.push({ ch: 'validation', v }),
    preview: (v) => calls.push({ ch: 'preview', v }),
    insights: (v) => calls.push({ ch: 'insights', v }),
  };
  const statuses = () => calls.filter((c) => c.ch === 'status').map((c) => c.v);
  return { s, calls, statuses };
}
const flush = () => vi.advanceTimersByTimeAsync(0);

describe('TakeSession', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('refuses to start without a key and never creates an SDK', () => {
    const { factory, made } = fakeFactory();
    const k = sink();
    expect(new TakeSession(factory, k.s, null).start()).toBe(false);
    expect(made).toHaveLength(0);
    expect(k.statuses()).toEqual([{ phase: 'error', errorKind: 'no-key' }]);
  });

  it('reports a camera error when there is no camera', () => {
    const { factory } = fakeFactory({ hasCamera: false });
    const k = sink();
    expect(new TakeSession(factory, k.s, 'key').start()).toBe(false);
    expect(k.statuses()).toEqual([{ phase: 'error', errorKind: 'camera' }]);
  });

  it('opens, runs, and stops itself 34 s after running', async () => {
    const { factory, made } = fakeFactory();
    const k = sink();
    const t = new TakeSession(factory, k.s, 'key');
    expect(t.start()).toBe(true);
    expect(k.statuses()).toEqual([{ phase: 'opening' }]);
    await vi.advanceTimersByTimeAsync(6000);
    made[0].emit('processingStatus', 3);
    expect(k.statuses()).toEqual([{ phase: 'opening' }, { phase: 'running' }]);
    await vi.advanceTimersByTimeAsync(SESSION.maxRunningMs - 1);
    expect(made[0].stopCalls).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    await flush();
    expect(made[0].stopCalls).toBe(1);
    expect(made[0].destroyCalls).toBe(1);
    expect(k.statuses().at(-1)).toEqual({ phase: 'stopped' });
    expect(t.active).toBe(false);
  });

  it('fails with start-timeout when the SDK never runs', async () => {
    const { factory, made } = fakeFactory();
    const k = sink();
    new TakeSession(factory, k.s, 'key').start();
    await vi.advanceTimersByTimeAsync(SESSION.startTimeoutMs);
    await flush();
    expect(made[0].destroyCalls).toBe(1);
    expect(k.statuses().at(-1)).toEqual({ phase: 'error', errorKind: 'start-timeout' });
  });

  it('counts insights but never forwards their content', () => {
    const { factory, made } = fakeFactory();
    const k = sink();
    const t = new TakeSession(factory, k.s, 'key');
    t.start();
    made[0].emit('insight', Buffer.from('SECRET breathing rate 12.8'), 7);
    expect(t.insights).toBe(1);
    expect(k.calls.filter((c) => c.ch === 'insights')).toEqual([{ ch: 'insights', v: 1 }]);
    expect(JSON.stringify(k.calls)).not.toContain('SECRET');
  });

  it.each([
    [2, 'auth'],
    [4, 'credits'],
    [5, 'network'],
    [6, 'network'],
    [7, 'camera'],
    [8, 'sdk'],
  ])('maps SDK error code %i to %s after tearing down', async (code, kind) => {
    const { factory, made } = fakeFactory();
    const k = sink();
    new TakeSession(factory, k.s, 'key').start();
    made[0].emit('error', code, 'boom', false);
    await flush();
    expect(made[0].destroyCalls).toBe(1);
    expect(k.statuses().at(-1)).toEqual({ phase: 'error', errorKind: kind, detail: 'boom' });
  });

  it('maps an exception thrown by start()', async () => {
    const err = Object.assign(new Error('bad key'), { code: 2 });
    const { factory, made } = fakeFactory({ startError: err });
    const k = sink();
    expect(new TakeSession(factory, k.s, 'key').start()).toBe(false);
    await flush();
    expect(made[0].destroyCalls).toBe(1);
    expect(k.statuses().at(-1)).toEqual({ phase: 'error', errorKind: 'auth', detail: 'bad key' });
  });

  it('forwards samples and only changed validation codes', () => {
    const { factory, made } = fakeFactory();
    const k = sink();
    new TakeSession(factory, k.s, 'key').start();
    made[0].emit('metrics', metricsBuf([{ tMs: 1, chest: 0.5 }, { tMs: 2, chest: 0.6 }]), 0);
    for (const code of [0, 0, 12, 12, 0]) made[0].emit('validationStatus', code, 0, 'hint');
    expect(k.calls.filter((c) => c.ch === 'sample').map((c) => c.v)).toEqual([{ tMs: 1, chest: 0.5 }, { tMs: 2, chest: 0.6 }]);
    expect(k.calls.filter((c) => c.ch === 'validation').map((c) => c.v)).toEqual([0, 12, 0]);
  });

  it('ignores a second start while active', () => {
    const { factory, made } = fakeFactory();
    const t = new TakeSession(factory, sink().s, 'key');
    expect(t.start()).toBe(true);
    expect(t.start()).toBe(false);
    expect(made).toHaveLength(1);
  });

  it('concurrent stops destroy once, and late callbacks are ignored', async () => {
    const { factory, made } = fakeFactory();
    const k = sink();
    const t = new TakeSession(factory, k.s, 'key');
    t.start();
    await Promise.all([t.stop(), t.stop()]);
    expect(made[0].destroyCalls).toBe(1);
    const before = k.calls.length;
    made[0].emit('metrics', metricsBuf([{ tMs: 9, chest: 1 }]), 0);
    made[0].emit('processingStatus', 3);
    made[0].emit('insight', Buffer.from('late'), 1);
    expect(k.calls.length).toBe(before);
  });

  it('still destroys and reports stopped when stopAsync rejects', async () => {
    const { factory, made } = fakeFactory();
    const k = sink();
    const t = new TakeSession(factory, k.s, 'key');
    t.start();
    made[0].stopError = new Error('stop failed');
    await t.stop();
    expect(made[0].destroyCalls).toBe(1);
    expect(k.statuses().at(-1)).toEqual({ phase: 'stopped' });
  });

  it('sends previews while opening and for the first 7 s of running only, at most every 100 ms', async () => {
    const { factory, made } = fakeFactory();
    const k = sink();
    new TakeSession(factory, k.s, 'key').start();
    const frame = () => made[0].emit('videoOutput', new Uint8Array(4 * 4 * 3), 4, 4, 12, 0, 0);
    frame();
    frame();
    expect(k.calls.filter((c) => c.ch === 'preview')).toHaveLength(1);
    made[0].emit('processingStatus', 3);
    await vi.advanceTimersByTimeAsync(SESSION.previewRunningMs + 1);
    frame();
    expect(k.calls.filter((c) => c.ch === 'preview')).toHaveLength(1);
  });
});
