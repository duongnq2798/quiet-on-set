// Quiet on Set, concept C: the open window. Drives the four states from the real take data.
(() => {
  const D = window.QOS_DATA;
  if (!D) return;
  const q = new URLSearchParams(location.search);
  const STATES = ['consent', 'framing', 'take', 'edit'];
  let state = STATES.includes(q.get('state')) ? q.get('state') : 'consent';
  const still = q.get('still') === '1';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FPS = D.fps, DUR = D.durationS, N = FPS * DUR;
  const REASON = { validation: 'Too much movement', still: 'Hold still, don’t talk' };
  const $ = (s) => document.querySelector(s);
  const pct = (s) => `${(s / DUR) * 100}%`;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // In-memory takes for edit (Take 1 and Take 2); the live take is D.liveTake.
  let kept = [D.takes[0], D.takes[1]];
  let chosen = 1; // B = Take 2
  let t = 0, playing = false, last = 0;

  // ---------- the scene ----------
  const boat = $('#boat'), sail = $('#sail'), shade = $('#sail-shade'), crease = $('#sail-crease');
  const pennant = $('#pennant'), bell = $('#bell'), scene = $('#scene');
  const streaks = [...document.querySelectorAll('.s-streak')].map((el) => ({ el, x: +el.getAttribute('x1') }));

  function drawScene(time, wind, clock) {
    const p = clamp(time / DUR, 0, 1);
    const x = 390 + 490 * p * p * (3 - 2 * p);
    const bob = !still && !reduce ? Math.sin(clock * 1.7) * 2.2 : 0;
    const roll = !still && !reduce ? Math.sin(clock * 1.3 + 0.6) * 1.2 : 0;
    boat.setAttribute('transform', `translate(${x.toFixed(1)} ${(452 + bob).toFixed(1)}) rotate(${roll.toFixed(2)})`);

    // Display curve: quiet breathing sits around 0.1 to 0.4, so the sail answers on a square root.
    const w = Math.sqrt(clamp(wind / 0.8, 0, 1));
    const head = -226, tack = -112;
    const footX = 44 + 44 * w, footY = tack + 2 - 9 * w;
    const cx = (5 + footX) / 2 + (-16 + 58 * w), cy = (head + tack) / 2 - 6 * w;
    const n = (v) => v.toFixed(1);
    sail.setAttribute('d', `M5,${head} L5,${tack} Q${n((5 + footX) / 2)},${n(tack + 3 - 2 * w)} ${n(footX)},${n(footY)} Q${n(cx)},${n(cy)} 5,${head} Z`);
    const ix = 5 + (cx - 5) * 0.5;
    shade.setAttribute('d', `M5,${head + 6} Q${n(ix)},${n((head + tack) / 2)} ${n(5 + (footX - 5) * 0.55)},${tack + 1} L${n(footX)},${n(footY)} Q${n(cx)},${n(cy)} 5,${head} Z`);
    shade.setAttribute('opacity', (0.9 * w).toFixed(2));
    crease.setAttribute('opacity', (1 - w).toFixed(2));
    const flutter = !still && !reduce ? Math.sin(clock * 9) * 2.2 * w : 0;
    const L = 10 + 26 * w, droop = 14 * (1 - w);
    pennant.setAttribute('d', `M3,-236 L3,-226 L${n(3 + L)},${n(-231 + droop + flutter)} Z`);

    const count = Math.round(streaks.length * w);
    const drift = !still && !reduce ? clock * 70 : 0;
    streaks.forEach((s, i) => {
      const on = i < count;
      s.el.style.opacity = on ? (0.45 + 0.5 * w).toFixed(2) : '0';
      if (on) {
        const nx = ((s.x + drift * (0.7 + (i % 5) * 0.12)) % 1300) - 60;
        s.el.setAttribute('transform', `translate(${(nx - s.x).toFixed(1)} 0)`);
      }
    });

    const since = time - 12;
    const ang = since >= 0 && since < 2.5 ? 20 * Math.sin(since * 11) * Math.exp(-since * 1.6) : 0;
    bell.setAttribute('transform', `rotate(${ang.toFixed(1)} 0 -58)`);
  }

  function setWind(wind) {
    $('#wind-meter').style.setProperty('--w', (clamp(wind, 0, 1.2) / 1.2).toFixed(3));
    const v = $('#wm-val');
    v.textContent = wind.toFixed(2);
    v.setAttribute('aria-valuenow', wind.toFixed(2));
  }

  function setLight(lit, reason) {
    const light = $('#light');
    light.dataset.lit = String(!!lit);
    scene.dataset.lit = String(!!lit);
    $('#light-why').textContent = lit ? REASON[reason] || reason : 'Lights if you talk or move';
  }

  // ---------- the cue sheet ----------
  function drawSheet() {
    const cues = $('#cues');
    cues.innerHTML = D.cues.map((c) => c.atS != null
      ? `<div class="cue" style="left:${pct(c.atS)}"><b>${c.label}</b><span class="cue-t"><span class="mono">${c.atS.toFixed(1)}</span>&nbsp;s</span></div>`
      : `<div class="cue cue-range"><b>${c.label}</b><span class="cue-t"><span class="mono">${c.fromS.toFixed(1)}</span> to <span class="mono">${c.toS.toFixed(1)}</span>&nbsp;s</span></div>`).join('');
    let r = '';
    for (let s = 0; s <= DUR; s++) {
      const major = s % 5 === 0;
      r += `<span class="tick${major ? ' major' : ''}" style="left:${pct(s)}"></span>`;
      if (major) r += `<span class="tick-n${s === DUR ? ' end' : ''}" style="left:${pct(s)}">${s === DUR ? `${s} s` : s}</span>`;
    }
    $('#ruler').innerHTML = r;
    const layer = $('.ph-layer');
    layer.querySelectorAll('.guide, .guide-range').forEach((n) => n.remove());
    D.cues.forEach((c) => {
      const g = document.createElement('div');
      if (c.atS != null) { g.className = 'guide'; g.style.left = pct(c.atS); } else { g.className = 'guide-range'; g.style.left = pct(c.fromS); g.style.width = pct(c.toS - c.fromS); }
      layer.prepend(g);
    });
    const punch = $('#punch');
    punch.style.left = pct(4);
    punch.style.width = pct(4);
  }

  function runs(gated, upto) {
    const out = []; let s = null;
    for (let i = 0; i < upto; i++) {
      if (gated[i] && s === null) s = i;
      if (!gated[i] && s !== null) { out.push([s, i]); s = null; }
    }
    if (s !== null) out.push([s, upto]);
    return out;
  }

  function laneSVG(take, upto) {
    const ys = take.wind.slice(0, upto).map((w) => (100 - (clamp(w, 0, 1.2) / 1.2) * 90).toFixed(1));
    const line = ys.map((y, i) => `${i},${y}`).join(' L');
    return `<svg viewBox="0 0 ${N} 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path class="lane-area" d="M0,100 L${line} L${upto - 1},100 Z"/><path class="lane-line" d="M${line}"/></svg>`;
  }

  function laneHTML(take, idx, upto, opt) {
    const share = Math.round((take.gated.slice(0, upto).reduce((a, b) => a + b, 0) / Math.max(1, upto)) * 100);
    const gates = runs(take.gated, upto).map(([a, b]) => `<span class="gate" style="left:${(a / N) * 100}%;width:${((b - a) / N) * 100}%" title="Light on ${(a / FPS).toFixed(1)} to ${(b / FPS).toFixed(1)} s"></span>`).join('');
    const rest = upto < N ? `<span class="lane-rest" style="left:${(upto / N) * 100}%"></span>` : '';
    const name = opt.key ? `<kbd>${opt.key}</kbd> ${take.label.replace(/ \(.*/, '')}` : take.label.replace(/ \(.*/, '');
    const sub = opt.live ? `live, light on ${share}%` : `light on ${share}%`;
    const desc = `${take.label.replace(/ \(.*/, '')}: wind lane${opt.live ? ` drawn to ${(upto / FPS).toFixed(1)} s` : ''}, light on ${share}% of it`;
    return `<div class="lane${opt.other ? ' is-other' : ''}" data-take="${idx}">
      <div class="lane-lab"><span class="lane-name">${name}</span><span class="lane-sub">${sub}</span></div>
      <div class="lane-track" role="img" aria-label="${desc}">${gates}${laneSVG(take, upto)}${rest}</div>
      ${opt.act ? `<div class="lane-act"><button type="button" class="btn btn-quiet btn-small" data-del="${idx}" aria-label="Delete ${take.label}">Delete</button></div>` : ''}
    </div>`;
  }

  function drawLanes() {
    const lanes = $('#lanes');
    lanes.querySelectorAll('.lane, .lane-gone').forEach((n) => n.remove());
    if (state === 'take') {
      const i = Math.max(1, Math.floor(t * FPS));
      lanes.insertAdjacentHTML('beforeend', laneHTML(D.liveTake, 0, Math.min(N, i), { live: true }));
    }
    if (state === 'edit') {
      if (!kept.length) {
        lanes.insertAdjacentHTML('beforeend', '<div class="lane-empty lane-gone"><p><b>Both takes deleted.</b> Nothing is kept. Record a take to start again.</p></div>');
      }
      kept.forEach((take, idx) => {
        lanes.insertAdjacentHTML('beforeend', laneHTML(take, idx, N, { key: idx === 0 ? 'A' : 'B', other: idx !== chosen, act: true }));
      });
    }
  }

  // ---------- the window column ----------
  function drawTrace(upto) {
    const pts = D.liveTake.chest;
    const vals = pts.map((p) => p[1]).sort((a, b) => a - b);
    const lo = vals[Math.floor(vals.length * 0.03)], hi = vals[Math.floor(vals.length * 0.97)];
    const from = Math.max(0, upto - 8);
    const seg = pts.filter((p) => p[0] >= from && p[0] <= upto);
    const d = seg.map((p, i) => `${i ? 'L' : 'M'}${(((p[0] - from) / 8) * 300).toFixed(1)},${(56 - ((clamp(p[1], lo, hi) - lo) / (hi - lo)) * 52).toFixed(1)}`).join(' ');
    $('#trace-line').setAttribute('d', d);
  }

  function drawKept() {
    const take = kept[chosen];
    const nums = $('#nums');
    if (!take) {
      nums.textContent = '';
      $('#nums-cap').textContent = 'Nothing is kept. No video, no audio, no wind.';
      $('#log-body').innerHTML = '';
      $('#delete-all-wrap').hidden = true;
      return;
    }
    nums.innerHTML = take.wind.map((w, i) => take.gated[i] ? `<span class="lit">${w.toFixed(3)}</span>` : w.toFixed(3)).join(' ');
    const lit = take.gated.reduce((a, b) => a + b, 0);
    const name = take.label.replace(/ \(.*/, '');
    $('#nums-cap').innerHTML = lit
      ? `${name}, all of it: <span class="mono">${take.wind.length}</span> wind values and the <span class="mono">${(lit / FPS).toFixed(1)}</span>&nbsp;s the light was on. In memory only.`
      : `${name}, all of it: <span class="mono">${take.wind.length}</span> wind values. The light never came on. In memory only.`;
    $('#log-body').innerHTML = kept.map((k) => `<tr><td>${k.label}</td><td>${k.calibration.confident ? 'Confirmed' : 'Estimated'}</td><td class="r mono">${Math.round(k.gatedShare * 100)}%</td><td class="r mono">0</td></tr>`).join('');
    $('#delete-all-wrap').hidden = false;
  }

  function setChosen(idx) {
    if (!kept[idx]) return;
    chosen = idx;
    document.querySelectorAll('.ab-opt').forEach((b) => b.setAttribute('aria-checked', String(+b.dataset.take === idx)));
    $('#ab').style.setProperty('--ab', String(idx));
    const name = kept[idx].label;
    $('#keep').textContent = `Keep ${name}`;
    $('#tag-edit').textContent = `Playing ${name}`;
    $('#cam-title').closest('.cam').querySelector('[data-for="edit"].cam-line').textContent = `Off since ${kept[kept.length - 1].label} ended.`;
    drawLanes();
    drawKept();
    frame(0);
  }

  // ---------- the clock ----------
  function frame(clock) {
    let wind = 0, lit = false, reason = 'ok';
    if (state === 'take') {
      const i = clamp(Math.floor(t * FPS), 0, N - 1);
      wind = D.liveTake.wind[i]; lit = !!D.liveTake.gated[i]; reason = D.liveTake.gateReason[i];
      const upto = i + 1;
      $('#k-count').textContent = String(upto);
      $('#k-lit').textContent = `${Math.round((D.liveTake.gated.slice(0, upto).reduce((a, b) => a + b, 0) / upto) * 100)}%`;
      $('#tc-take').firstChild.textContent = `${t.toFixed(2).padStart(5, '0')} `;
      drawTrace(t);
    } else if (state === 'edit' && kept[chosen]) {
      const take = kept[chosen];
      const i = clamp(Math.floor(t * FPS), 0, N - 1);
      wind = take.wind[i]; lit = !!take.gated[i]; reason = take.gateReason[i];
      $('#tc-edit').firstChild.textContent = `${t.toFixed(2).padStart(5, '0')} `;
    }
    document.querySelector('.sheet').style.setProperty('--pp', `${(t / DUR) * 100}%`);
    $('#playhead').style.setProperty('--pp', `${(t / DUR) * 100}%`);
    setWind(wind);
    setLight(lit, reason);
    drawScene(state === 'consent' || state === 'framing' ? 0 : t, wind, clock);
  }

  let lastLane = -1;
  function loop(now) {
    const clock = now / 1000;
    const dt = last ? Math.min(0.1, clock - last) : 0;
    last = clock;
    if (playing) {
      t += dt;
      if (t >= DUR) t = 0;
      const f = Math.floor(t * FPS / 3);
      if (state === 'take' && f !== lastLane) { lastLane = f; drawLanes(); }
    }
    frame(clock);
    requestAnimationFrame(loop);
  }

  // ---------- state ----------
  function go(next) {
    state = next;
    document.body.dataset.state = state;
    const u = new URL(location.href);
    u.searchParams.set('state', state);
    history.replaceState(null, '', u);
    t = state === 'take' ? 12.5 : state === 'edit' ? 6.0 : 0;
    if (!still && state === 'take') t = 10.5;
    playing = !still && (state === 'take' || state === 'edit');
    $('#play').setAttribute('aria-pressed', String(playing));
    drawLanes();
    drawKept();
    frame(0);
  }

  $('#allow').addEventListener('click', () => go('framing'));
  $('#sample').addEventListener('click', () => go('take'));
  $('#stop').addEventListener('click', () => go(state === 'take' ? 'edit' : 'consent'));
  $('#record-again').addEventListener('click', () => go('framing'));
  $('#punch-btn').addEventListener('click', () => go('framing'));
  $('#play').addEventListener('click', () => { playing = !playing; $('#play').setAttribute('aria-pressed', String(playing)); });
  $('#ab').addEventListener('click', (e) => { const b = e.target.closest('.ab-opt'); if (b) setChosen(+b.dataset.take); });
  $('#ab').addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) { e.preventDefault(); setChosen(chosen ? 0 : 1); document.querySelector(`.ab-opt[data-take="${chosen}"]`).focus(); }
  });
  $('#keep').addEventListener('click', () => { $('#tag-edit').textContent = `${kept[chosen].label} kept for the final cut`; });
  $('#lanes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-del]');
    if (!b) return;
    kept.splice(+b.dataset.del, 1);
    if (!kept.length) { chosen = 0; } else { chosen = Math.min(chosen, kept.length - 1); }
    if (kept.length) setChosen(chosen); else { drawLanes(); drawKept(); frame(0); }
  });
  $('#delete-all').addEventListener('click', () => { kept = []; drawLanes(); drawKept(); frame(0); });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea')) return;
    if (e.key === 'Escape' && (state === 'framing' || state === 'take')) { e.preventDefault(); $('#stop').click(); }
    else if (e.key === ' ' && state === 'edit' && !e.target.closest('button')) { e.preventDefault(); $('#play').click(); }
    else if ((e.key === 'a' || e.key === 'A') && state === 'edit') setChosen(0);
    else if ((e.key === 'b' || e.key === 'B') && state === 'edit') setChosen(1);
    else if ((e.key === 'r' || e.key === 'R') && state === 'edit') go('framing');
  });

  drawSheet();
  go(state);
  setChosen(chosen);
  if (!still) requestAnimationFrame(loop);
})();
