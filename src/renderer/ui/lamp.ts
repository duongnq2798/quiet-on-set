// The QUIET ON SET lamp, its red wash over the set and the hatched scene edge (all keyed on data-lit).
import { byId, setAttr, setText } from './dom';
import type { ViewModel } from './viewModel';

export class Lamp {
  private readonly lamp = byId('lamp');
  private readonly sign = byId('lamp-sign');
  private readonly why = byId('lamp-why');
  private readonly set = byId('set');
  private readonly scene = byId('scene');

  render(vm: ViewModel): void {
    const lit = String(vm.lamp.lit);
    setText(this.sign, vm.lamp.sign);
    setText(this.why, vm.lamp.why);
    setAttr(this.lamp, 'data-lit', lit);
    setAttr(this.lamp, 'data-sign', vm.lamp.sign === 'CAMERA OFF' ? 'off' : 'set');
    setAttr(this.set, 'data-lit', lit);
    setAttr(this.scene, 'data-lit', lit);
  }
}
