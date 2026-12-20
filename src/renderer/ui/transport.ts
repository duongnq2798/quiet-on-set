// Transport: play, A/B at the playhead, punch-in, keep, the scene timecode, the wind meter and undo.
import { cueById } from '../scene/cues';
import { byId, setAttr, setText, show, tc } from './dom';
import type { ViewModel } from './viewModel';

export class Transport {
  private readonly edit = byId('tp-edit');
  private readonly play = byId<HTMLButtonElement>('play');
  private readonly abA = byId<HTMLButtonElement>('ab-a');
  private readonly abB = byId<HTMLButtonElement>('ab-b');
  private readonly abALabel = byId('ab-a-label');
  private readonly abBLabel = byId('ab-b-label');
  private readonly ab = byId('ab');
  private readonly punchBtn = byId<HTMLButtonElement>('punch-btn');
  private readonly punchLabel = byId('punch-label');
  private readonly punchWhy = byId('punch-why');
  private readonly keep = byId<HTMLButtonElement>('keep');
  private readonly note = byId('tp-note');
  private readonly undo = byId('undo');
  private readonly undoLabel = byId('undo-label');
  private readonly tcNow = byId('tc-now');
  private readonly meter = byId('wind-meter');
  private readonly windVal = byId('wind-val');
  private lastW = '';

  render(vm: ViewModel): void {
    const live = vm.mode === 'live' || vm.mode === 'sample-run';
    const editing = !live && vm.screen === 'studio' && vm.lanes.length > 0;
    show(this.edit, editing);
    setAttr(this.play, 'aria-pressed', String(vm.playing));
    setAttr(this.play, 'aria-label', vm.playing ? 'Pause' : 'Play from the playhead');

    setText(this.abALabel, vm.ab.a?.label ?? 'Empty');
    setText(this.abBLabel, vm.ab.b?.label ?? 'Empty');
    this.abA.disabled = !vm.ab.a;
    this.abB.disabled = !vm.ab.b;
    setAttr(this.abA, 'aria-checked', String(vm.ab.onAir === 'a'));
    setAttr(this.abB, 'aria-checked', String(vm.ab.onAir === 'b'));
    this.ab.style.setProperty('--ab', vm.ab.onAir === 'a' ? '0' : '1');

    const cue = cueById(vm.cue);
    setText(this.punchLabel, cue && vm.punch
      ? `Punch-in on ${cue.label} · ${vm.punch.fromS.toFixed(1)} to ${vm.punch.toS.toFixed(1)} s`
      : 'Punch-in');
    this.punchBtn.disabled = !vm.punchAllowed.ok;
    show(this.punchWhy, editing && !vm.punchAllowed.ok);
    setText(this.punchWhy, vm.punchAllowed.ok ? '' : vm.punchAllowed.why);

    setText(this.keep, vm.onAirLabel ? `Keep ${vm.onAirLabel}` : 'Keep');
    this.keep.disabled = !vm.onAirLabel;

    const note = vm.mode === 'live' ? 'The scene keeps playing while the light is on; that stretch gives no wind.'
      : vm.mode === 'sample-run' ? 'A real recording played through the same pipeline. The camera stays off.'
        : '';
    setText(this.note, note);
    show(this.note, note !== '');

    show(this.undo, !!vm.undo);
    if (vm.undo) setText(this.undoLabel, `${vm.undo.label}.`);

    setText(this.tcNow, tc(vm.sceneS ?? vm.playheadS));
    const w = Math.min(1.2, Math.max(0, vm.wind));
    const ws = w.toFixed(2);
    if (ws !== this.lastW) {
      this.lastW = ws;
      this.meter.style.setProperty('--w', (w / 1.2).toFixed(3));
      // A bar, not a number: the scene's wind, never a reading of how strongly you breathe.
      setAttr(this.windVal, 'aria-valuenow', ws);
      setAttr(this.windVal, 'aria-valuetext', w < 0.01 ? 'no wind' : `scene wind ${Math.round((w / 1.2) * 100)}%`);
    }
  }
}
