/* Quiet on Set, concept B: the Foley desk.
   Every envelope, red stretch, boat position, sail, streak and log note below is computed
   from design/data/takes.json. The only hand-written numbers are the brief's facts. */
(async function () {
  'use strict';
  const qs = new URLSearchParams(location.search);
  const STATES = ['consent', 'framing', 'take', 'edit'];
  const STATE = STATES.includes(qs.get('state')) ? qs.get('state') : 'consent';
  const STILL = qs.get('still') === '1';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  document.body.dataset.state = STATE;

  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs, parent) => {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  };
  const html = (tag, cls, parent, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    if (parent) parent.appendChild(el);
    return el;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const pct = (x) => `${Math.round(x * 100)}%`;

  let toastTimer = 0;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.dataset.on = 'true';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.dataset.on = 'false'; }, 2600);
  }

  let D;
  try {
    D = await (await fetch('../../data/takes.json')).json();
  } catch (e) {
    toast('Could not load the take data');
    return;
  }

  const FPS = D.fps;
  const DUR = D.durationS;
  const N = Math.round(FPS * DUR);
  const CAL_S = D.flow.calibrateMs / 1000;
  const STOP_S = D.flow.hardStopS;
  const REASON = { validation: 'Too much movement', still: "Hold still, don't talk" };
  const CUES = D.cues;
  const SAIL = CUES.find((c) => c.id === 'sail');
  const PUNCH = { s: SAIL.atS - 2, e: SAIL.atS + 2 };

  function analyse(t) {
    const runs = [];
    let s = -1;
    for (let i = 0; i <= N; i++) {
      const g = i < N && t.gated[i] === 1;
      if (g && s < 0) s = i;
      if (!g && s >= 0) { runs.push({ s: s / FPS, e: i / FPS, reason: t.gateReason[s] }); s = -1; }
    }
    let peak = 0, pi = 0, c = 0;
    const cum = new Float32Array(N);
    t.wind.forEach((w, i) => { if (w > peak) { peak = w; pi = i; } c += w / FPS; cum[i] = c; });
    return Object.assign({}, t, { runs, peak, peakT: pi / FPS, cum });
  }
  const T1 = analyse(D.takes[0]);
  const T2 = analyse(D.takes[1]);
  const LIVE = analyse(D.liveTake);
  const TAKES = [T1, T2];
  const frameOf = (t) => clamp(Math.floor(t * FPS), 0, N - 1);

  /* ---------- per-state setup ---------- */
  const CFG = {
    consent: { t0: 0, cam: false, lanes: [{ kind: 'empty' }], tag: 'No wind', ab: false, abWhy: 'needs two takes', show: ['recBtn'] },
    framing: { t0: 0, cam: true, lanes: [{ kind: 'thin', take: T1, n: 1 }, { kind: 'thin', take: T2, n: 2 }, { kind: 'waiting', n: 3 }], tag: 'Standby', ab: false, abWhy: 'after this take', show: ['stopBtn'] },
    take: { t0: 12.5, cam: true, lanes: [{ kind: 'thin', take: T1, n: 1 }, { kind: 'thin', take: T2, n: 2 }, { kind: 'rec', take: LIVE, n: 3 }], tag: 'Take 3 · live', drive: LIVE, light: true, ab: false, abWhy: 'after this take', show: ['stopBtn'] },
    edit: { t0: SAIL.atS, cam: false, lanes: [{ kind: 'full', take: T1, key: 'A', idx: 0 }, { kind: 'full', take: T2, key: 'B', idx: 1 }], ab: true, show: ['playBtn', 'recBtn'] },
  };
  const cfg = CFG[STATE];

  let sel = 1, prevSel = 1, flipAt = -1e9;
  let drive = cfg.drive || null;
  let sampleMode = false;
  let camOn = cfg.cam;
  let t = cfg.t0;
  let playing = !STILL && !reduced.matches && STATE !== 'framing';

  /* ---------- camera pill ---------- */
  function setCam(on) {
    camOn = on;
    $('cam').dataset.on = String(on);
    $('camText').textContent = on ? 'Camera on' : 'Camera off';
    $('camSub').textContent = on ? `off by itself by ${STOP_S} s · Esc` : 'turns on with Record';
  }
  setCam(camOn);

  /* ---------- transport ---------- */
  if (STATE === 'framing') $('stopLabel').textContent = 'Stop';
  ['stopBtn', 'playBtn', 'recBtn', 'sampleBtn2'].forEach((id) => { $(id).hidden = !cfg.show.includes(id); });
  $('playLabel').textContent = playing ? 'Pause' : 'Play';
    $('playIcon').setAttribute('d', playing ? 'M4 3h3v10H4zM9 3h3v10H9z' : 'M4.5 3v10l8.5-5z');

  /* ---------- shared hatch pattern ---------- */
  const defs = svgEl('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' }, document.body);
  const pat = svgEl('pattern', { id: 'hatch', patternUnits: 'userSpaceOnUse', width: 7, height: 7, patternTransform: 'rotate(45)' }, svgEl('defs', {}, defs));
  svgEl('rect', { width: 2.6, height: 7, fill: '#ff5f57', 'fill-opacity': 0.6 }, pat);

  /* ---------- cue sheet ---------- */
  const sheet = $('sheet');
  const rowH = ['26px', '50px'];
  const laneRefs = [];

  const place = (el, col, row) => { el.style.gridColumn = col; el.style.gridRow = row; sheet.appendChild(el); return el; };

  // ruler
  place(html('div', 'cell-head ruler-head mono', null, 'Time, s'), '1', '1');
  const ruler = place(html('div', 'cell-track ruler'), '2', '1');
  for (let s = 0; s <= DUR; s++) {
    const tk = html('i', 'tick' + (s % 2 === 0 ? ' major' : ''), ruler);
    tk.style.left = `calc(${(s / DUR) * 100}% - ${s === DUR ? 1 : 0}px)`;
    if (s % 2 === 0) {
      const l = html('span', 'tl mono' + (s === 0 ? ' first' : s === DUR ? ' last' : ''), ruler, String(s));
      l.style.left = `${(s / DUR) * 100}%`;
    }
  }

  // cues
  const ch = place(html('div', 'cell-head cues-head'), '1', '2');
  html('span', null, ch, 'Cues');
  html('span', 'mono', ch, `${CUES.length} on picture`);
  const cueTrack = place(html('div', 'cell-track'), '2', '2');
  CUES.forEach((c, i) => {
    const num = String(i + 1).padStart(2, '0');
    if (c.atS != null) {
      const el = html('div', 'cue', cueTrack);
      el.style.left = `${(c.atS / DUR) * 100}%`;
      const cn = html('span', 'cn mono', el); html('span', 'cnum', cn, `${num} · `); cn.appendChild(document.createTextNode(c.atS.toFixed(1)));
      html('span', 'cl', el, c.label);
    } else {
      const bed = html('div', 'cue-range-bed', cueTrack);
      bed.style.left = `${(c.fromS / DUR) * 100}%`;
      bed.style.right = `${(1 - c.toS / DUR) * 100}%`;
      const el = html('div', 'cue range', cueTrack);
      el.style.right = `${(1 - c.toS / DUR) * 100}%`;
      const cn = html('span', 'cn mono', el); html('span', 'cnum', cn, `${num} · `); cn.appendChild(document.createTextNode(`${c.fromS}–${c.toS}`));
      html('span', 'cl', el, c.label);
    }
  });

  // lanes
  function envPoints(w, upto) {
    let d = '';
    for (let i = 0; i <= upto; i++) d += `${i === 0 ? 'M' : 'L'}${i} ${(100 - (Math.min(w[i], 1.2) / 1.2) * 86 - 2).toFixed(1)}`;
    return d;
  }
  function envArea(w, upto) {
    if (upto < 1) return '';
    return `M0 100${envPoints(w, upto).replace(/^M/, 'L')}L${upto} 100Z`;
  }
  function drawLane(svg, take, upto, look) {
    svg.textContent = '';
    for (let s = 2; s < DUR; s += 2) svgEl('line', { x1: s * FPS, x2: s * FPS, y1: 0, y2: 100, stroke: '#232b3b', 'vector-effect': 'non-scaling-stroke' }, svg);
    if (!take) return;
    const lim = upto / FPS;
    take.runs.forEach((r) => {
      if (r.s >= lim) return;
      const x = r.s * FPS, wdt = (Math.min(r.e, lim) - r.s) * FPS;
      svgEl('rect', { x, y: 0, width: wdt, height: 100, fill: '#ff5f57', 'fill-opacity': 0.14 }, svg);
      svgEl('rect', { x, y: 0, width: wdt, height: 100, fill: 'url(#hatch)', opacity: look === 'thin' ? 0.6 : 0.9 }, svg);
    });
    const fill = svgEl('path', { class: 'env-fill', d: envArea(take.wind, upto) }, svg);
    const line = svgEl('path', { class: 'env-line', d: envPoints(take.wind, upto), fill: 'none', 'stroke-width': look === 'thin' ? 1 : 1.6, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }, svg);
    take.runs.forEach((r) => {
      if (r.s >= lim) return;
      const a = Math.round(r.s * FPS), b = Math.min(Math.round(r.e * FPS), upto);
      let d = '';
      for (let i = a; i <= b && i < N; i++) d += `${i === a ? 'M' : 'L'}${i} ${(100 - (Math.min(take.wind[i], 1.2) / 1.2) * 86 - 2).toFixed(1)}`;
      if (d) svgEl('path', { d, fill: 'none', stroke: '#ff5f57', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }, svg);
      svgEl('rect', { x: r.s * FPS, y: 0, width: (Math.min(r.e, lim) - r.s) * FPS, height: 5, fill: '#ff5f57' }, svg);
    });
    paintLane(fill, line, look);
  }
  function paintLane(fill, line, look) {
    const on = look === 'active' || look === 'rec';
    fill.setAttribute('fill', on ? '#5ab9fc' : '#8d99ad');
    fill.setAttribute('fill-opacity', on ? 0.3 : look === 'thin' ? 0.12 : 0.16);
    line.setAttribute('stroke', on ? '#5ab9fc' : '#8d99ad');
    line.setAttribute('stroke-opacity', on ? 1 : 0.75);
  }
  function litLabel(take, share) {
    const s = html('span', 'ls mono');
    if (share > 0) html('i', 'sw', s).setAttribute('aria-hidden', 'true');
    s.appendChild(document.createTextNode(`light on ${pct(share)}`));
    return s;
  }

  cfg.lanes.forEach((ln, i) => {
    const row = String(3 + i);
    rowH.push(ln.kind === 'thin' ? 'var(--thin-h)' : 'var(--lane-h)');
    const head = place(html('div', 'cell-head lane-head'), '1', row);
    const track = place(html('div', 'cell-track lane'), '2', row);
    const bed = html('div', 'lane-bed', track);
    const ref = { ln, head, track, bed };
    laneRefs.push(ref);

    if (ln.kind === 'empty') {
      track.classList.add('empty');
      const p = html('p', null, bed, 'No takes yet. Each take becomes a lane of wind here.');
      html('br', null, p);
      html('span', 'mono', p, 'Kept in memory only.');
      const n = html('span', 'ln', head, 'Takes');
      html('span', 'ls mono', head, 'none yet');
      return;
    }
    if (ln.kind === 'waiting') {
      track.classList.add('empty');
      html('p', null, bed, 'This lane is written when the scene starts.');
      const n = html('span', 'ln', head);
      html('span', 'lt', n, String(ln.n));
      n.appendChild(document.createTextNode(`Take ${ln.n}`));
      html('span', 'ls mono', head, 'waiting');
      return;
    }
    const svg = svgEl('svg', { viewBox: `0 0 ${N} 100`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, bed);
    ref.svg = svg;
    if (ln.kind === 'thin') {
      head.classList.add('thin');
      html('span', 'ln', head, `Take ${ln.n}`);
      drawLane(svg, ln.take, N - 1, 'thin');
      return;
    }
    if (ln.kind === 'rec') {
      head.classList.add('rec', 'active');
      const n = html('span', 'ln', head);
      html('span', 'lt', n, String(ln.n));
      n.appendChild(document.createTextNode(`Take ${ln.n}`));
      html('span', 'ls mono', head, 'recording');
      ref.lit = litLabel(ln.take, 0);
      head.appendChild(ref.lit);
      return;
    }
    // full lanes (edit)
    const n = html('span', 'ln', head);
    html('span', 'lt', n, ln.key);
    n.appendChild(document.createTextNode(ln.take.label));
    head.appendChild(litLabel(ln.take, ln.take.gatedShare));
    html('span', 'ls mono', head, `peak ${ln.take.peak.toFixed(2)}`);
    drawLane(svg, ln.take, N - 1, ln.idx === sel ? 'active' : 'idle');
  });
  sheet.style.gridTemplateRows = rowH.join(' ');
  const lastRow = rowH.length + 1;

  // overlays: cue lines and the range bed over the lanes, the punch window, the playhead
  const laneOv = html('div', 'ov');
  place(laneOv, '2', `3 / ${lastRow}`);
  CUES.forEach((c) => {
    if (c.atS != null) { const l = html('i', 'cue-line', laneOv); l.style.left = `${(c.atS / DUR) * 100}%`; }
  });
  let punchEl = null;
  function placePunch() {
    if (!punchEl) return;
    punchEl.style.gridRow = String(3 + sel);
    $('punchD').textContent = `${PUNCH.s.toFixed(1)}–${PUNCH.e.toFixed(1)} s · ${TAKES[sel].label}`;
  }
  if (STATE === 'edit') {
    // on the cue: a bracket under Sail fills with its label, and the window on the active lane
    const pc = html('div', 'punch-cue', cueTrack);
    pc.style.left = `${(PUNCH.s / DUR) * 100}%`;
    pc.style.width = `${((PUNCH.e - PUNCH.s) / DUR) * 100}%`;
    const lb = html('span', 'pc-l mono', pc);
    html('span', null, lb, 'Punch-in');
    html('span', null, lb, `${PUNCH.s.toFixed(1)}–${PUNCH.e.toFixed(1)}`);
    const ov = html('div', 'ov');
    punchEl = place(ov, '2', '4');
    const w = html('div', 'punch-win', ov);
    w.style.left = `${(PUNCH.s / DUR) * 100}%`;
    w.style.width = `${((PUNCH.e - PUNCH.s) / DUR) * 100}%`;
    placePunch();
  }
  const phOv = place(html('div', 'ov'), '2', `1 / ${lastRow}`);
  const playhead = html('i', 'playhead', phOv);

  /* ---------- notes: edit log ---------- */
  function calText(c) { return `Calibrated ${CAL_S}\u00a0s, ${c.confident ? 'confident' : 'low confidence'}`; }
  function runText(take) {
    if (!take.runs.length) return 'Light never on.';
    return 'Light on ' + take.runs.map((r) => `${r.s.toFixed(1)}–${r.e.toFixed(1)}\u00a0s (${REASON[r.reason] || r.reason})`).join(', ') + '.';
  }
  function buildLog() {
    const body = $('logBody');
    body.textContent = '';
    const notes = $('logNotes');
    notes.textContent = '';
    TAKES.forEach((tk, i) => {
      const tr = html('tr', i === sel ? 'active' : '', body);
      const td = html('td', null, tr);
      html('span', 'lt', td, i === 0 ? 'A' : 'B');
      td.appendChild(document.createTextNode(tk.label));
      html('td', null, tr, pct(tk.gatedShare));
      html('td', null, tr, tk.peak.toFixed(2));
      html('td', null, tr, '0');
      const nt = html('div', 'log-note' + (i === sel ? ' active' : ''), notes);
      html('span', 'lt-s', nt, i === 0 ? 'A' : 'B');
      const p = html('p', null, nt);
      p.appendChild(document.createTextNode(`${calText(tk.calibration)}. Most wind at ${tk.peakT.toFixed(1)}\u00a0s. `));
      if (tk.runs.length) html('span', 'q', p, runText(tk));
      else p.appendChild(document.createTextNode(runText(tk)));
    });
    $('keepBtn').textContent = `Keep ${TAKES[sel].label}`;
    $('delBtn').textContent = `Delete ${TAKES[sel].label}`;
  }
  if (STATE === 'edit') buildLog();

  /* ---------- A/B keys ---------- */
  const keys = [$('keyA'), $('keyB')];
  function updateAB() {
    keys.forEach((k, i) => {
      k.setAttribute('aria-checked', String(cfg.ab && i === sel));
      k.tabIndex = cfg.ab ? (i === sel ? 0 : -1) : -1;
      if (!cfg.ab) k.setAttribute('aria-disabled', 'true');
    });
    $('abWhy').textContent = cfg.ab ? 'keys A and B' : cfg.abWhy;
    if (!cfg.ab) $('abGroup').setAttribute('aria-describedby', 'abWhy');
    if (STATE === 'edit') {
      laneRefs.forEach((r) => {
        if (!r.svg) return;
        const on = r.ln.idx === sel;
        r.head.classList.toggle('active', on);
        paintLane(r.svg.querySelector('.env-fill'), r.svg.querySelector('.env-line'), on ? 'active' : 'idle');
      });
      $('monTag').textContent = `${TAKES[sel].label} · ${sel === 0 ? 'A' : 'B'}`;
      buildLog();
      placePunch();
    }
  }
  function flip(i) {
    if (!cfg.ab || i === sel) return;
    prevSel = sel;
    sel = i;
    flipAt = performance.now();
    updateAB();
    const sp = html('i', 'splice', laneOv);
    sp.style.left = `${(t / DUR) * 100}%`;
    html('span', null, sp, `→ ${i === 0 ? 'A' : 'B'}`);
    sp.style.opacity = '1';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      sp.style.transition = 'opacity 2s ease';
      sp.style.opacity = '0';
    }));
    setTimeout(() => sp.remove(), 2200);
  }
  keys.forEach((k, i) => {
    k.addEventListener('click', () => (cfg.ab ? flip(i) : toast(`A/B ${cfg.abWhy}`)));
    k.addEventListener('keydown', (e) => {
      if (!cfg.ab) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        flip(1 - sel);
        keys[sel].focus();
      }
    });
  });
  updateAB();

  /* ---------- monitor tag ---------- */
  const monTag = $('monTag');
  if (STATE !== 'edit') monTag.textContent = cfg.tag;
  if (STATE === 'take') monTag.classList.add('live');

  /* ---------- scene ---------- */
  const rnd = (() => { let a = 20261219; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })();
  const HZ = 232;
  const ripples = [];
  const rg = $('ripples');
  for (let k = 0; k < 30; k++) {
    const y = HZ + 6 + 180 * Math.pow(k / 29, 1.55);
    const p = (y - HZ) / 188;
    const count = 4 + Math.floor(rnd() * 4);
    for (let j = 0; j < count; j++) {
      const x = rnd() * 1000;
      const len = 6 + (10 + 46 * p) * (0.4 + rnd() * 0.6);
      const el = svgEl('path', { 'stroke-width': (0.8 + 1.8 * p).toFixed(2) }, rg);
      ripples.push({ el, x, y, len, p, ph: rnd() * 6.28 });
    }
  }
  const glitter = [];
  for (let y = HZ + 4; y < HZ + 78; y += 5) {
    const k = (y - HZ) / 78;
    const el = svgEl('rect', { y, height: 1.6, rx: 0.8 }, $('glitter'));
    glitter.push({ el, w: (52 * (1 - k) + 8) * (0.6 + rnd() * 0.4), ph: rnd() * 6.28, k });
  }
  const streaks = [];
  for (let k = 0; k < 22; k++) {
    const y = HZ + 14 + 170 * Math.pow(rnd(), 0.9);
    const p = (y - HZ) / 188;
    const el = svgEl('path', { 'stroke-width': (1 + 1.8 * p).toFixed(2) }, $('streaks'));
    streaks.push({ el, x0: rnd() * 1120, y, p });
  }
  const bellRings = [0, 1, 2].map(() => svgEl('path', { 'stroke-width': 2 }, $('bellRings')));
  const wake = [0, 1].map((i) => svgEl('path', { 'stroke-width': 2 - i * 0.6 }, $('wake')));

  const boat = $('boat');
  const refl = $('boatReflectUse');
  const sail = $('sail');
  const seam = $('sailSeam');
  const pennant = $('pennant');
  const BOAT0 = { x: 376, y: 334 }, BOAT1 = { x: 708, y: 252 };
  const CUM_FULL = 6.5;

  function sceneWind(tt, now) {
    if (sampleMode) { const f = frameOf(tt); return { w: T1.wind[f], cum: T1.cum[f] }; }
    if (STATE === 'edit') {
      const f = frameOf(tt);
      const k = clamp((now - flipAt) / 160, 0, 1);
      const a = TAKES[prevSel], b = TAKES[sel];
      return { w: lerp(a.wind[f], b.wind[f], k), cum: lerp(a.cum[f], b.cum[f], k) };
    }
    if (drive) { const f = frameOf(tt); return { w: drive.wind[f], cum: drive.cum[f] }; }
    return { w: 0, cum: 0 };
  }

  function drawScene(tt, now, wall) {
    const { w, cum } = sceneWind(tt, now);
    const wn = clamp(w / 0.9, 0, 1);
    const ws = wn * wn * (3 - 2 * wn);
    const bobT = STILL || reduced.matches ? tt : wall;

    // boat travels by the running sum of the wind
    const prog = clamp(cum / CUM_FULL, 0, 1);
    const pe = 1 - Math.pow(1 - prog, 1.3);
    const bx = lerp(BOAT0.x, BOAT1.x, pe);
    const by = lerp(BOAT0.y, BOAT1.y, pe);
    const sc = lerp(1.22, 0.5, pe);
    const bob = Math.sin(bobT * 2.17) * 1.3 * sc;
    const heel = ws * 4 + Math.sin(bobT * 1.3) * 0.6;
    boat.setAttribute('transform', `translate(${bx.toFixed(1)} ${(by + bob).toFixed(1)}) scale(${sc.toFixed(3)}) rotate(${heel.toFixed(2)})`);
    refl.setAttribute('transform', `translate(${bx.toFixed(1)} ${(by + 1).toFixed(1)}) scale(${sc.toFixed(3)} ${(-sc * 0.78).toFixed(3)}) rotate(${heel.toFixed(2)})`);

    // sail belly and pennant
    const P = (a, b) => `${lerp(a[0], b[0], ws).toFixed(1)} ${lerp(a[1], b[1], ws).toFixed(1)}`;
    const cl = P([7, -66], [46, -68]);
    sail.setAttribute('d', `M0 -108C${P([5, -100], [34, -105])} ${P([8, -80], [60, -88])} ${cl}Q${P([3, -64], [22, -60])} 0 -64Z`);
    seam.setAttribute('d', `M0 -108Q${P([4, -88], [30, -94])} ${cl}`);
    const flutter = STILL || reduced.matches ? 0 : Math.sin(wall * 9) * 1.6 * ws;
    const tipX = lerp(4, 30, ws), tipY = lerp(-100, -113, ws) + flutter;
    pennant.setAttribute('d', `M0 -114L${tipX.toFixed(1)} ${tipY.toFixed(1)}L0 -106Z`);

    // wake behind the boat
    wake.forEach((p, i) => {
      const L = (18 + 36 * ws) * (1 - i * 0.35);
      p.setAttribute('d', `M-46 ${2 + i * 5}q${(-L / 2).toFixed(1)} 2 ${(-L).toFixed(1)} ${(3 + i * 2)}`);
      p.setAttribute('opacity', (ws * 0.8).toFixed(2));
    });

    // streaks travel with the integrated wind
    const air = cum * 90 + tt * 10 + (STILL || reduced.matches ? 0 : wall * 6);
    streaks.forEach((s) => {
      const len = (16 + 64 * s.p) * (0.35 + 0.9 * ws);
      const x = ((s.x0 + air * (0.6 + 1.4 * s.p)) % 1120) - 60;
      s.el.setAttribute('d', `M${x.toFixed(1)} ${s.y.toFixed(1)}q${(len / 2).toFixed(1)} ${(-(1.5 + 3 * s.p)).toFixed(1)} ${len.toFixed(1)} 0`);
      s.el.setAttribute('opacity', (clamp(wn * 1.25, 0, 1) * (0.45 + 0.55 * s.p)).toFixed(2));
    });

    // ripples: chop rises with the wind, settles with it
    const chop = 0.45 + 0.55 * ws;
    const sway = STILL || reduced.matches ? tt * 0.4 : wall * 0.5;
    ripples.forEach((r) => {
      const len = r.len * (0.7 + 0.5 * ws);
      const x = r.x + Math.sin(sway + r.ph) * (4 + 6 * r.p);
      r.el.setAttribute('d', `M${x.toFixed(1)} ${r.y.toFixed(1)}h${len.toFixed(1)}`);
      r.el.setAttribute('opacity', ((0.22 + 0.4 * r.p) * chop).toFixed(2));
    });
    glitter.forEach((g) => {
      const wd = g.w * (0.75 + 0.25 * Math.sin(sway * 3 + g.ph));
      g.el.setAttribute('x', (736 - wd / 2).toFixed(1));
      g.el.setAttribute('width', wd.toFixed(1));
      g.el.setAttribute('opacity', (0.75 - g.k * 0.5).toFixed(2));
    });

    // the buoy bell rings at its cue
    const bell = CUES.find((c) => c.id === 'bell').atS;
    const k = (tt - bell) / 1.8;
    bellRings.forEach((p, i) => {
      if (k < 0 || k >= 1) { p.setAttribute('opacity', 0); return; }
      const r = 16 + k * 44 + i * 11;
      const a = 0.85, cx = 652, cy = 316;
      const dx = r * Math.cos(a), dy = r * Math.sin(a);
      p.setAttribute('d', `M${cx - dx} ${cy - dy}A${r} ${r} 0 0 0 ${cx - dx} ${cy + dy}M${cx + dx} ${cy - dy}A${r} ${r} 0 0 1 ${cx + dx} ${cy + dy}`);
      p.setAttribute('opacity', ((1 - k) * (0.9 - i * 0.2)).toFixed(2));
    });

    $('windVal').textContent = w.toFixed(2);
    $('windBar').style.transform = `scaleX(${clamp(w / 1.2, 0, 1).toFixed(3)})`;
    return w;
  }

  /* ---------- take state: trace, meter, light ---------- */
  const meter = $('meter');
  const segs = [];
  for (let i = 0; i < 24; i++) segs.push(html('i', null, meter));
  const traceSvg = $('trace');
  function drawTrace(tt) {
    traceSvg.textContent = '';
    for (let y = 20; y < 80; y += 20) svgEl('line', { x1: 0, x2: 300, y1: y, y2: y, stroke: '#232b3b', 'vector-effect': 'non-scaling-stroke' }, traceSvg);
    const to = Math.max(tt, 8), from = to - 8;
    const pts = LIVE.chest.filter((p) => p[0] >= from && p[0] <= tt);
    $('traceFrom').textContent = `${from.toFixed(1)} s`;
    $('traceTo').textContent = `${to.toFixed(1)} s`;
    if (pts.length < 2) return;
    const vals = pts.map((p) => p[1]).sort((a, b) => a - b);
    const lo = vals[Math.floor(vals.length * 0.04)], hi = vals[Math.ceil(vals.length * 0.96) - 1];
    const span = hi - lo || 1;
    let d = '', dq = '', prevG = null;
    pts.forEach((p, i) => {
      const x = ((p[0] - from) / 8) * 300;
      const y = 74 - clamp((p[1] - lo) / span, 0, 1) * 68;
      const g = LIVE.gated[frameOf(p[0])] === 1;
      d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      if (g) dq += `${prevG ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      prevG = g;
    });
    svgEl('path', { d, fill: 'none', stroke: '#5ab9fc', 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }, traceSvg);
    if (dq) svgEl('path', { d: dq, fill: 'none', stroke: '#ff5f57', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }, traceSvg);
  }
  let lastLit = null, lastFrame = -1;
  function updateTake(tt, w) {
    const f = frameOf(tt);
    const lit = LIVE.gated[f] === 1;
    const reason = REASON[LIVE.gateReason[f]] || '';
    if (lit !== lastLit) {
      $('light').dataset.lit = String(lit);
      $('fadeChip').dataset.on = String(lit);
      $('reasonCard').dataset.lit = String(lit);
      $('takeTitle').textContent = lit ? 'The light is on, the wind fades' : 'Breathe out, silently, to raise the wind';
      const mn = $('meterNote');
      mn.textContent = lit ? 'Gate closed · reopens 1.5 s after the problem clears' : 'Gate open · the wind follows each exhale';
      mn.classList.toggle('closed', lit);
      lastLit = lit;
    }
    $('lightReason').textContent = lit ? reason : 'Light off';
    $('reasonText').textContent = lit ? reason : 'Light off';
    if (f !== lastFrame) {
      let g = 0;
      for (let i = 0; i <= f; i++) g += LIVE.gated[i];
      const share = g / (f + 1);
      $('litShare').textContent = pct(share);
      const recRef = laneRefs.find((r) => r.ln.kind === 'rec');
      drawLane(recRef.svg, LIVE, f, 'rec');
      const fresh = litLabel(LIVE, share);
      recRef.head.replaceChild(fresh, recRef.lit);
      recRef.lit = fresh;
      $('takeSceneT').textContent = tt.toFixed(1);
      drawTrace(tt);
      lastFrame = f;
    }
    $('meterVal').textContent = w.toFixed(2);
    const n = Math.round(clamp(w / 1.2, 0, 1) * 24);
    segs.forEach((s, i) => { s.className = i < n ? 'on' : ''; });
  }

  /* ---------- frame ---------- */
  function render(now) {
    const wall = now / 1000;
    const w = drawScene(t, now, wall);
    playhead.style.left = `${(t / DUR) * 100}%`;
    const f = frameOf(t);
    $('counter').textContent = t.toFixed(2).padStart(5, '0');
    $('timecode').textContent = `${t.toFixed(2).padStart(5, '0')} s · fr ${String(STATE === 'framing' ? 0 : f).padStart(3, '0')}`;
    if (STATE === 'take' && camOn) updateTake(t, w);
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (playing) { t += dt; if (t >= DUR) t -= DUR; }
    render(now);
    requestAnimationFrame(loop);
  }
  render(performance.now());
  if (!STILL && !reduced.matches) requestAnimationFrame(loop);
  reduced.addEventListener('change', () => location.reload());

  /* ---------- actions ---------- */
  const go = (state) => { qs.set('state', state); location.search = qs.toString(); };
  function stopTake() {
    if (!camOn) return;
    setCam(false);
    playing = false;
    $('light').dataset.lit = 'false';
    $('lightReason').textContent = 'Light off';
    $('fadeChip').dataset.on = 'false';
    toast('Take stopped. Camera off.');
  }
  function togglePlay() {
    if (STATE !== 'edit' || reduced.matches) return;
    playing = !playing;
    $('playLabel').textContent = playing ? 'Pause' : 'Play';
    $('playIcon').setAttribute('d', playing ? 'M4 3h3v10H4zM9 3h3v10H9z' : 'M4.5 3v10l8.5-5z');
  }
  $('stopBtn').addEventListener('click', stopTake);
  $('playBtn').addEventListener('click', togglePlay);
  $('recBtn').addEventListener('click', () => (STATE === 'consent' ? ($('allowBtn').focus(), toast('Allow the camera first')) : go('framing')));
  $('allowBtn').addEventListener('click', () => go('framing'));
  const sample = () => {
    sampleMode = true;
    monTag.textContent = 'PLAYBACK · not a live signal';
    document.querySelector('.mon-line').style.display = 'none';
    if (!STILL && !reduced.matches) { t = 0; playing = true; }
    toast('Sample take: a real recording, not a live signal');
  };
  $('sampleBtn').addEventListener('click', sample);
  $('sampleBtn2').addEventListener('click', sample);
  $('keepBtn').addEventListener('click', () => toast(`${TAKES[sel].label} kept for the final cut`));
  $('delBtn').addEventListener('click', () => toast(`${TAKES[sel].label} would be deleted from memory`));
  $('delAllBtn').addEventListener('click', () => toast('All takes would be deleted from memory'));
  $('punchBtn').addEventListener('click', () => toast(`Punch-in turns the camera on for ${PUNCH.s.toFixed(1)}–${PUNCH.e.toFixed(1)} s`));

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (e.key === 'Escape') { stopTake(); return; }
    if (STATE === 'edit' && (k === 'a' || k === 'b')) { flip(k === 'a' ? 0 : 1); return; }
    if (STATE === 'edit' && e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); togglePlay(); return; }
    if (STATE === 'edit' && k === 'p') { $('punchBtn').click(); return; }
    if (k === 'r' && (STATE === 'edit' || STATE === 'consent')) $('recBtn').click();
  });
})();
