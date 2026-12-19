import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { guardQuit, guardRenderer, type TakeControl } from '../../src/main/lifecycle';

function control(busy = true) {
  let release!: () => void;
  const c = {
    stops: 0,
    busy,
    stop() {
      c.stops++;
      return new Promise<void>((r) => (release = () => { c.busy = false; r(); }));
    },
  };
  return { c: c as TakeControl & { stops: number; busy: boolean }, release: () => release() };
}

describe('guardRenderer', () => {
  it('stops the take when the renderer reloads, navigates or crashes', () => {
    const wc = new EventEmitter();
    const { c } = control();
    guardRenderer(wc, c);
    wc.emit('did-start-navigation', {});
    wc.emit('render-process-gone', {}, { reason: 'crashed' });
    expect(c.stops).toBe(2);
  });
});

describe('guardQuit', () => {
  it('holds the quit until teardown finishes, then quits once', async () => {
    const app = Object.assign(new EventEmitter(), { quits: 0, quit() { app.quits++; app.emit('before-quit', { preventDefault() {} }); } });
    const { c, release } = control(true);
    guardQuit(app, c);
    let prevented = 0;
    app.emit('before-quit', { preventDefault: () => prevented++ });
    expect(prevented).toBe(1);
    expect(c.stops).toBe(1);
    expect(app.quits).toBe(0);
    release();
    await new Promise((r) => setTimeout(r, 0));
    expect(app.quits).toBe(1);
    expect(c.stops).toBe(1);
  });
  it('lets the quit through when nothing is running', () => {
    const app = Object.assign(new EventEmitter(), { quit() {} });
    const { c } = control(false);
    guardQuit(app, c);
    let prevented = 0;
    app.emit('before-quit', { preventDefault: () => prevented++ });
    expect(prevented).toBe(0);
    expect(c.stops).toBe(0);
  });
});
