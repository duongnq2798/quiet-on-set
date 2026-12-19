// Builds a synthetic run with KNOWN answers so analyze.js can be checked
// before anyone spends camera time. Known truth:
//   upper = inverted chest motion, 200 ms algorithmic lag, packets every 500 ms
//   lower = upright, noisier; shoulder rolls disturb lower (0.8 x breath) but not upper (0.2 x)
//   covers: SDK reports code 1 after 600 ms, OK again 1500 ms after uncover, no samples while covered
const fs = require('fs'); const path = require('path');
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const dir = path.join(__dirname, 'runs', 'fake-known-answers'); fs.mkdirSync(dir, { recursive: true });
const T0 = 1_766_000_000_000; const ev = [['recv_ms', 'type', 'a', 'b', 'c']]; const smp = [['recv_ms', 'kind', 'ts_us', 'value', 'stable', 'confidence']];
const phases = [['warmup', 0], ['breath', 45], ['shoulder', 135], ['talk', 180], ['cover', 210]]; const STOP = 256;
ev.push([T0, 'cameras', 1, 'Integrated Camera', '']); ev.push([T0, 'session_start', '3.5.0', '', '']);
for (const [n, s] of phases) ev.push([T0 + s * 1000, 'phase', n, '', '']);
// breathing schedule (seconds)
const inhales = []; let t = 1;
while (t < STOP) { const inh = 1.2 + rnd() * 1.3; const exh = 1.5 + rnd() * 1.5; inhales.push([t, t + inh]); t += inh + exh; }
const holds = []; const rTimes = [140, 148, 156, 164, 172];
for (const r of rTimes) holds.push([r - 0.5, r + 3.5]);
const inHold = (s) => holds.some(([a, b]) => s >= a && s < b);
const covers = [[214.3, 221.2], [229.2, 236.1], [244.3, 251.1]];
const inCover = (s) => covers.some(([a, b]) => s >= a && s < b);
// chest position by integrating velocity
const dt = 1 / 30; const pos = []; let p = 0;
for (let s = 0; s < STOP; s += dt) {
  let v = 0;
  if (!inHold(s)) { const isIn = inhales.some(([a, b]) => s >= a && s < b); v = isIn ? 1 : -0.8; }
  p += v * dt; p *= 0.995; pos.push(p);
}
const posAt = (s) => pos[Math.max(0, Math.min(pos.length - 1, Math.round(s / dt)))];
const bump = (s, k) => rTimes.reduce((acc, r) => acc + (s >= r && s < r + 1 ? k * Math.sin(Math.PI * (s - r)) : 0), 0);
let pending = [];
for (let s = 0; s < STOP; s += dt) {
  if (s > 2 && !inCover(s)) {
    const ts = Math.round((T0 + s * 1000) * 1000);
    const stable = s > 32 ? 1 : 0;
    pending.push(['upper', ts, -posAt(s - 0.2) + bump(s, 0.3) + (rnd() - 0.5) * 0.05, stable, '']);
    pending.push(['lower', ts, 0.6 * posAt(s - 0.2) + bump(s, 1.2) + (rnd() - 0.5) * 0.15, stable, '']);
  }
  if (Math.round(s / dt) % 15 === 0 && pending.length) {
    const recv = T0 + s * 1000 + 100;
    for (const r of pending) smp.push([recv, ...r]);
    ev.push([recv, 'metrics_event', pending.length / 2, pending.length / 2, '']);
    pending = [];
  }
}
for (let s = 0; s < STOP; s++) ev.push([T0 + s * 1000, 'fps', 30, 0, '']);
for (const [a, b] of inhales) if (a >= 46 && b < 134) { ev.push([T0 + a * 1000, 'key_down', 'Space', '', '']); ev.push([T0 + b * 1000, 'key_up', 'Space', '', '']); }
for (const r of rTimes) ev.push([T0 + r * 1000, 'key_down', 'R', '', ''], [T0 + r * 1000 + 120, 'key_up', 'R', '', '']);
ev.push([T0 + 1000, 'validation', 0, '', '']);
for (const [a, b] of covers) {
  ev.push([T0 + a * 1000, 'key_down', 'C', '', ''], [T0 + b * 1000, 'key_up', 'C', '', '']);
  ev.push([T0 + a * 1000 + 600, 'validation', 1, 'no face', ''], [T0 + b * 1000 + 1500, 'validation', 0, '', '']);
}
ev.push([T0 + STOP * 1000, 'session_stop', '', '', '']);
ev.sort((x, y) => (x[0] === 'recv_ms' ? -1 : y[0] === 'recv_ms' ? 1 : x[0] - y[0]));
fs.writeFileSync(path.join(dir, 'events.csv'), ev.map((r) => r.join(',')).join('\n') + '\n');
fs.writeFileSync(path.join(dir, 'samples.csv'), smp.map((r) => r.join(',')).join('\n') + '\n');
fs.writeFileSync(path.join(dir, 'net.csv'), '\uFEFFtime_ms,pid,proc,remote_address,remote_port,state\n' + [3, 4, 70, 130].map((s) => `${T0 + s * 1000},100,electron,203.0.113.5,443,Established`).join('\n') + '\n');
fs.writeFileSync(path.join(dir, 'dns.csv'), '"Entry","Data"\n"api.example.test","203.0.113.5"\n');
console.log(dir, 'inhales marked:', inhales.filter(([a, b]) => a >= 46 && b < 134).length);
