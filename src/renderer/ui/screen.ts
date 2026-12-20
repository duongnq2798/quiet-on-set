// The whole screen: every view, drawn from one ViewModel. Shared by the app and the design harness.
import { scenePose } from '../scene/pose';
import { SceneView } from '../scene/sceneView';
import { Announcer } from './announcer';
import { CueSheet, type CueSheetActions } from './cueSheet';
import { byId } from './dom';
import { Lamp } from './lamp';
import { Overlays } from './overlays';
import { Transport } from './transport';
import type { ViewModel } from './viewModel';
import { WindowColumn, type ColumnUi } from './windowColumn';

export class Screen {
  private readonly column = new WindowColumn();
  private readonly lamp = new Lamp();
  private readonly sheet: CueSheet;
  private readonly transport = new Transport();
  private readonly overlays = new Overlays();
  private readonly scene = new SceneView(byId('scene'));
  private readonly announcer = new Announcer(byId('announcer'));
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(actions: CueSheetActions) {
    this.sheet = new CueSheet(actions);
  }

  render(vm: ViewModel, ui: ColumnUi, dtS: number, now: number): void {
    document.body.dataset.mode = vm.mode;
    document.body.dataset.screen = vm.screen;
    document.body.dataset.phase = vm.phase;
    this.column.render(vm, ui);
    this.lamp.render(vm);
    this.sheet.render(vm);
    this.transport.render(vm);
    this.overlays.render(vm);
    this.scene.update(scenePose(vm.sceneS, vm.wind, vm.lamp.lit), dtS, this.reduced.matches, vm.lamp.lit);
    this.announcer.say(vm.announce, now);
  }
}
