// The scene: a paper boat leaves the harbour at blue hour. Drawn by hand in SVG.
// Everything that moves reads one frame of a take: wind (sail, pennant, streaks, wake)
// and the running sum of the wind (how far the boat has gone).
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const W = 1600, H = 720, HORIZON = 382;

  // Seeded RNG so the still frames are identical every time.
  function rng(seed) {
    let s = seed >>> 0;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  }

  // Boat path: from the pier towards the lighthouse, smaller as it gets further away.
  const PIER_X = 504, PIER_Y = 590, FAR_X = 1340, FAR_Y = 530;
  const PER_WIND_SECOND = 140; // viewBox units of travel per wind-second
  function boatAt(cum) {
    const x = Math.min(PIER_X + cum * PER_WIND_SECOND, 1520);
    const k = (x - PIER_X) / (FAR_X - PIER_X);
    return { x, y: PIER_Y - k * (PIER_Y - FAR_Y), s: 1.18 * (1 - k * 0.38) };
  }

  function ripples() {
    const r = rng(7);
    let out = '';
    for (let i = 0; i < 120; i++) {
      const d = Math.pow(r(), 1.6); // more lines near the horizon
      const y = HORIZON + 8 + d * (H - HORIZON - 8);
      const len = 6 + d * 70 * (0.5 + r());
      const x = r() * (W + 100) - 50;
      const o = (0.05 + d * 0.12).toFixed(3);
      out += `<path d="M${x.toFixed(1)} ${y.toFixed(1)}h${len.toFixed(1)}" stroke="#bcc8d6" stroke-opacity="${o}" stroke-width="${(0.8 + d * 1.4).toFixed(2)}" stroke-linecap="round"/>`;
    }
    return out;
  }

  function moonPath() {
    const r = rng(19);
    let out = '';
    for (let i = 0; i < 16; i++) {
      const y = HORIZON + 10 + i * 9 + r() * 4;
      const w = 6 + (16 - i) * 1.6 + r() * 10;
      out += `<path d="M${(1180 - w / 2 + (r() - 0.5) * 8).toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}" stroke="#efe9de" stroke-opacity="${(0.22 - i * 0.011).toFixed(3)}" stroke-width="2" stroke-linecap="round"/>`;
    }
    return out;
  }

  function townLights() {
    const r = rng(41);
    let out = '';
    for (let i = 0; i < 14; i++) {
      const x = 40 + r() * 470, y = 352 + r() * 22;
      out += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="2.4" height="2.4" rx="1" fill="#efe9de" fill-opacity="${(0.25 + r() * 0.35).toFixed(2)}"/>`;
    }
    return out;
  }

  function pier() {
    let out = '';
    // pilings with reflections
    for (const x of [26, 104, 182, 260, 338, 404]) {
      out += `<rect x="${x - 8}" y="500" width="16" height="92" rx="3" fill="#221f1b"/>`;
      out += `<rect x="${x - 8}" y="500" width="5" height="92" fill="#38322b" opacity=".7"/>`;
      out += `<rect x="${x - 8}" y="594" width="16" height="44" rx="3" fill="#221f1b" opacity=".35"/>`;
    }
    // deck: lit top face and front face
    out += '<path d="M-10 480 L406 480 L420 492 L-10 492 Z" fill="#4c443a"/>';
    for (let x = 6; x < 410; x += 19) out += `<path d="M${x} 480 L${x + 3} 492" stroke="#2e2924" stroke-width="1.2"/>`;
    out += '<rect x="-10" y="492" width="430" height="13" fill="#2f2a25"/>';
    out += '<rect x="-10" y="492" width="430" height="2" fill="#5a5045" opacity=".6"/>';
    // bollard
    out += '<rect x="386" y="465" width="13" height="18" rx="3" fill="#24201c"/><rect x="383" y="463" width="19" height="5" rx="2.5" fill="#3a342e"/>';
    // lamp post with a warm paper lamp (never the accent)
    out += '<circle cx="158" cy="386" r="70" fill="url(#lampGlow)"/>';
    out += '<rect x="156" y="392" width="4" height="90" fill="#1d1a17"/>';
    out += '<path d="M148 392 h20 l-3 -12 h-14 z" fill="#2a2622"/><rect x="152" y="378" width="12" height="4" rx="2" fill="#efe9de"/>';
    // reflection of the lamp
    out += '<path d="M152 612h12M150 624h16M154 636h8" stroke="#efe9de" stroke-opacity=".18" stroke-width="2" stroke-linecap="round"/>';
    return out;
  }

  function lighthouse() {
    return `
      <path d="M1216 408 L1600 398 L1600 418 L1210 422 Z" fill="#141a22"/>
      <path d="M1216 408 L1600 398" stroke="#3b4757" stroke-width="1.5"/>
      <circle cx="1262" cy="330" r="80" fill="url(#lampGlow)" opacity=".75"/>
      <path d="M1252 408 L1256 344 L1268 344 L1272 408 Z" fill="#cfc6b6"/>
      <path d="M1253.5 386 L1270.5 386 L1271 396 L1253 396 Z" fill="#2a313c"/>
      <path d="M1254.5 362 L1269.5 362 L1270 371 L1254 371 Z" fill="#2a313c"/>
      <rect x="1251" y="338" width="22" height="7" rx="2" fill="#2a313c"/>
      <rect x="1255" y="325" width="14" height="13" rx="2" fill="#efe9de"/>
      <path d="M1253 325 L1262 314 L1271 325 Z" fill="#2a313c"/>
      <path d="M1252 430h20M1255 440h14" stroke="#efe9de" stroke-opacity=".16" stroke-width="2" stroke-linecap="round"/>`;
  }

  function buoy() {
    return `
      <g id="buoy">
        <ellipse cx="0" cy="2" rx="22" ry="3.5" fill="#0c1016" opacity=".55"/>
        <path d="M-17 0 L17 0 L11 -22 L-11 -22 Z" fill="#2c3442"/>
        <path d="M-14.4 -10 L14.4 -10 L13 -15 L-13 -15 Z" fill="#cfc6b6"/>
        <path d="M-9 -22 L-4 -50 M9 -22 L4 -50 M-6 -38 L6 -38" stroke="#5d6878" stroke-width="2" stroke-linecap="round"/>
        <path d="M-4 -50 H4" stroke="#5d6878" stroke-width="2" stroke-linecap="round"/>
        <path d="M-5 -26 C-5 -34 -3 -36 0 -36 C3 -36 5 -34 5 -26 Z" fill="#a99f8e"/>
        <circle cx="0" cy="-53" r="2.6" fill="#efe9de"/>
        <g transform="scale(1,-1)" opacity=".22"><path d="M-17 0 L17 0 L11 -22 L-11 -22 Z" fill="#2c3442"/><path d="M-14.4 -10 L14.4 -10 L13 -15 L-13 -15 Z" fill="#cfc6b6"/></g>
      </g>
      <ellipse id="bellRing" cx="0" cy="0" rx="0" ry="0" fill="none" stroke="#bcc8d6" stroke-width="1.5" opacity="0"/>
      <ellipse id="bellRing2" cx="0" cy="0" rx="0" ry="0" fill="none" stroke="#bcc8d6" stroke-width="1" opacity="0"/>`;
  }

  // Hull and peak in local units: waterline y = 0, boat points right.
  const HULL = `
    <path d="M-94 -32 L0 -32 L0 9 L-64 9 Z" fill="#efe9de"/>
    <path d="M0 -32 L94 -32 L64 9 L0 9 Z" fill="#d9d1c2"/>
    <path d="M-52 -32 L0 -100 L0 -32 Z" fill="#e3dccf"/>
    <path d="M0 -100 L52 -32 L0 -32 Z" fill="#c6bdad"/>
    <path d="M-86 -26 L86 -26" stroke="#a99f8e" stroke-width="1" stroke-opacity=".7"/>
    <path d="M0 -100 L0 9" stroke="#a99f8e" stroke-width="1" stroke-opacity=".55"/>
    <path d="M-94 -32 L94 -32" stroke="#f7f3ec" stroke-width="1.2" stroke-opacity=".8"/>`;

  function build(container) {
    const streakRand = rng(3);
    const streaks = [];
    for (let i = 0; i < 22; i++) {
      const air = i < 6;
      streaks.push({
        y: air ? 250 + streakRand() * 110 : HORIZON + 30 + Math.pow(streakRand(), 0.8) * 290,
        phase: streakRand(),
        speed: 0.6 + streakRand() * 0.8,
        len: 0.6 + streakRand() * 0.7,
        alpha: air ? 0.35 + streakRand() * 0.25 : 0.45 + streakRand() * 0.45,
      });
    }

    container.innerHTML = `
<svg id="scene" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" role="img" aria-labelledby="sceneTitle">
  <title id="sceneTitle">The scene: a paper boat at a harbour pier at blue hour</title>
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#10151d"/><stop offset=".55" stop-color="#1b2330"/><stop offset="1" stop-color="#3a4656"/>
    </linearGradient>
    <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2d3a4a"/><stop offset=".22" stop-color="#232d3b"/><stop offset="1" stop-color="#0f141b"/>
    </linearGradient>
    <radialGradient id="moonGlow"><stop offset="0" stop-color="#efe9de" stop-opacity=".22"/><stop offset="1" stop-color="#efe9de" stop-opacity="0"/></radialGradient>
    <radialGradient id="lampGlow"><stop offset="0" stop-color="#efe9de" stop-opacity=".2"/><stop offset="1" stop-color="#efe9de" stop-opacity="0"/></radialGradient>
    <radialGradient id="vignette" cx=".5" cy=".46" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#05070a" stop-opacity=".6"/></radialGradient>
    <linearGradient id="sailShade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#a99f8e" stop-opacity=".55"/><stop offset=".45" stop-color="#efe9de" stop-opacity="0"/><stop offset="1" stop-color="#cfc6b6" stop-opacity=".35"/>
    </linearGradient>
    <linearGradient id="reflFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
    <pattern id="stripes" width="12" height="6" patternUnits="userSpaceOnUse"><rect width="12" height="4" fill="url(#reflFade2)"/></pattern>
    <linearGradient id="reflFade2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity=".6"/></linearGradient>
    <mask id="reflMask" maskContentUnits="userSpaceOnUse"><rect x="-200" y="8" width="400" height="90" fill="url(#reflFade)"/></mask>
    <mask id="reflStripes" maskContentUnits="userSpaceOnUse"><rect x="-200" y="0" width="400" height="200" fill="url(#stripes)"/></mask>
    <g id="hull">${HULL}</g>
  </defs>

  <rect width="${W}" height="${HORIZON + 2}" fill="url(#sky)"/>
  <circle cx="1150" cy="238" r="120" fill="url(#moonGlow)"/>
  <circle cx="1150" cy="238" r="20" fill="#e9e3d7"/>
  <circle cx="1158" cy="232" r="18" fill="#1a212c" opacity=".2"/>
  <g id="clouds" fill="#2b3543">
    <path d="M120 196c40-14 110-16 170-8 40-12 120-10 160 4 30 2 52 10 40 16H110c-14-4-8-10 10-12z" opacity=".55"/>
    <path d="M760 132c50-12 140-14 200-4 46-10 130-6 170 8 22 4 30 10 14 14H740c-12-6-2-14 20-18z" opacity=".38"/>
    <path d="M1320 280c36-10 100-10 150 0 30-6 80-2 100 8 12 4 8 8-6 10h-260c-10-4-2-14 16-18z" opacity=".5"/>
    <path d="M480 300c30-8 90-9 130-2 26-4 64 0 80 6 8 4 2 7-8 8H470c-8-4-4-9 10-12z" opacity=".42"/>
  </g>

  <path d="M0 350 C120 328 220 318 340 332 S560 350 680 340 S900 312 1040 326 S1260 352 1380 346 S1540 332 1600 338 L1600 384 L0 384 Z" fill="#262e3b"/>
  <path d="M0 362 C70 342 170 336 300 350 S470 374 600 384 L0 384 Z" fill="#1c2330"/>
  ${townLights()}

  <rect y="${HORIZON}" width="${W}" height="${H - HORIZON}" fill="url(#sea)"/>
  <path d="M0 ${HORIZON + 0.5}H${W}" stroke="#4a586c" stroke-width="1.2" stroke-opacity=".7"/>
  ${moonPath()}
  ${lighthouse()}
  <g id="ripples">${ripples()}</g>

  <g id="streaksBack"></g>
  <g id="buoyPos">${buoy()}</g>

  ${pier()}

  <g id="boat">
    <g id="wake" stroke="#bcc8d6" stroke-linecap="round" fill="none"></g>
    <ellipse cx="0" cy="9" rx="84" ry="6" fill="#090c11" opacity=".55"/>
    <g mask="url(#reflStripes)"><g mask="url(#reflMask)" opacity=".24"><g transform="translate(0,18) scale(1,-1)"><use href="#hull"/></g></g></g>
    <use href="#hull"/>
    <path d="M6 -40 L6 -184" stroke="#8d8476" stroke-width="2.6" stroke-linecap="round"/>
    <path id="sail" d="" fill="#efe9de"/>
    <path id="sailShadeP" d="" fill="url(#sailShade)"/>
    <path id="sailEdge" d="" fill="none" stroke="#a99f8e" stroke-width="1" stroke-opacity=".8"/>
    <path id="pennant" d="" fill="#cfc6b6"/>
  </g>

  <g id="streaksFront"></g>
  <rect y="${H - 120}" width="${W}" height="120" fill="#0b0f15" opacity=".25"/>
  <rect width="${W}" height="${H}" fill="url(#vignette)"/>
</svg>`;

    const svg = container.querySelector('svg');
    const $ = (id) => svg.getElementById ? svg.getElementById(id) : svg.querySelector('#' + id);
    const el = {
      boat: $('boat'), sail: $('sail'), shade: $('sailShadeP'), edge: $('sailEdge'), pennant: $('pennant'),
      wake: $('wake'), ripples: $('ripples'), sb: $('streaksBack'), sf: $('streaksFront'),
      buoyPos: $('buoyPos'), clouds: $('clouds'), buoy: $('buoy'), ring: $('bellRing'), ring2: $('bellRing2'),
    };

    // Streak elements: two strokes each (a long faint one and a short bright core) read as a taper.
    const streakEls = streaks.map((s, i) => {
      const g = document.createElementNS(NS, 'g');
      const a = document.createElementNS(NS, 'path');
      const b = document.createElementNS(NS, 'path');
      const w = s.y > HORIZON ? 1 + ((s.y - HORIZON) / (H - HORIZON)) * 2 : 1.2;
      for (const [p, sw, op] of [[a, w, 0.45], [b, w * 1.5, 1]]) {
        p.setAttribute('stroke', '#bcc8d6');
        p.setAttribute('stroke-width', sw.toFixed(2));
        p.setAttribute('stroke-linecap', 'round');
        p.setAttribute('fill', 'none');
        p.dataset.op = op;
        g.appendChild(p);
      }
      (s.y > 540 ? el.sf : el.sb).appendChild(g);
      return { g, a, b, s };
    });

    const BUOY_X = 1100, BUOY_Y = 536;

    function render(f) {
      // f: { wind, cum, t, bob, bellAge }
      const w = Math.max(0, Math.min(1, f.wind / 1.0));
      const ew = 1 - Math.pow(1 - w, 2); // eased
      const b = boatAt(f.cum);
      const bob = f.bob || 0;
      el.boat.setAttribute('transform', `translate(${b.x.toFixed(1)},${(b.y + bob * 2.2).toFixed(1)}) rotate(${(bob * 0.8 - ew * 2).toFixed(2)}) scale(${b.s.toFixed(3)})`);

      // Sail: luff on the mast, clew swings out and up as the wind rises, leech bellies.
      const head = [6, -176], tack = [6, -96];
      const clew = [6 + 30 + 56 * ew, -96 + (1 - ew) * 26 - ew * 4];
      const belly = 3 + 36 * ew;
      const mx = (head[0] + clew[0]) / 2, my = (head[1] + clew[1]) / 2;
      const dx = clew[0] - head[0], dy = clew[1] - head[1];
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len; // normal, pointing outward (to the right/up)
      const c1 = [mx + nx * -belly, my + ny * -belly];
      const footC = [(tack[0] + clew[0]) / 2 + 4 * ew, tack[1] + 10 * ew + 6];
      const d = `M${head[0]} ${head[1]} Q${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${clew[0].toFixed(1)} ${clew[1].toFixed(1)} Q${footC[0].toFixed(1)} ${footC[1].toFixed(1)} ${tack[0]} ${tack[1]} Z`;
      el.sail.setAttribute('d', d);
      el.shade.setAttribute('d', d);
      el.shade.setAttribute('opacity', (0.35 + 0.65 * ew).toFixed(2));
      el.edge.setAttribute('d', `M${head[0]} ${head[1]} Q${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${clew[0].toFixed(1)} ${clew[1].toFixed(1)}`);

      // Pennant at the masthead streams with the wind, hangs without it.
      const tipX = 6 + 12 + 34 * ew, tipY = -180 + (1 - ew) * 22;
      el.pennant.setAttribute('d', `M6 -184 Q${(6 + tipX) / 2} ${(-184 + tipY) / 2 - 4 * ew} ${tipX.toFixed(1)} ${tipY.toFixed(1)} Q${(6 + tipX) / 2} ${(-176 + tipY) / 2 + 2} 6 -176 Z`);

      // Wake behind the stern.
      el.wake.innerHTML = ew > 0.04
        ? `<path d="M-66 6 q-${(40 + 80 * ew).toFixed(0)} 3 -${(90 + 150 * ew).toFixed(0)} 1" stroke-width="2" stroke-opacity="${(0.5 * ew).toFixed(2)}"/><path d="M60 8 q22 -2 40 -8" stroke-width="2" stroke-opacity="${(0.5 * ew).toFixed(2)}"/><path d="M-50 12 q-50 4 -110 4" stroke-width="1.4" stroke-opacity="${(0.3 * ew).toFixed(2)}"/>`
        : '';

            el.clouds.setAttribute('transform', `translate(${(f.cum * 9).toFixed(1)},0)`);

      el.ripples.setAttribute('opacity', (0.6 + 0.4 * ew).toFixed(2));

      // Streaks travel with the wind's running sum, so they stop when the wind stops.
      for (const { a, b: core, s } of streakEls) {
        const span = W + 500;
        const x = (((s.phase + f.cum * 0.16 * s.speed + (f.t || 0) * 0.004) % 1) + 1) % 1 * span - 250;
        const L = (50 + 260 * ew) * s.len;
        const arc = -(3 + 9 * ew);
        a.setAttribute('d', `M${x.toFixed(1)} ${s.y.toFixed(1)} q${(L / 2).toFixed(1)} ${arc.toFixed(1)} ${L.toFixed(1)} 0`);
        core.setAttribute('d', `M${(x + L * 0.35).toFixed(1)} ${(s.y - 2).toFixed(1)} q${(L * 0.25).toFixed(1)} ${(arc * 0.5).toFixed(1)} ${(L * 0.5).toFixed(1)} 0`);
        const op = Math.min(1, ew * 1.25) * s.alpha;
        a.setAttribute('stroke-opacity', (op * 0.45).toFixed(3));
        core.setAttribute('stroke-opacity', (op * 0.9).toFixed(3));
      }

      // Buoy bobs; the bell rings at its cue (12.0 s) as rings on the water.
      el.buoyPos.setAttribute('transform', `translate(${BUOY_X},${(BUOY_Y - bob * 1.5).toFixed(1)}) scale(.82)`);
      const age = f.bellAge;
      for (const [ring, delay, max] of [[el.ring, 0, 1], [el.ring2, 0.45, 0.8]]) {
        const a2 = age == null ? -1 : age - delay;
        if (a2 >= 0 && a2 < 2.6) {
          const k = a2 / 2.6;
          ring.setAttribute('rx', (24 + 130 * k * max).toFixed(1));
          ring.setAttribute('ry', (4 + 16 * k * max).toFixed(1));
          ring.setAttribute('opacity', ((1 - k) * 0.6).toFixed(2));
        } else ring.setAttribute('opacity', '0');
      }
    }
    return { render, svg };
  }

  window.Scene = { build, boatAt };
})();
