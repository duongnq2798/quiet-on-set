// Turns spike runs (spike/runs/<stamp>/, gitignored) into committed test fixtures
// and the bundled sample take. Times are SDK-clock ms rebased so the first
// chest sample is t = 0. Usage: node scripts/make-fixtures.mjs
import fs from 'node:fs';
import path from 'node:path';

const RUNS = {
  run2: 'spike/runs/2026-12-19T01-49-21-474Z',
  shorts: 'spike/runs/2026-12-19T02-00-02-524Z',
};

function splitCsv(line) {
  const out = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { out.push(cell); cell = ''; } else cell += ch;
  }
  out.push(cell);
  return out;
}
const readCsv = (file) => fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/).slice(1).map(splitCsv);
const r3 = (x) => Math.round(x * 1000) / 1000;
const r4 = (x) => Math.round(x * 1e4) / 1e4;

function buildFixture(name, dir) {
  const rows = readCsv(path.join(dir, 'samples.csv')).filter((r) => r[1] === 'upper');
  const events = readCsv(path.join(dir, 'events.csv'));
  const offsets = rows.map((r) => Number(r[0]) - Number(r[2]) / 1000).sort((a, b) => a - b);
  const recvToSdk = offsets[Math.floor(offsets.length / 2)];

  const seen = new Set();
  const raw = [];
  for (const r of rows) {
    const tMs = Number(r[2]) / 1000;
    if (seen.has(tMs)) continue;
    seen.add(tMs);
    raw.push({ tMs, chest: Number(r[3]) });
  }
  raw.sort((a, b) => a.tMs - b.tMs);
  const t0 = raw[0].tMs;
  const t = (sdkMs) => r3(sdkMs - t0);
  const fromRecv = (recv) => t(Number(recv) - recvToSdk);

  const samples = raw.map((s) => ({ tMs: t(s.tMs), chest: r4(s.chest) }));
  const validation = [];
  let last = null;
  for (const e of events) {
    if (e[1] !== 'validation') continue;
    const code = Number(e[2]);
    if (code === last) continue;
    last = code;
    validation.push({ tMs: t(Number(e[4]) / 1000), code });
  }
  const keys = events
    .filter((e) => e[1] === 'key_down' || e[1] === 'key_up')
    .map((e) => ({ tMs: fromRecv(e[0]), key: e[2], down: e[1] === 'key_down' }));
  const marks = events.filter((e) => e[1] === 'phase');
  const stop = events.find((e) => e[1] === 'session_stop');
  const phases = marks.map((e, i) => ({
    name: e[2],
    startMs: fromRecv(e[0]),
    endMs: fromRecv(i + 1 < marks.length ? marks[i + 1][0] : stop[0]),
  }));
  return { name, samples, validation, keys, phases };
}

fs.mkdirSync('test/fixtures', { recursive: true });
const built = {};
for (const [name, dir] of Object.entries(RUNS)) {
  built[name] = buildFixture(name, dir);
  fs.writeFileSync(`test/fixtures/${name}.json`, JSON.stringify(built[name]));
  console.log(`${name}: ${built[name].samples.length} samples, ${built[name].validation.length} validation changes`);
}

// Sample take: 27 s of quiet breathing from short2, starting 2 s after its first sample.
const fx = built.shorts;
const p = fx.phases.find((x) => x.name === 'short2');
const first = fx.samples.find((s) => s.tMs >= p.startMs);
const from = first.tMs + 2000;
const to = from + 27000;
const codeAt = (tMs) => fx.validation.filter((v) => v.tMs <= tMs).at(-1)?.code ?? 0;
const sample = {
  note: 'SmartSpectra 3.5.0 chest trace (upperTrace) recorded on 2026-12-19 by the developer, who agreed to publish it. Numbers only, no images.',
  samples: fx.samples.filter((s) => s.tMs >= from && s.tMs < to).map((s) => ({ tMs: r3(s.tMs - from), chest: s.chest })),
  validation: [{ tMs: 0, code: codeAt(from) }, ...fx.validation.filter((v) => v.tMs > from && v.tMs < to).map((v) => ({ tMs: r3(v.tMs - from), code: v.code }))],
};
fs.mkdirSync('assets', { recursive: true });
fs.writeFileSync('assets/sample-take.json', JSON.stringify(sample));
console.log(`sample-take: ${sample.samples.length} samples`);
