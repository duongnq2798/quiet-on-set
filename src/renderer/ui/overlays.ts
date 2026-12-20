// Scene overlays: calibration ring, count-in slate, the final cut, the error tag, LED tabs and scene words.
import { FLOW } from '../take/flow';
import { byId, el, setText, show, svgEl } from './dom';
import type { ViewModel } from './viewModel';

const RING_TABS = 12;
const LED_TABS = 12;

export class Overlays {
  private readonly cal = byId('cal-ring');
  private readonly calSay = byId('cal-say');
  private readonly calTabs: SVGRectElement[] = [];
  private readonly slate = byId('slate');
  private readonly slateN = byId('slate-n');
  private readonly final = byId('final');
  private readonly finalTitle = byId('final-title');
  private readonly err = byId('error-tag');
  private readonly errTitle = byId('err-title');
  private readonly errHint = byId('err-hint');
  private readonly errGone = byId('err-gone');
  private readonly errDetails = byId<HTMLDetailsElement>('err-details');
  private readonly errDetail = byId('err-detail');
  private readonly errAction = byId('err-action');
  private readonly say = byId('scene-say');
  private readonly sayBig = byId('say-big');
  private readonly saySmall = byId('say-small');
  private readonly tag = byId('scene-tag');
  private readonly playback = byId('playback-tag');
  private readonly leds: HTMLElement[] = [];
  private lastLeds = -1;

  constructor() {
    const g = byId<SVGGElement>('cal-tabs');
    for (let i = 0; i < RING_TABS; i++) {
      const r = svgEl('rect', { x: '-4', y: '-52', width: '8', height: '16', rx: '2.5', transform: `rotate(${(360 / RING_TABS) * i})`, class: 'cal-tab' });
      g.append(r);
      this.calTabs.push(r);
    }
    const tabs = byId('tabs');
    for (let i = 0; i < LED_TABS; i++) {
      const t = el('span', 'led');
      tabs.append(t);
      this.leds.push(t);
    }
  }

  render(vm: ViewModel): void {
    show(this.cal, vm.phase === 'calibrating');
    if (vm.phase === 'calibrating') {
      const done = 1 - vm.phaseLeftMs / FLOW.calibrateMs;
      const lit = Math.min(RING_TABS, Math.ceil(done * RING_TABS));
      this.calTabs.forEach((t, i) => t.classList.toggle('on', i < lit));
      setText(this.calSay, vm.phaseLeftMs > FLOW.calibrateMs / 2 ? 'Breathe in…' : '…and out');
    }
    show(this.slate, vm.phase === 'countdown');
    if (vm.phase === 'countdown') setText(this.slateN, String(Math.min(3, Math.max(1, Math.ceil(vm.phaseLeftMs / 1000)))));

    show(this.final, vm.screen === 'final');
    if (vm.finalTitle) setText(this.finalTitle, vm.finalTitle);

    show(this.err, !!vm.error);
    if (vm.error) {
      setText(this.errTitle, vm.error.title);
      setText(this.errHint, vm.error.hint);
      show(this.errGone, vm.error.discarded);
      show(this.errDetails, !!vm.error.detail);
      setText(this.errDetail, vm.error.detail ?? '');
      setText(this.errAction, vm.error.action === 'sample' ? 'Play the sample' : 'Try again');
    }

    show(this.say, !!vm.sceneSay && !vm.error);
    if (vm.sceneSay) { setText(this.sayBig, vm.sceneSay.big); setText(this.saySmall, vm.sceneSay.small); }
    show(this.tag, !!vm.sceneTag && !vm.sceneSay && !vm.error && vm.screen !== 'final');
    if (vm.sceneTag) setText(this.tag, vm.sceneTag);
    show(this.playback, vm.playbackTag);

    const n = Math.round((Math.min(1.2, Math.max(0, vm.wind)) / 1.2) * LED_TABS);
    if (n !== this.lastLeds) {
      this.lastLeds = n;
      this.leds.forEach((t, i) => t.classList.toggle('on', i < n));
    }
  }
}
