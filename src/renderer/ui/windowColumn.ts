// The window column: the camera block, consent, what is kept, and the take log.
import type { ChestSample, PreviewFrame } from '../../shared/ipc';
import { REASON, TAKE } from '../take/take';
import { byId, el, setAttr, setText, show } from './dom';
import type { ViewModel } from './viewModel';

export interface ColumnUi { deleteArmed: number | null }

const NUMS_SHOWN = 120;
const NUMS_PER_ROW = 5;

export class WindowColumn {
  private readonly cam = byId('cam');
  private readonly camTitle = byId('cam-title');
  private readonly camLine = byId('cam-line');
  private readonly previewFig = byId('preview-fig');
  private readonly canvas = byId<HTMLCanvasElement>('preview');
  private readonly sdk = byId('sdk');
  private readonly sdkText = byId('sdk-text');
  private readonly trace = byId('trace');
  private readonly traceLine = byId<SVGPathElement>('trace-line');
  private readonly traceCap = byId('trace-cap');
  private readonly camStop = byId('cam-stop');
  private readonly stopBtn = byId('stop');
  private readonly stopNote = byId('stop-note');
  private readonly camStart = byId('cam-start');
  private readonly record = byId<HTMLButtonElement>('record');
  private readonly sample = byId<HTMLButtonElement>('sample');
  private readonly recordWhy = byId('record-why');
  private readonly consent = byId('consent');
  private readonly consentClose = byId('consent-close');
  private readonly kept = byId('kept');
  private readonly keptTitle = byId('kept-title');
  private readonly consentOpen = byId<HTMLButtonElement>('consent-open');
  private readonly keptEmpty = byId('kept-empty');
  private readonly keptFacts = byId('kept-facts');
  private readonly kCount = byId('k-count');
  private readonly kTotal = byId('k-total');
  private readonly kLit = byId('k-lit');
  private readonly kIns = byId('k-ins');
  private readonly numbers = byId('numbers');
  private readonly nums = byId('nums');
  private readonly numsFig = this.nums.parentElement as HTMLElement; // the flexible figure: nums + caption
  private readonly numsCap = byId('nums-cap');
  private readonly log = byId('log');
  private readonly logBody = byId('log-body');
  private readonly deleteWrap = byId('delete-all-wrap');
  private readonly deleteAll = byId<HTMLButtonElement>('delete-all');
  private lastPreview: PreviewFrame | null = null;
  private lastTraceT = -1;
  private lastNums: Float32Array | null = null;
  private lastNumsReasons = '';
  private lastLog = '';
  private readonly numsFit = new ResizeObserver(() => this.fitNums());

  constructor() {
    this.numsFit.observe(this.numsFig);
    this.numsFit.observe(this.numsCap);
  }

  /** Show the number window in whole rows (at most 8); under 2 rows it hides and the caption stays. */
  private fitNums(): void {
    const cs = getComputedStyle(this.nums);
    const first = this.nums.firstElementChild as HTMLElement | null;
    const row = first?.offsetHeight || parseFloat(cs.lineHeight) || 19;
    const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const gap = parseFloat(getComputedStyle(this.numsFig).rowGap) || 0;
    const room = this.numsFig.clientHeight - this.numsCap.offsetHeight - gap - pad;
    const rows = Math.min(8, Math.floor(room / row));
    setAttr(this.nums, 'data-fit', rows < 2 ? 'none' : String(rows));
    this.nums.style.height = rows < 2 ? '' : `${rows * row + pad}px`;
  }

  render(vm: ViewModel, ui: ColumnUi): void {
    const live = vm.mode === 'live' || vm.mode === 'sample-run';
    setAttr(this.cam, 'data-on', String(vm.camera.on));
    setText(this.camTitle, vm.camera.title);
    setText(this.camLine, vm.camera.line);

    show(this.previewFig, !!vm.camera.preview);
    if (vm.camera.preview && vm.camera.preview !== this.lastPreview) this.drawPreview(vm.camera.preview);
    this.lastPreview = vm.camera.preview;

    show(this.sdk, !!vm.camera.hint);
    if (vm.camera.hint) setText(this.sdkText, vm.camera.hint);

    // Under 1 s of data the line is a stub jammed at the right edge: wait for a readable trace.
    const trace = vm.trace && vm.trace.length > 1 && vm.trace[vm.trace.length - 1].tMs - vm.trace[0].tMs >= 1000 ? vm.trace : null;
    show(this.trace, !!trace && (vm.phase === 'performing' || vm.phase === 'countdown' || vm.phase === 'calibrating'));
    if (trace) this.drawTrace(trace);
    setText(this.traceCap, vm.mode === 'sample-run'
      ? 'Chest trace from the sample, 30 a second'
      : 'Chest trace from SmartSpectra, 30 a second');

    show(this.camStop, live);
    if (vm.mode === 'sample-run') {
      setText(this.stopBtn.firstChild!, 'Stop the sample ');
      setText(this.stopNote, 'Stop keeps nothing.');
    } else {
      setText(this.stopBtn.firstChild!, 'Stop and turn off ');
      setText(this.stopNote, 'Stop keeps nothing. Turns itself off 34\u00a0s after SmartSpectra starts reading.');
    }
    show(this.camStart, !live && vm.screen !== 'consent');
    this.record.disabled = !vm.record.ok;
    this.sample.disabled = !vm.sample.ok;
    setText(this.recordWhy, vm.record.ok ? '' : vm.record.why);
    show(this.recordWhy, !vm.record.ok);

    show(this.consent, vm.screen === 'consent');
    show(this.consentClose, vm.consent !== 'unasked');

    show(this.kept, live);
    setText(this.keptTitle, vm.mode === 'sample-run' ? 'Sample so far' : 'Kept so far');
    this.consentOpen.disabled = !vm.infoAllowed;
    if (vm.kept) {
      const started = vm.phase === 'performing' || vm.kept.written > 0;
      show(this.keptEmpty, !started);
      show(this.keptFacts, started);
      setText(this.kCount, String(vm.kept.written));
      setText(this.kTotal, String(vm.kept.total));
      setText(this.keptEmpty, `Nothing yet. After calibration and the count-in, only the wind is kept: ${vm.kept.total} numbers.`);
      setText(this.kLit, `${Math.round(vm.kept.lightShare * 100)}%`);
      setText(this.kIns, String(vm.kept.insights));
    }

    show(this.numbers, !live && vm.screen !== 'consent');
    setAttr(this.numbers, 'data-takes', String(vm.log.length));
    this.renderNumbers(vm);
    this.renderLog(vm);
    show(this.deleteWrap, vm.log.length > 0);
    setText(this.deleteAll, ui.deleteArmed !== null
      ? `Press again to delete ${vm.log.length} ${vm.log.length === 1 ? 'take' : 'takes'}`
      : 'Delete all takes');
    setAttr(this.deleteAll, 'data-armed', String(ui.deleteArmed !== null));
  }

  private drawPreview(p: PreviewFrame): void {
    this.canvas.width = p.w;
    this.canvas.height = p.h;
    const ctx = this.canvas.getContext('2d');
    ctx?.putImageData(new ImageData(new Uint8ClampedArray(p.rgba), p.w, p.h), 0, 0);
  }

  private drawTrace(trace: ChestSample[]): void {
    const last = trace[trace.length - 1].tMs;
    if (last === this.lastTraceT) return;
    this.lastTraceT = last;
    let lo = Infinity, hi = -Infinity;
    for (const s of trace) { lo = Math.min(lo, s.chest); hi = Math.max(hi, s.chest); }
    const span = hi - lo || 1;
    // The last 10 s, or all of it while there is less: the line always starts at the left edge.
    const t0 = Math.max(trace[0].tMs, last - 10_000);
    const width = Math.max(1, last - t0);
    let d = '';
    for (let i = 0; i < trace.length; i++) {
      const s = trace[i];
      if (s.tMs < t0) continue;
      d += `${d ? 'L' : 'M'}${(((s.tMs - t0) / width) * 300).toFixed(1)},${(56 - ((s.chest - lo) / span) * 52).toFixed(1)}`;
    }
    this.traceLine.setAttribute('d', d);
  }

  private renderNumbers(vm: ViewModel): void {
    const n = vm.numbers;
    if (!n) {
      if (this.lastNums) this.nums.replaceChildren();
      this.lastNums = null;
      show(this.nums, false);
      setText(this.numsCap, 'Nothing is kept. No video, no audio, no wind.');
      return;
    }
    show(this.nums, true);
    const key = Array.from(n.reasons.subarray(0, NUMS_SHOWN)).join('');
    if (n.values !== this.lastNums || key !== this.lastNumsReasons) {
      this.lastNums = n.values;
      this.lastNumsReasons = key;
      const rows: HTMLElement[] = [];
      for (let r = 0; r < NUMS_SHOWN / NUMS_PER_ROW; r++) {
        const row = el('span', 'nums-row');
        for (let c = 0; c < NUMS_PER_ROW; c++) {
          const i = r * NUMS_PER_ROW + c;
          const reason = n.reasons[i];
          row.append(el('span', reason >= REASON.still && reason <= REASON.noSignal ? 'lit' : reason === REASON.gap ? 'gap' : '', n.values[i].toFixed(3)));
        }
        rows.push(row);
      }
      this.nums.replaceChildren(...rows);
      this.fitNums();
    }
    setText(this.numsCap, n.litS > 0
      ? `${n.label}: ${TAKE.frames} wind values and the ${n.litS.toFixed(1)} s the light was on. In memory only.`
      : `${n.label}: ${TAKE.frames} wind values. The light never came on. In memory only.`);
  }

  private renderLog(vm: ViewModel): void {
    const key = JSON.stringify(vm.log);
    if (key === this.lastLog) return;
    this.lastLog = key;
    show(this.log, vm.log.length > 0);
    this.logBody.replaceChildren(...vm.log.map((r) => {
      const tr = el('tr');
      tr.append(el('td', '', r.label), el('td', '', r.calibration), el('td', 'r mono', `${r.lightPct}%`), el('td', 'r mono', String(r.insights)));
      return tr;
    }));
  }
}
