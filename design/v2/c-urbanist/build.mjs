// Builds index.html from index.src.html: inlines the cut-paper harbour (seeded, so every build draws
// the same scene) and writes data.js from design/data/takes.json (numbers only, unchanged).
//   node design/v2/c/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(fs.readFileSync(path.join(here, '../../data/takes.json'), 'utf8'));
fs.writeFileSync(path.join(here, 'data.js'), `window.QOS_DATA = ${JSON.stringify(data)};\n`);

let seed = 0x5fa842a7;
const rnd = () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const f = (n) => Math.round(n * 10) / 10;

// A torn top edge from x0 to x1: a slow swell plus small jagged fibres, closed down to `bottom`.
function band(x0, x1, base, amp, freq, phase, jag, bottom, lift = 0) {
  const pts = [];
  for (let x = x0; x <= x1; x += 7) {
    const y = base + amp * Math.sin(x * freq + phase) + amp * 0.45 * Math.sin(x * freq * 2.7 + phase * 1.9) + (rnd() - 0.5) * jag - lift;
    pts.push(`${f(x)},${f(y)}`);
  }
  return `M${x0},${bottom} L${pts.join(' L')} L${x1},${bottom} Z`;
}
// A hill: a smooth hump with a torn outline.
function hill(x0, x1, base, peakX, height, width, jag, lift = 0) {
  const pts = [];
  for (let x = x0; x <= x1; x += 7) {
    const d = (x - peakX) / width;
    const y = base - height * Math.exp(-d * d) - 6 * Math.sin(x * 0.02) + (rnd() - 0.5) * jag - lift;
    pts.push(`${f(x)},${f(y)}`);
  }
  return `M${x0},${base + 40} L${pts.join(' L')} L${x1},${base + 40} Z`;
}
// A torn paper strip (cloud): top and bottom edges both torn.
function strip(x0, x1, y, h, jag) {
  const top = [], bot = [];
  for (let x = x0; x <= x1; x += 6) {
    const t = (x - x0) / (x1 - x0);
    const taper = Math.sin(Math.PI * t) ** 0.6;
    top.push(`${f(x)},${f(y + h / 2 - (h / 2) * taper + (rnd() - 0.5) * jag)}`);
    bot.unshift(`${f(x)},${f(y + h / 2 + (h / 2) * taper * 0.7 + (rnd() - 0.5) * jag)}`);
  }
  return `M${top.join(' L')} L${bot.join(' L')} Z`;
}
// A rough circle (the sun, cut with scissors).
function disc(cx, cy, r, jag) {
  const pts = [];
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 40) pts.push(`${f(cx + Math.cos(a) * (r + (rnd() - 0.5) * jag))},${f(cy + Math.sin(a) * (r + (rnd() - 0.5) * jag))}`);
  return `M${pts.join(' L')} Z`;
}
const W = 1000, H = 560;
// A torn shape and its pale fibre twin standing a little proud (the same seed draws both).
function twin(fn) {
  const keep = seed;
  const fringe = fn(2.4);
  seed = keep;
  return { fringe, body: fn(0) };
}

// Fixed slots for the wind streaks on the water: [x, y, length]; JS shows as many as the wind asks.
const streaks = [];
for (let i = 0; i < 18; i++) {
  const y = 330 + ((i * 41) % 214) + rnd() * 8;
  let x = rnd() * W;
  if (x < 320 && y < 486) x = 330 + rnd() * 640;
  streaks.push([f(x), f(y), f(40 + rnd() * 60 + (y - 330) * 0.22)]);
}
// Static ripples: short dark arcs that give the water its grain.
let ripples = '', ripplesFar = '';
for (let i = 0; i < 22; i++) {
  const y = 350 + rnd() * 200, x = rnd() * W, l = 10 + (y - 340) * 0.09 + rnd() * 8;
  if (x < 300 && y < 486) continue;
  const r = `<path class="s-ripple" d="M${f(x)},${f(y)} q${f(l / 2)},${f(-l / 5)} ${f(l)},0"/>`;
  if (y < 468) ripplesFar += r; else if (y > 492) ripples += r;
}

const sea = [
  ['s-sea1', 300, 2.2, 0.011, 0.4, 2],
  ['s-sea2', 334, 4, 0.009, 1.3, 2.6],
  ['s-sea3', 388, 6, 0.0078, 2.1, 3],
  ['s-sea4', 478, 8, 0.0062, 0.7, 3.4],
].map(([cls, base, amp, fr, ph, jag]) => ({ cls, ...twin((lift) => band(-10, W + 10, base, amp, fr, ph, jag, H + 10, lift)) }));
const ridge = twin((lift) => hill(-10, W + 10, 300, 470, 30, 420, 2, lift));
const hillL = twin((lift) => hill(-10, 470, 300, 140, 70, 190, 2.4, lift));
const hillR = twin((lift) => hill(540, W + 10, 300, 880, 92, 150, 2.4, lift));
const sun = disc(790, 138, 52, 2.2);
const clouds = [strip(80, 350, 92, 24, 2.2), strip(460, 630, 176, 16, 2), strip(830, 970, 70, 12, 1.8)];

// Houses on the left headland, set on the hill's smooth line.
const hillY = (x) => 300 - 70 * Math.exp(-(((x - 140) / 190) ** 2)) - 6 * Math.sin(x * 0.02);
const houses = [[66, 20, 16, 's-roof1'], [98, 28, 21, 's-roof2'], [136, 18, 15, 's-roof3'], [168, 26, 19, 's-roof1'], [206, 20, 15, 's-roof2']]
  .map(([x, w, h, roof]) => {
    const y = f(hillY(x + w / 2) + 5);
    return `<g transform="translate(${x} ${y})"><rect class="s-card" x="0" y="${-h}" width="${w}" height="${h}" rx="1.5"/>`
      + `<path class="${roof}" d="M-2,${-h} L${w / 2},${-h - w * 0.42} L${w + 2},${-h} Z"/>`
      + `<rect class="s-ink2" x="${f(w * 0.3)}" y="${f(-h * 0.62)}" width="${f(w * 0.18)}" height="${f(h * 0.3)}" rx="1"/></g>`;
  }).join('');

// Lighthouse on the right headland.
const lh = `<g class="s-shadow-s" transform="translate(880 218)">
  <path class="s-card" d="M-12,0 L-7.5,-70 L7.5,-70 L12,0 Z"/>
  <path class="s-ink" d="M-10,-26 L-8.9,-42 L8.9,-42 L10,-26 Z"/>
  <rect class="s-ink" x="-9.5" y="-76" width="19" height="6" rx="1.5"/>
  <rect class="s-pear" x="-5.5" y="-87" width="11" height="11" rx="2"/>
  <path class="s-ink" d="M-8.5,-87 L0,-97 L8.5,-87 Z"/>
</g>`;

// The pier: a kraft deck on posts, at the left.
let planks = '';
for (let x = 12; x < 290; x += 36) planks += `<rect class="s-kraft-dk" x="${x}" y="379" width="1.6" height="16"/>`;
let posts = '';
for (const x of [18, 96, 174, 252]) posts += `<rect class="s-kraft-dk" x="${x}" y="392" width="17" height="150" rx="3"/>`;
const pier = `<g class="s-shadow">${posts}
  <rect class="s-kraft" x="-20" y="376" width="312" height="20" rx="4"/>${planks}
  <rect class="s-kraft-dk" x="-20" y="392" width="312" height="4"/>
  <rect class="s-ink2" x="254" y="360" width="16" height="18" rx="5"/>
  <rect class="s-ink2" x="250" y="358" width="24" height="6" rx="3"/>
  <path class="s-rope" d="M262,366 C250,390 236,388 230,378"/>
</g>`;

// The buoy with its bell, further out; the boat passes in front of it at the bell cue.
const buoy = `<g class="s-shadow-s" transform="translate(596 362) scale(0.82)">
  <path class="s-pear" d="M-17,0 L-11,-36 L11,-36 L17,0 Z"/>
  <path class="s-ink" d="M-14.2,-17 L-13.1,-24 L13.1,-24 L14.2,-17 Z"/>
  <path class="s-ink-line" d="M-9,-36 L0,-58 L9,-36"/>
  <g id="bell" transform="rotate(0 0 -58)"><path class="s-ink" d="M-6,-44 C-6,-52 -4,-56 0,-56 C4,-56 6,-52 6,-44 L8,-42 L-8,-42 Z"/><circle class="s-ink" cx="0" cy="-40" r="2"/></g>
</g>`;

// The paper boat. Origin = waterline centre; the sail, its shade, the crease and the pennant are redrawn by app.js.
const boat = `<g id="boat" transform="translate(390 452)">
  <ellipse class="s-sea-shadow" cx="8" cy="5" rx="104" ry="8"/>
  <g class="s-shadow">
    <rect class="s-mast" x="0.5" y="-238" width="4" height="144" rx="2"/>
    <path id="pennant" class="s-pear" d="M3,-236 L3,-226 L12,-219 Z"/>
    <path id="sail" class="s-card" d="M5,-226 L5,-112 Q25,-109 44,-110 Q11,-169 5,-226 Z"/>
    <path id="sail-shade" class="s-sail-shade" d="M5,-226 L5,-112 Z" opacity="0"/>
    <path id="sail-crease" class="s-fold" d="M6,-200 L36,-118"/>
    <path class="s-card" d="M-92,-34 L92,-34 L62,2 L-62,2 Z"/>
    <path class="s-card-shade" d="M8,-34 L92,-34 L62,2 L14,2 Z"/>
    <path class="s-card" d="M-54,-34 L2,-100 L2,-34 Z"/>
    <path class="s-card-shade" d="M2,-100 L58,-34 L2,-34 Z"/>
    <path class="s-fold" d="M-92,-34 L92,-34 M2,-100 L2,-34 M-62,2 L-40,-34 M62,2 L40,-34"/>
  </g>
</g>`;

const streakMarkup = streaks.map(([x, y, l], i) => `<line class="s-streak" data-i="${i}" x1="${x}" y1="${y}" x2="${f(x + l)}" y2="${y}"/>`).join('');
const pair = (p, cls, extra = '') => `<path class="s-fringe" d="${p.fringe}"/><path class="${cls}${extra}" d="${p.body}"/>`;

const svg = `<svg class="scene-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" role="img" aria-labelledby="scene-title scene-desc" focusable="false">
  <desc id="scene-desc">Cut-paper harbour: a paper boat by the pier, a buoy with a bell, houses and a lighthouse on the headlands. The sail fills and streaks run on the water only when the take has wind.</desc>
  <defs><linearGradient id="sky-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="st-sky"/><stop offset="0.55" class="st-sky-low"/></linearGradient></defs>
  <rect fill="url(#sky-g)" width="${W}" height="${H}"/>
  <path class="s-sun s-shadow-s" d="${sun}"/>
  <g class="s-shadow-s">${clouds.map((c) => `<path class="s-card" d="${c}"/>`).join('')}</g>
  ${pair(ridge, 's-mist')}
  ${pair(hillR, 's-hill1', ' s-shadow-s')}
  ${lh}
  ${pair(hillL, 's-hill2', ' s-shadow-s')}
  <g class="s-shadow-s">${houses}</g>
  ${pair(sea[0], 's-sea1', ' s-shadow')}
  ${pair(sea[1], 's-sea2', ' s-shadow')}
  ${buoy}
  ${pair(sea[2], 's-sea3', ' s-shadow')}
  <g>${ripplesFar}</g>
  ${pier}
  ${boat}
  ${pair(sea[3], 's-sea4', ' s-shadow')}
  <g>${ripples}</g>
  <g id="streaks">${streakMarkup}</g>
</svg>`;

const src = fs.readFileSync(path.join(here, 'index.src.html'), 'utf8');
fs.writeFileSync(path.join(here, 'index.html'), src.replace('<!--@scene-->', svg));
console.log('built index.html and data.js');
