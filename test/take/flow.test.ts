import { describe, expect, it } from 'vitest';
import { FLOW, TakeFlow } from '../../src/renderer/take/flow';

describe('TakeFlow', () => {
  it('walks opening → calibrating → countdown → performing → done', () => {
    const f = new TakeFlow();
    expect(f.view(0).phase).toBe('idle');
    f.open(100);
    expect(f.view(5000)).toMatchObject({ phase: 'opening', phaseElapsedMs: 4900, sceneS: null });
    f.running(7000);
    expect(f.view(7000 + 3999)).toMatchObject({ phase: 'calibrating', phaseElapsedMs: 3999 });
    expect(f.view(7000 + FLOW.calibrateMs).phase).toBe('countdown');
    const perf = 7000 + FLOW.calibrateMs + FLOW.countdownMs;
    expect(f.view(perf + 10_000)).toMatchObject({ phase: 'performing', sceneS: 10 });
    expect(f.view(perf + 20_000).phase).toBe('done');
  });
  it('a punch-in performs only its window, in scene time', () => {
    const f = new TakeFlow(4, 8);
    f.open(0);
    f.running(0);
    const perf = FLOW.calibrateMs + FLOW.countdownMs;
    expect(f.view(perf).sceneS).toBe(4);
    expect(f.view(perf + 3999).sceneS).toBeCloseTo(7.999);
    expect(f.view(perf + 4000).phase).toBe('done');
  });
  it('the whole take stays under the 34 s hard stop', () => {
    expect(FLOW.calibrateMs + FLOW.countdownMs + 20_000).toBeLessThan(34_000);
  });
});
