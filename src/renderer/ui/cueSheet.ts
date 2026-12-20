// The cue sheet: cue chips, the ruler, one lane of wind per take, the punch-in bracket and the playhead.
import { CUES } from '../scene/cues';
import { stretches } from '../take/notes';
import { REASON, TAKE } from '../take/take';
import { byId, el, setAttr, show, svgEl } from './dom';
import type { LaneView, ViewModel } from './viewModel';

export interface CueSheetActions {
  cue(id: string | null): void;
  select(id: number): void;
  remove(id: number): void;
  seek(s: number): void;
}

const pct = (s: number) => `${(Math.min(TAKE.durationS, Math.max(0, s)) / TAKE.durationS) * 100}%`;
const WIND_MAX = 1.2;

function windPath(wind: Float32Array, from: number, upTo: number): { area: string; line: string } {
  if (upTo - from < 2) return { area: '', line: '' };
  let line = '';
  for (let i = from; i < upTo; i++) {
    const y = 100 - (Math.min(WIND_MAX, Math.max(0, wind[i])) / WIND_MAX) * 90;
    line += `${i === from ? 'M' : 'L'}${i},${y.toFixed(1)}`;
  }
  return { area: `${line}L${upTo - 1},100L${from},100Z`, line };
}

/** 12 → "12", 6.5 → "6.5": short cue times so neighbouring cues never read as one range. */
const secs = (x: number): string => (Number.isInteger(x) ? String(x) : x.toFixed(1));

export class CueSheet {
  private readonly cues = byId('cues');
  private readonly ruler = byId('ruler');
  private readonly lanes = byId<HTMLOListElement>('lanes');
  private readonly empty = byId('lane-empty');
  private readonly steps = byId('steps');
  private readonly punch = byId('punch');
  private readonly playhead = byId('playhead');
  private readonly chips = new Map<string, HTMLButtonElement>();
  private lanesKey = '';
  private liveTrack: { area: SVGPathElement; line: SVGPathElement; upTo: number; gates: HTMLElement; fromFrame: number; lane: LaneView } | null = null;
  private lastPlayhead = '';

  constructor(private readonly act: CueSheetActions) {
    for (const c of CUES) {
      const b = el('button', `cue${c.toS !== undefined ? ' cue-range' : ''}`);
      b.type = 'button';
      b.id = `cue-${c.id}`;
      b.append(el('b', '', c.label), el('span', 'cue-t mono', c.toS !== undefined ? `${secs(c.atS)}–${secs(c.toS)}\u00a0s` : `${secs(c.atS)}\u00a0s`));
      if (c.toS === undefined) b.style.left = pct(c.atS);
      b.addEventListener('click', () => this.act.cue(b.getAttribute('aria-pressed') === 'true' ? null : c.id));
      this.cues.append(b);
      this.chips.set(c.id, b);
    }
    for (let s = 0; s <= TAKE.durationS; s++) {
      const major = s % 5 === 0;
      const t = el('span', `tick${major ? ' major' : ''}`);
      t.style.left = pct(s);
      this.ruler.append(t);
      if (major) {
        const n = el('span', `tick-n${s === TAKE.durationS ? ' end' : ''}`, s === TAKE.durationS ? `${s} s` : String(s));
        n.style.left = pct(s);
        this.ruler.append(n);
      }
    }
    this.ruler.addEventListener('click', (e) => {
      const r = this.ruler.getBoundingClientRect();
      this.act.seek(((e.clientX - r.left) / r.width) * TAKE.durationS);
    });
    this.lanes.addEventListener('click', (e) => {
      const b = (e.target as Element).closest('button');
      if (!b) return;
      const id = Number(b.dataset.id);
      if (b.dataset.act === 'select') this.act.select(id);
      if (b.dataset.act === 'delete') this.act.remove(id);
    });
  }

  render(vm: ViewModel): void {
    const live = vm.mode === 'live' || vm.mode === 'sample-run';
    for (const [id, b] of this.chips) {
      setAttr(b, 'aria-pressed', String(vm.cue === id));
      b.disabled = live || vm.screen !== 'studio' || vm.lanes.length === 0;
    }
    const preScene = live && (vm.phase === 'opening' || vm.phase === 'calibrating' || vm.phase === 'countdown');
    show(this.steps, preScene);
    for (const li of this.steps.querySelectorAll('li')) li.classList.toggle('is-now', li.dataset.step === vm.phase);
    show(this.lanes, !preScene && vm.lanes.length > 0);
    show(this.empty, !live && vm.lanes.length === 0);
    if (!preScene) this.renderLanes(vm);

    show(this.punch, !!vm.punch && vm.screen === 'studio' && vm.lanes.length > 0);
    if (vm.punch) {
      this.punch.style.left = pct(vm.punch.fromS);
      this.punch.style.width = pct(vm.punch.toS - vm.punch.fromS);
    }
    const ph = `translateX(${pct(vm.playheadS)})`;
    if (ph !== this.lastPlayhead) { this.playhead.style.transform = ph; this.lastPlayhead = ph; }
    show(this.playhead, vm.lanes.length > 0 && !preScene);
  }

  private renderLanes(vm: ViewModel): void {
    const key = vm.lanes.map((l) => `${l.id}:${l.key}:${l.slot}:${l.onAir}:${l.kept}:${l.upToS === null ? 'all' : 'live'}:${l.notes.join('|')}`).join(',');
    if (key !== this.lanesKey) {
      this.lanesKey = key;
      this.liveTrack = null;
      this.lanes.replaceChildren(...vm.lanes.map((l) => this.lane(l)));
    }
    const lv = this.liveTrack;
    const lane = vm.lanes[0];
    if (lv && lane && lane.upToS !== null) {
      const upTo = Math.min(TAKE.frames, Math.floor(lane.upToS * TAKE.fps));
      if (upTo !== lv.upTo) {
        lv.upTo = upTo;
        const p = windPath(lane.wind, lv.fromFrame, upTo);
        lv.area.setAttribute('d', p.area);
        lv.line.setAttribute('d', p.line);
        this.drawStretches(lv.gates, lane, upTo);
      }
    }
  }

  private lane(l: LaneView): HTMLLIElement {
    const li = el('li', `lane${l.onAir ? ' is-air' : ' is-other'}${l.upToS !== null ? ' is-live' : ''}`);
    const lab = el('div', 'lane-lab');
    const name = el('span', 'lane-name');
    if (l.key > 0) {
      const cap = el('button', 'keycap', String(l.key));
      cap.type = 'button';
      cap.dataset.act = 'select';
      cap.dataset.id = String(l.id);
      cap.setAttribute('aria-pressed', String(l.onAir));
      cap.setAttribute('aria-keyshortcuts', String(l.key));
      cap.setAttribute('aria-label', `Put ${l.label} on air`);
      name.append(cap);
    }
    name.append(el('span', 'lane-label', l.label));
    if (l.slot) name.append(el('span', 'slot', l.slot.toUpperCase()));
    if (l.kept) name.append(el('span', 'kept-mark', 'Kept'));
    lab.append(name);
    if (l.upToS !== null) lab.append(el('span', 'lane-sub', l.sub ?? (l.source === 'sample' ? 'playback' : 'live')));

    const track = el('div', 'lane-track');
    track.setAttribute('role', 'img');
    track.setAttribute('aria-label', `${l.label}: wind lane. ${l.notes.join(' ')}`.trim());
    const gates = el('div', 'lane-gates');
    const svg = svgEl('svg', { viewBox: `0 0 ${TAKE.frames} 100`, preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' });
    const area = svgEl('path', { class: 'lane-area' });
    const line = svgEl('path', { class: 'lane-line' });
    svg.append(area, line);
    track.append(gates, svg);
    const fromFrame = Math.round(l.fromS * TAKE.fps);
    if (l.upToS === null) {
      const p = windPath(l.wind, 0, TAKE.frames);
      area.setAttribute('d', p.area);
      line.setAttribute('d', p.line);
      this.drawStretches(gates, l, TAKE.frames);
    } else {
      this.liveTrack = { area, line, upTo: -1, gates, fromFrame, lane: l };
    }

    li.append(lab, track);
    if (l.notes.length) li.append(el('p', 'lane-notes', l.notes.join(' ')));
    if (l.key > 0) {
      const actions = el('div', 'lane-act');
      const del = el('button', 'btn btn-quiet btn-small', 'Delete');
      del.type = 'button';
      del.dataset.act = 'delete';
      del.dataset.id = String(l.id);
      del.setAttribute('aria-label', `Delete ${l.label}`);
      actions.append(del);
      li.append(actions);
    }
    return li;
  }

  /** Lit stretches as hatched red (labelled in the notes); gaps (no frames arrived) in grey. */
  private drawStretches(into: HTMLElement, l: LaneView, upTo: number): void {
    const take = { reasons: l.reasons } as Parameters<typeof stretches>[0];
    const parts = stretches(take).filter((s) => s.fromS * TAKE.fps < upTo).map((s) => {
      const span = el('span', s.reason === REASON.gap ? 'gap' : 'gate');
      const to = Math.min(s.toS, upTo / TAKE.fps);
      span.style.left = pct(s.fromS);
      span.style.width = pct(to - s.fromS);
      return span;
    });
    into.replaceChildren(...parts);
  }
}

