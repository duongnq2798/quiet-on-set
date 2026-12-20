import { describe, expect, it } from 'vitest';
import type { GateReading } from '../../src/renderer/breath/gate';
import { initialStudio, reduce, type StudioAction } from '../../src/renderer/studio/studio';
import type { RunnerFrame } from '../../src/renderer/take/runner';
import { createTake, REASON } from '../../src/renderer/take/take';
import { buildView, type BuildInput } from '../../src/renderer/ui/viewModel';

const studio = (...acts: StudioAction[]) => acts.reduce(reduce, initialStudio());
const env = { hasKey: true, busy: false };
const gate = (reason: GateReading['reason'], validation = 0): GateReading =>
  ({ state: reason === 'ok' ? 'ok' : reason === 'no-signal' ? 'lost' : 'hold', reason, validation, reopened: false });
const frame = (phase: RunnerFrame['phase'], more: Partial<RunnerFrame> = {}): RunnerFrame =>
  ({ phase, phaseElapsedMs: 0, sceneS: null, wind: 0, gate: gate('ok'), ...more });
const input = (more: Partial<BuildInput> = {}): BuildInput =>
  ({ studio: initialStudio(), env, live: null, play: { s: 0, playing: false }, error: null, now: 0, ...more });
const live = (mode: 'live' | 'sample-run', f: RunnerFrame, source: 'live' | 'sample' = 'live') =>
  ({ mode, frame: f, take: createTake(3, 'Take 3', source), trace: [], preview: null, punch: null });
const allowed = () => studio({ type: 'allow' });

describe('buildView', () => {
  it('first run: consent, camera off, nothing reading you', () => {
    const vm = buildView(input());
    expect(vm.screen).toBe('consent');
    expect(vm.lamp.sign).toBe('CAMERA OFF');
    expect(vm.camera.on).toBe(false);
    expect(vm.camera.line).toBe('Nothing is reading you.');
  });

  it('live take with the light on for movement at 12.5 s', () => {
    const vm = buildView(input({ studio: allowed(), live: live('live', frame('performing', { sceneS: 12.5, gate: gate('still') })) }));
    expect(vm.lamp).toEqual({ sign: 'QUIET ON SET', lit: true, why: 'ON · Movement or talking' });
    expect(vm.liveLaneOnly).toBe(true);
    expect(vm.kept?.written).toBe(Math.floor(12.5 * 30));
    expect(vm.camera.title).toBe('Camera on');
    expect(vm.camera.line).toBe('Reading your chest');
    expect(vm.camera.preview).toBeNull();
    expect(vm.mode).toBe('live');
  });

  it('a punch-in counts what it keeps against its own window, not the whole take', () => {
    const base = createTake(1, 'Take 1', 'live');
    const s = reduce(reduce(allowed(), { type: 'add', take: base }), { type: 'cue', cue: 'sail' });
    const run = { ...live('live', frame('performing', { sceneS: 9 })), punch: { fromS: 4, toS: 8 } };
    const vm = buildView(input({ studio: s, live: run }));
    expect(vm.kept).toMatchObject({ written: 120, total: 120 });
    const full = buildView(input({ studio: allowed(), live: live('live', frame('performing', { sceneS: 3 })) }));
    expect(full.kept).toMatchObject({ written: 90, total: 600 });
  });

  it('when the signal is lost the camera card says it is looking again', () => {
    const vm = buildView(input({ studio: allowed(), live: live('live', frame('performing', { sceneS: 8, gate: gate('no-signal') })) }));
    expect(vm.camera.line).toBe('Looking for your chest again');
    expect(vm.lamp.why).toBe('ON · Signal lost');
  });

  it('opening with validation 7 asks for the chest and keeps the lamp dark', () => {
    const vm = buildView(input({ studio: allowed(), live: live('live', frame('opening', { gate: gate('no-signal', 7) })) }));
    expect(vm.camera.line).toBe('Finding you');
    expect(vm.camera.hint).toBe('Show more of your chest');
    expect(vm.lamp.lit).toBe(false);
    expect(vm.lamp.sign).toBe('QUIET ON SET');
  });

  it('no red in the count-in, even with the gate closed', () => {
    const vm = buildView(input({ studio: allowed(), live: live('live', frame('countdown', { phaseElapsedMs: 1000, gate: gate('still') })) }));
    expect(vm.lamp.lit).toBe(false);
    expect(vm.phaseLeftMs).toBe(2000);
  });

  it('the sample run never claims the camera is on', () => {
    const vm = buildView(input({ studio: studio({ type: 'decline' }), live: live('sample-run', frame('performing', { sceneS: 3 }), 'sample') }));
    expect(vm.playbackTag).toBe(true);
    expect(vm.camera.on).toBe(false);
    expect(vm.camera.title).toBe('Camera off');
    expect(vm.mode).toBe('sample-run');
  });

  it('playback over a lit stretch: the lamp stays CAMERA OFF, the lane shows it', () => {
    const t = createTake(1, 'Take 1', 'live');
    t.reasons.fill(REASON.still, 0, 600);
    t.gated.fill(1);
    const vm = buildView(input({ studio: reduce(allowed(), { type: 'add', take: t }), play: { s: 5, playing: true } }));
    expect(vm.mode).toBe('playback');
    expect(vm.lamp).toMatchObject({ sign: 'CAMERA OFF', lit: false });
    expect(vm.lanes[0]).toMatchObject({ id: 1, key: 1, slot: 'b', onAir: true });
  });

  it('the scene tag says Playing only while the clock runs', () => {
    const s = reduce(allowed(), { type: 'add', take: createTake(1, 'Take 1', 'live') });
    expect(buildView(input({ studio: s, play: { s: 5, playing: true } })).sceneTag).toBe('Playing Take 1');
    expect(buildView(input({ studio: s, play: { s: 5, playing: false } })).sceneTag).toBe('Take 1 cued');
  });

  it('an error while a take was running says it was discarded and turns the lamp off', () => {
    const vm = buildView(input({ studio: allowed(), error: { kind: 'sdk', detail: 'boom', discarded: true } }));
    expect(vm.error).toMatchObject({ title: 'The take stopped with an error', discarded: true, detail: 'boom', action: 'retry' });
    expect(vm.lamp.sign).toBe('CAMERA OFF');
  });

  it('four takes disable Record and say why', () => {
    const s = studio({ type: 'allow' }, ...[1, 2, 3, 4].map((i) => ({ type: 'add' as const, take: createTake(i, `Take ${i}`, 'live') })));
    const vm = buildView(input({ studio: s }));
    expect(vm.record.ok).toBe(false);
    expect(vm.lanes.map((l) => l.key)).toEqual([1, 2, 3, 4]);
  });

  it('a pending undo names the deleted take', () => {
    const s = studio({ type: 'allow' }, { type: 'add', take: createTake(1, 'Take 1', 'live') }, { type: 'add', take: createTake(2, 'Take 2', 'live') },
      { type: 'delete', id: 2, now: 1000 });
    const vm = buildView(input({ studio: s, now: 2000 }));
    expect(vm.undo).toEqual({ label: 'Take 2 deleted', leftMs: 4000 });
  });

  it('the mirrored preview shows only before the scene; a frozen frame never sits there for 20 s', () => {
    const pv = { w: 2, h: 2, rgba: new Uint8Array(16) };
    const at = (phase: RunnerFrame['phase'], sceneS: number | null) =>
      buildView(input({ studio: allowed(), live: { ...live('live', frame(phase, { sceneS })), preview: pv } })).camera.preview;
    expect(at('opening', null)).toBe(pv);
    expect(at('countdown', null)).toBe(pv);
    expect(at('performing', 3)).toBeNull();
  });

  it('a dark lamp says whose it is; red is only for the lit lamp', () => {
    const vm = buildView(input({ studio: allowed(), live: live('live', frame('performing', { sceneS: 3 })) }));
    expect(vm.lamp).toEqual({ sign: 'QUIET ON SET', lit: false, why: 'Camera on · light off' });
    const smp = buildView(input({ studio: studio({ type: 'decline' }), live: live('sample-run', frame('performing', { sceneS: 3 }), 'sample') }));
    expect(smp.lamp.why).toBe('Sample · light off');
  });

  it('consent cannot be reopened while a take runs', () => {
    expect(buildView(input({ studio: allowed(), live: live('live', frame('calibrating')) })).infoAllowed).toBe(false);
    expect(buildView(input({ studio: allowed() })).infoAllowed).toBe(true);
  });

  it('the Live take tag waits for the scene, and a punch-in names its window', () => {
    expect(buildView(input({ studio: allowed(), live: live('live', frame('countdown')) })).sceneTag).toBeNull();
    const base = createTake(1, 'Take 1', 'live');
    const s = reduce(reduce(allowed(), { type: 'add', take: base }), { type: 'cue', cue: 'sail' });
    const vm = buildView(input({ studio: s, live: { ...live('live', frame('performing', { sceneS: 5 })), punch: { fromS: 4, toS: 8 } } }));
    expect(vm.sceneTag).toBe('Punch-in on Take 1 · 4.0–8.0 s');
    expect(vm.lanes[0].label).toBe('Take 1');
    expect(vm.lanes[0].sub).toBe('punch 4–8\u00a0s');
  });

  it('lane notes leave calibration to the log column', () => {
    const t = createTake(1, 'Take 1', 'live');
    t.calibration = { polarity: 1, scale: 1, confident: false };
    const vm = buildView(input({ studio: reduce(allowed(), { type: 'add', take: t }) }));
    expect(vm.lanes[0].notes.join(' ')).not.toMatch(/calibrat/i);
    expect(vm.log[0].calibration).toBe('Default');
  });

  it('the playback tag steps aside while an error tag covers the scene', () => {
    const s = reduce(studio({ type: 'decline' }), { type: 'add', take: createTake(1, 'Take 1', 'sample') });
    expect(buildView(input({ studio: s })).playbackTag).toBe(true);
    expect(buildView(input({ studio: s, error: { kind: 'camera', detail: null, discarded: false } })).playbackTag).toBe(false);
  });
});
