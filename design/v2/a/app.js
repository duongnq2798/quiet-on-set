// Quiet on Set, concept A "The stage". States: ?state=consent|framing|take|edit, ?still=1 freezes.
(function () {
  const D = window.TAKES;
  const FPS = D.fps, DUR = D.durationS, N = DUR * FPS;
  const P = new URLSearchParams(location.search);
  const STATES = ['consent', 'framing', 'take', 'edit'];
  const still = P.get('still') === '1';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const REASON = { validation: 'Too much movement', still: "Hold still, don't talk" };
  const STILL_T = { consent: 0, framing: 0, take: 12.5, edit: 6.0, sample: 6.0 };

  const prep = (t, name) => {
    const cum = new Float32Array(N);
    let c = 0;
    for (let i = 0; i < N; i++) { c += t.wind[i] / FPS; cum[i] = c; }
    const runs = [];
    let s = -1;
    for (let i = 0; i <= N; i++) {
      const g = i < N && t.gated[i];
      if (g && s < 0) s = i;
      if (!g && s >= 0) { runs.push([s, i]); s = -1; }
    }
    return { ...t, cum, runs, name };
  };
  const TAKES = [prep(D.takes[0], 'Take 1'), prep(D.takes[1], 'Take 2')];
  const LIVE = prep(D.liveTake, 'Take 3');
  const cue = Object.fromEntries(D.cues.map((c) => [c.id, c]));

  const app = {
    state: STATES.includes(P.get('state')) ? P.get('state') : 'consent',
    t: 0, clock: 0, ab: 1, stopped: false,
    playing: !still && !reduce,
  };
  app.t = STILL_T[app.state];
  // Optional for screenshots: ?t=<scene seconds> and ?ab=0|1.
  if (P.has('t')) app.t = Math.max(0, Math.min(DUR, parseFloat(P.get('t')) || 0));
  if (P.get('ab') === '0') app.ab = 0;

  const $ = (id) => document.getElementById(id);
  const scene = window.Scene.build($('sceneWrap'));
  const fmt = (s) => s.toFixed(2).padStart(5, '0');
  const pct = (x) => (x * 100).toFixed(1) + '%';
  const X = (s) => (s / DUR) * 100;

  function currentTake() {
    if (app.state === 'take') return LIVE;
    if (app.state === 'edit') return TAKES[app.ab];
    if (app.state === 'sample') return TAKES[0];
    return null;
  }
  const cameraOn = () => (app.state === 'framing' || app.state === 'take') && !app.stopped;

  // ---------- icons ----------
  const icon = {
    camera: '<path d="M4 7.5h3l1.6-2h6.8l1.6 2h3v11H4z"/><circle cx="12" cy="13" r="3.4"/>',
    chip: '<rect x="3.5" y="4.5" width="17" height="11.5" rx="2"/><path d="M8.5 20h7M12 16v4"/>',
    list: '<path d="M9 7h11M9 12h11M9 17h11"/><path d="M4.5 7h.5M4.5 12h.5M4.5 17h.5" stroke-width="2.4"/>',
    globe: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.4 2.4 3.4 5 3.4 8s-1 5.6-3.4 8c-2.4-2.4-3.4-5-3.4-8s1-5.6 3.4-8z"/>',
    nomed: '<circle cx="12" cy="12" r="8"/><path d="M12 8.5v7M8.5 12h7"/><path d="M6.4 17.6 17.6 6.4"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z" fill="currentColor" stroke="none"/>',
    rec: '<circle cx="12" cy="12" r="5.5" fill="currentColor" stroke="none"/>',
    punch: '<path d="M7 5H4v14h3M17 5h3v14h-3"/><path d="M12 9v6"/>',
  };
  const svgI = (n, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icon[n]}</svg>`;

  // ---------- timeline ----------
  function cueRow() {
    let ticks = '';
    for (let s = 0; s <= DUR; s++) {
      const major = s % 2 === 0;
      ticks += `<i class="tick${major ? ' major' : ''}" style="left:${X(s)}%"></i>`;
      if (major) ticks += `<span class="tick-n mono${s === 0 ? ' first' : s === DUR ? ' last' : ''}" style="left:${X(s)}%">${s}</span>`;
    }
    const c = cue;
    return `
      <div class="tl-label tl-label-cues" style="grid-row:1"><span class="lbl">Cue sheet</span></div>
      <div class="cue-track" style="grid-row:1">
        <span class="cue" style="left:${X(c.sail.atS)}%"><b>${c.sail.label}</b><span class="mono">${c.sail.atS.toFixed(1)}</span></span>
        <span class="cue" style="left:${X(c.bell.atS)}%"><b>${c.bell.label}</b><span class="mono">${c.bell.atS.toFixed(1)}</span></span>
        <span class="cue cue-range" style="left:${X(c.calm.fromS)}%;width:${X(c.calm.toS - c.calm.fromS)}%"><b>${c.calm.label}</b></span>
        ${ticks}
      </div>`;
  }

  function laneSVG(take, upto, dim) {
    const yOf = (w) => 94 - (Math.min(w, 1.2) / 1.2) * 84;
    const sx = 600 / (N - 1);
    let area = 'M0 94', line = '';
    for (let i = 0; i <= upto; i++) {
      const x = (i * sx).toFixed(1), y = yOf(take.wind[i]).toFixed(1);
      area += `L${x} ${y}`;
      line += (i ? 'L' : 'M') + `${x} ${y}`;
    }
    area += `L${(upto * sx).toFixed(1)} 94Z`;
    let gated = '';
    for (const [a, b] of take.runs) {
      if (a > upto) continue;
      const e = Math.min(b, upto + 1);
      const x = a * sx, w = Math.max((e - a) * sx, 1.5);
      gated += `<rect class="g-wash" x="${x.toFixed(1)}" y="0" width="${w.toFixed(1)}" height="100"/><rect class="g-bar" x="${x.toFixed(1)}" y="93" width="${w.toFixed(1)}" height="7"/>`;
    }
    const rest = upto < N - 1 ? `<path class="lane-rest" d="M${(upto * sx).toFixed(1)} 94H600"/>` : '';
    const cx = (s) => ((s / DUR) * 600).toFixed(1);
    return `<svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden="true">
      <rect class="calm-band" x="${cx(cue.calm.fromS)}" y="0" width="${cx(cue.calm.toS - cue.calm.fromS)}" height="100"/>
      <path class="cue-line" d="M${cx(cue.sail.atS)} 0V100M${cx(cue.bell.atS)} 0V100"/>
      ${gated}
      <path class="w-area${dim ? ' dim' : ''}" d="${area}"/>
      <path class="w-line${dim ? ' dim' : ''}" d="${line}"/>
      ${rest}
    </svg>`;
  }

  function runsText(take, upto) {
    const parts = take.runs.filter(([a]) => a <= upto).map(([a, b]) => b > upto ? `${(a / FPS).toFixed(1)} s to now` : `${(a / FPS).toFixed(1)} to ${(b / FPS).toFixed(1)} s`);
    return parts.length ? `Light on ${parts.join(', ')}.` : 'Light never on.';
  }

  // ---------- overlays ----------
  const CONSENT = [
    ['camera', 'The camera turns on <b>only when you press Record</b>, for about 30–40 seconds, then turns itself off. Stop and Esc turn it off at once.'],
    ['chip', 'SmartSpectra processes the video <b>on this computer</b>. The app records no video, no audio, and does not use the microphone.'],
    ['list', 'The app keeps <b>only the wind envelope</b> (a list of numbers) in memory. You can delete any take; closing the app deletes them all.'],
    ['globe', 'While recording, the SDK connects to Presage’s server to check the API key. Telemetry is off. Each take stops before 35 seconds to avoid the SDK’s LLM insight feature; in our tests short takes sent none, and the take log shows the count if one arrives.'],
    ['nomed', '<b>Not a medical device.</b> The app does not measure or judge health.'],
  ];

  function overlayHTML() {
    if (app.state === 'consent') {
      return `<div class="consent">
        <div class="consent-lead">
          <h2>This scene has no wind yet</h2>
          <p>Breathe out, silently, and the sail fills. The webcam reads your chest only while you record a take.</p>
        </div>
        <section class="card" aria-labelledby="consentTitle">
          <h3 id="consentTitle">Before the camera turns on</h3>
          <ul>${CONSENT.map(([i, t]) => `<li>${svgI(i)}<p>${t}</p></li>`).join('')}</ul>
          <div class="card-actions">
            <button class="btn btn-primary" id="allowBtn" type="button">${svgI('camera')}Allow camera for takes</button>
            <button class="btn" id="sampleBtn" type="button">No, play the sample</button>
          </div>
        </section>
      </div>`;
    }
    if (app.state === 'framing') {
      return `<div class="framing">
        <div class="framing-center">
          <p class="opening">${app.stopped ? 'Stopped. Camera off.' : 'Opening camera…'}</p>
          ${app.stopped ? '' : `<p class="sdk-hint"><span class="src mono">SDK</span><span class="mono">Show more of your chest</span></p>
          <p class="framing-sub">The scene waits until SmartSpectra sees your face and chest.</p>`}
        </div>
        <figure class="preview">
          <svg viewBox="0 0 240 180" aria-hidden="true">
            <defs><linearGradient id="pv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2e34"/><stop offset="1" stop-color="#1a1c20"/></linearGradient></defs>
            <rect width="240" height="180" fill="url(#pv)"/>
            <rect x="150" y="20" width="56" height="78" rx="3" fill="#30353c"/>
            <g transform="translate(240,0) scale(-1,1)">
              <path d="M38 180 C44 142 70 126 104 120 L136 120 C170 126 196 142 202 180 Z" fill="#454b54"/>
              <rect x="108" y="98" width="24" height="26" rx="8" fill="#4d535c"/>
              <ellipse cx="120" cy="74" rx="27" ry="33" fill="#535a64"/>
            </g>
            <rect x="52" y="118" width="136" height="96" rx="10" fill="none" stroke="#bcc8d6" stroke-width="1.6" stroke-dasharray="5 5"/>
            <text x="60" y="138" fill="#bcc8d6" font-family="Martian Mono, monospace" font-size="12">chest</text>
          </svg>
          <figcaption class="mono">Preview · mirrored · not recorded</figcaption>
        </figure>
      </div>`;
    }
    return '';
  }

  // ---------- decks ----------
  function stopPanel() {
    return `<div class="panel panel-stop">
      <button class="btn btn-stop" id="stopBtn" type="button" ${app.stopped ? 'disabled' : ''}>
        <span class="stop-sq" aria-hidden="true"></span>${app.stopped ? 'Stopped' : 'Stop'}<kbd>Esc</kbd>
      </button>
      <p class="hint">${app.stopped ? 'The camera is off. Nothing was kept from this take.' : 'Turns the camera off at once. A take also stops itself 34 s after the SDK starts.'}</p>
    </div>`;
  }

  function deckHTML() {
    const s = app.state;
    if (s === 'consent') {
      return `<div class="deck-grid">
        <div class="tl tl-slim">${cueRow()}</div>
        <div class="panel panel-idle">
          <button class="btn" type="button" disabled aria-describedby="recWhy">${svgI('rec')}Record a take</button>
          <p class="hint" id="recWhy">Allow the camera first, or play the sample.</p>
        </div>
      </div>`;
    }
    if (s === 'framing') {
      const steps = [
        ['Framing', app.stopped ? 'stopped' : 'face and chest in view', true],
        ['Calibrate', '4 s · in, then out'],
        ['Countdown', '3 s'],
        ['Scene', '20 s · your wind'],
      ];
      return `<div class="deck-grid">
        <ol class="steps" aria-label="Take steps">${steps.map(([n, m, on], i) => `<li class="${on ? 'on' : ''}"${on ? ' aria-current="step"' : ''}><span class="mono step-n">${i + 1}</span><span class="step-name">${n}</span><span class="step-meta">${m}</span></li>`).join('')}</ol>
        ${stopPanel()}
      </div>`;
    }
    if (s === 'take') {
      const f = frame();
      return `<div class="deck-grid">
        <div class="tl">
          ${cueRow()}
          <div class="tl-label" style="grid-row:2"><span class="take-name"><span class="rec-dot" aria-hidden="true"></span>${LIVE.name}</span><span class="mono sub">${app.stopped ? 'stopped' : 'recording'}</span></div>
          <div class="lane lane-live" id="liveLane" style="grid-row:2" role="img" aria-label="${LIVE.name} wind so far. ${runsText(LIVE, f)}">${laneSVG(LIVE, f)}</div>
          <div class="tl-over" style="grid-row:1 / span 2" aria-hidden="true"><i class="playhead" id="playhead"></i></div>
        </div>
        ${stopPanel()}
      </div>`;
    }
    if (s === 'edit' || s === 'sample') {
      const sample = s === 'sample';
      const lanes = sample ? [TAKES[0]] : TAKES;
      const rows = lanes.map((t, i) => {
        const sel = sample || i === app.ab;
        return `<div class="tl-label${sel ? ' sel' : ''}" style="grid-row:${i + 2}"><span class="take-name">${sample ? '' : `<span class="ab-badge mono" aria-hidden="true">${'AB'[i]}</span>`}${sample ? 'Sample take' : t.name}</span><span class="mono sub">light on ${pct(t.gatedShare)}</span></div>
          <div class="lane${sel ? ' sel' : ''}" style="grid-row:${i + 2}" role="img" aria-label="${sample ? 'Sample take' : t.name} wind envelope. ${runsText(t, N - 1)}">${laneSVG(t, N - 1, !sel)}</div>`;
      }).join('');
      const punch = sample ? '' : `<div class="punch" style="left:${X(4)}%;width:${X(4)}%"><span class="punch-tag mono">4.0–8.0 s</span></div>`;
      const take = TAKES[app.ab];
      const panel = sample
        ? `<div class="panel panel-edit">
            <p class="playback-note mono">PLAYBACK · not a live signal</p>
            <p class="hint">A real recording bundled with the app. It runs through the same pipeline as your takes.</p>
            <button class="btn btn-primary" id="recordBtn" type="button">${svgI('rec')}Record a take</button>
          </div>`
        : `<div class="panel panel-edit">
          <div class="ab-wrap">
            <div class="ab" role="radiogroup" aria-label="Take playing at the playhead" data-ab="${app.ab}">
              ${TAKES.map((t, i) => `<button type="button" role="radio" aria-checked="${i === app.ab}" tabindex="${i === app.ab ? 0 : -1}" data-ab="${i}"><b class="mono">${'AB'[i]}</b>${t.name}</button>`).join('')}
              <span class="knob" aria-hidden="true"></span>
            </div>
            <p class="hint"><kbd>X</kbd> flips at the playhead</p>
          </div>
          <div class="actions">
            <button class="btn btn-primary" type="button">Keep ${take.name}</button>
            <button class="btn" type="button">Delete ${take.name}</button>
          </div>
          <div class="log">
            <div class="log-head"><h3>Take log</h3><button class="btn-text" type="button">Delete all takes</button></div>
            <dl class="mono">
              <div><dt>Calibration</dt><dd>${take.calibration.confident ? 'confident' : 'low confidence'} · ${take.calibration.scale}×</dd></div>
              <div><dt>Light on</dt><dd>${TAKES.map((t) => `${t.name.replace('Take ', 'T')} ${pct(t.gatedShare)}`).join(' · ')}</dd></div>
              <div><dt>Insights</dt><dd>0 received</dd></div>
              <div><dt>Kept</dt><dd>in memory only</dd></div>
            </dl>
          </div>
        </div>`;
      return `<div class="deck-grid deck-edit">
        <div class="tl-wrap">
          <div class="tl">
            ${cueRow()}
            ${rows}
            <div class="tl-over" style="grid-row:1 / span ${lanes.length + 1}" aria-hidden="true">${punch}<i class="playhead" id="playhead"></i></div>
          </div>
          <div class="transport">
            <button class="btn btn-icon" id="playBtn" type="button" aria-label="${app.playing ? 'Pause' : 'Play'}">${svgI(app.playing ? 'pause' : 'play')}</button>
            <span class="mono transport-t"><span id="ttime">${fmt(app.t)}</span> / 20.00</span>
            <kbd class="kbd-hint">Space</kbd>
            <span class="spacer"></span>
            ${sample ? '' : `<button class="btn" type="button">${svgI('punch')}Punch in 4.0–8.0 s</button>
            <button class="btn" type="button" id="recordBtn">${svgI('rec')}Record a take</button>`}
          </div>
        </div>
        ${panel}
      </div>`;
    }
    return '';
  }

  // ---------- render ----------
  function frame() { return Math.max(0, Math.min(N - 1, Math.round(app.t * FPS))); }

  function mount() {
    document.body.dataset.state = app.state;
    $('overlay').innerHTML = overlayHTML();
    $('deck').innerHTML = deckHTML();
    wire();
    draw(true);
  }

  let lastF = -1;
  function draw(force) {
    const take = currentTake();
    const f = frame();
    const wind = take ? take.wind[f] : 0;
    const cum = take ? take.cum[f] : 0;
    const bob = still || reduce ? 0 : Math.sin((app.clock / 4) * Math.PI * 2);
    const bellAge = take && app.t >= cue.bell.atS ? app.t - cue.bell.atS : null;
    scene.render({ wind, cum, t: still ? 0 : app.clock, bob, bellAge });

    $('tc').textContent = fmt(app.t);
    $('meterFill').style.transform = `scaleX(${Math.min(wind / 1.2, 1).toFixed(3)})`;
    $('meterVal').textContent = wind.toFixed(2);

    // The stage light.
    const lit = app.state === 'take' && !app.stopped && take.gated[f] === 1;
    document.body.classList.toggle('lit', lit);
    const reason = lit ? REASON[take.gateReason[f]] || 'Hold still' : 'Light off';
    if ($('lightReason').textContent !== reason) {
      $('lightReason').textContent = reason;
      $('light').setAttribute('aria-label', lit ? `Quiet on set light is on: ${reason}` : 'Quiet on set light is off');
    }

    // Camera.
    const on = cameraOn();
    document.body.classList.toggle('cam-on', on);
    $('camText').textContent = on ? 'Camera on' : 'Camera off';
    $('camSub').textContent = on ? 'Esc turns it off' : app.stopped ? 'Stopped by you' : 'On only while you record';

    // Tag.
    const tag = {
      consent: '', framing: app.stopped ? 'Stopped · camera off' : 'Standby · framing',
      take: app.stopped ? 'Stopped · camera off' : `<span class="rec-dot"></span>${LIVE.name} · live`,
      edit: `<b>${'AB'[app.ab]}</b> · ${TAKES[app.ab].name} · playback`,
      sample: 'PLAYBACK · not a live signal',
    }[app.state];
    if ($('tag').dataset.v !== tag) { $('tag').innerHTML = tag; $('tag').dataset.v = tag; }

    // Lane and playhead.
    const ph = $('playhead');
    if (ph) ph.style.left = `${X(app.t)}%`;
    const tt = $('ttime');
    if (tt) tt.textContent = fmt(app.t);
    if (app.state === 'take' && (force || f !== lastF)) {
      const lane = $('liveLane');
      if (lane) { lane.innerHTML = laneSVG(LIVE, f); lane.setAttribute('aria-label', `${LIVE.name} wind so far. ${runsText(LIVE, f)}`); }
    }
    lastF = f;
  }

  // ---------- interaction ----------
  function setAB(i) {
    if (app.state !== 'edit' || i === app.ab) return;
    app.ab = i;
    const keep = document.activeElement && document.activeElement.closest('.ab');
    mount();
    if (keep) document.querySelector(`.ab [data-ab="${i}"]`)?.focus();
  }

  function stop() {
    if (!cameraOn()) return;
    app.stopped = true;
    app.playing = false;
    mount();
    $('stopBtn')?.focus?.();
  }

  function go(state) {
    app.state = state;
    app.stopped = false;
    app.t = state === 'take' || state === 'edit' || state === 'sample' ? (still ? STILL_T[state] : 0) : 0;
    app.playing = !still && !reduce;
    history.replaceState(null, '', `?state=${state}${still ? '&still=1' : ''}`);
    mount();
  }

  function wire() {
    $('stopBtn')?.addEventListener('click', stop);
    $('allowBtn')?.addEventListener('click', () => go('framing'));
    $('sampleBtn')?.addEventListener('click', () => go('sample'));
    $('recordBtn')?.addEventListener('click', () => go('framing'));
    $('playBtn')?.addEventListener('click', togglePlay);
    const ab = document.querySelector('.ab');
    if (ab) {
      ab.addEventListener('click', (e) => { const b = e.target.closest('[data-ab]'); if (b) setAB(+b.dataset.ab); });
      ab.addEventListener('keydown', (e) => {
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) { e.preventDefault(); setAB(app.ab ? 0 : 1); }
      });
    }
  }

  function togglePlay() {
    if (app.state !== 'edit' && app.state !== 'sample') return;
    app.playing = !app.playing;
    const b = $('playBtn');
    if (b) { b.setAttribute('aria-label', app.playing ? 'Pause' : 'Play'); b.innerHTML = svgI(app.playing ? 'pause' : 'play'); }
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { stop(); return; }
    if (e.target.closest && e.target.closest('input, textarea')) return;
    if ((e.key === 'x' || e.key === 'X') && app.state === 'edit') { setAB(app.ab ? 0 : 1); return; }
    if (e.key === ' ' && !(e.target.closest && e.target.closest('button'))) { e.preventDefault(); togglePlay(); }
  });

  // ---------- clock ----------
  let prev = performance.now();
  function tick(now) {
    const dt = Math.min(0.1, (now - prev) / 1000);
    prev = now;
    if (!reduce) app.clock += dt;
    if (app.playing) {
      app.t += dt;
      if (app.state === 'take' && app.t > DUR) { app.t = DUR; if (app.t + 0 >= DUR) { app.hold = (app.hold || 0) + dt; if (app.hold > 2.5) { app.hold = 0; app.t = 0; } } }
      if ((app.state === 'edit' || app.state === 'sample') && app.t > DUR) app.t = 0;
      if (app.state === 'consent' || app.state === 'framing') app.t = 0;
    }
    draw(false);
    requestAnimationFrame(tick);
  }

  mount();
  if (!still) requestAnimationFrame(tick);
})();
