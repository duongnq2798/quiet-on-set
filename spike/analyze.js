// Reads one probe run (default: newest in runs/) and writes summary.md.
// Usage: node analyze.js [runDir]
// All latencies use receive time in this process (what a player would feel),
// with the SDK's own sample timestamps reported alongside.

const fs = require('fs');
const path = require('path');

// ---------- io ----------
function parseCsv(file) {
  if (!fs.existsSync(file)) return [];
  const text = fs.readFileSync(file, 'utf8').replace(/﻿/g, '');
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = [];
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i]])));
}

// ---------- math ----------
const median = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pct = (a, p) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const std = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((v) => (v - m) ** 2))); };
const f = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : 'n/a');

// Resample (t, v) points onto a uniform grid by linear interpolation.
function resample(points, t0, t1, hz) {
  const out = []; const dt = 1000 / hz; let j = 0;
  for (let t = t0; t <= t1; t += dt) {
    while (j < points.length - 2 && points[j + 1].t < t) j++;
    const a = points[j]; const b = points[j + 1] || a;
    if (!a || t < points[0].t || t > points[points.length - 1].t) { out.push(NaN); continue; }
    const w = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
    out.push(a.v + (b.v - a.v) * Math.min(1, Math.max(0, w)));
  }
  return out;
}
function movingAvg(x, n) {
  const out = new Array(x.length).fill(NaN); const h = Math.floor(n / 2);
  for (let i = 0; i < x.length; i++) {
    let s = 0; let c = 0;
    for (let k = i - h; k <= i + h; k++) if (k >= 0 && k < x.length && Number.isFinite(x[k])) { s += x[k]; c++; }
    out[i] = c ? s / c : NaN;
  }
  return out;
}
function pearson(a, b) {
  const pa = []; const pb = [];
  for (let i = 0; i < a.length; i++) if (Number.isFinite(a[i]) && Number.isFinite(b[i])) { pa.push(a[i]); pb.push(b[i]); }
  if (pa.length < 20) return NaN;
  const ma = mean(pa); const mb = mean(pb); let n = 0; let da = 0; let db = 0;
  for (let i = 0; i < pa.length; i++) { n += (pa[i] - ma) * (pb[i] - mb); da += (pa[i] - ma) ** 2; db += (pb[i] - mb) ** 2; }
  return n / Math.sqrt(da * db || 1);
}

// ---------- load ----------
const runsDir = path.join(__dirname, 'runs');
const runDir = process.argv[2] || (fs.existsSync(runsDir)
  ? path.join(runsDir, fs.readdirSync(runsDir).filter((d) => fs.statSync(path.join(runsDir, d)).isDirectory()).sort().pop() || '')
  : '');
if (!runDir || !fs.existsSync(path.join(runDir, 'events.csv'))) { console.error('Không tìm thấy lượt đo nào.'); process.exit(1); }

const events = parseCsv(path.join(runDir, 'events.csv')).map((e) => ({ ...e, t: +e.recv_ms }));
const rawSamples = parseCsv(path.join(runDir, 'samples.csv')).map((s) => ({
  t: +s.recv_ms, kind: s.kind, ts: +s.ts_us, v: +s.value, stable: s.stable === '1', conf: s.confidence === '' ? NaN : +s.confidence,
}));
// Each metrics packet may repeat earlier samples; keep the first receipt of each (kind, ts).
const seen = new Set(); const samples = [];
for (const s of rawSamples) { const k = `${s.kind}|${s.ts}`; if (!seen.has(k)) { seen.add(k); samples.push(s); } }
const byKind = (k) => samples.filter((s) => s.kind === k).sort((a, b) => a.ts - b.ts);
const traces = { upper: byKind('upper'), lower: byKind('lower') };
const rates = byKind('rate');

const t0 = events.find((e) => e.type === 'session_start')?.t ?? events[0].t;
const tStop = events.find((e) => e.type === 'session_stop')?.t ?? events[events.length - 1].t;
const phaseEvents = events.filter((e) => e.type === 'phase');
const phases = {};
phaseEvents.forEach((e, i) => { phases[e.a] = { from: e.t, to: phaseEvents[i + 1]?.t ?? tStop }; });
const keySpans = (key) => {
  const out = []; let open = null;
  for (const e of events) {
    if (e.a !== key) continue;
    if (e.type === 'key_down') open = e.t;
    if (e.type === 'key_up' && open !== null) { out.push({ from: open, to: e.t }); open = null; }
  }
  return out;
};
const inPhase = (t, name) => phases[name] && t >= phases[name].from && t < phases[name].to;
const lines = [];
const out = (s = '') => lines.push(s);

// ---------- 1. throughput and warm-up ----------
out(`# Kết quả phép thử · ${path.basename(runDir)}`);
out();
const cams = events.find((e) => e.type === 'cameras');
out(`Camera: ${cams ? cams.b : 'n/a'} · Phiên dài ${f((tStop - t0) / 1000, 0)} s`);
out();
out('## 1. Tốc độ và khởi động');
const metricsEvents = events.filter((e) => e.type === 'metrics_event');
const fps = events.filter((e) => e.type === 'fps' && +e.a > 0).map((e) => +e.a);
const firstUpper = traces.upper[0];
const firstStable = traces.upper.find((s) => s.stable);
const firstRateConf = rates.find((s) => s.conf > 0);
const activeSec = traces.upper.length > 1 ? (traces.upper[traces.upper.length - 1].t - firstUpper.t) / 1000 : NaN;
const recvMinusTs = traces.upper.map((s) => s.t - s.ts / 1000);
const stats = {
  fps: median(fps),
  metricsHz: metricsEvents.length / ((tStop - t0) / 1000),
  upperHz: traces.upper.length / activeSec,
  lowerHz: traces.lower.length / activeSec,
  firstUpper: firstUpper ? (firstUpper.t - t0) / 1000 : NaN,
  firstStable: firstStable ? (firstStable.t - t0) / 1000 : NaN,
  firstRateConf: firstRateConf ? (firstRateConf.t - t0) / 1000 : NaN,
  pipelineMed: median(recvMinusTs),
  pipelineP90: pct(recvMinusTs, 0.9),
};
out(`| Chỉ số | Giá trị |`);
out(`|---|---:|`);
out(`| Khung hình gửi vào SDK mỗi giây (trung vị) | ${f(stats.fps, 1)} |`);
out(`| Gói metrics mỗi giây | ${f(stats.metricsHz, 2)} |`);
out(`| Mẫu ngực / bụng mỗi giây (không trùng) | ${f(stats.upperHz, 1)} / ${f(stats.lowerHz, 1)} |`);
out(`| Từ lúc bật tới mẫu ngực đầu tiên | ${f(stats.firstUpper, 1)} s |`);
out(`| Từ lúc bật tới mẫu ngực "stable" đầu tiên | ${f(stats.firstStable, 1)} s |`);
out(`| Từ lúc bật tới nhịp thở có confidence > 0 | ${f(stats.firstRateConf, 1)} s |`);
out(`| Trễ giữa thời điểm mẫu và lúc app nhận (trung vị / p90) | ${f(stats.pipelineMed, 0)} / ${f(stats.pipelineP90, 0)} ms |`);
out();

// ---------- 2. breath phase: lag, polarity, onset hits ----------
const HZ = 20;
function phaseSignals(name, timeBase) {
  const ph = phases[name]; if (!ph) return null;
  const res = {};
  for (const kind of ['upper', 'lower']) {
    const pts = traces[kind].map((s) => ({ t: timeBase === 'recv' ? s.t : s.ts / 1000, v: s.v })).sort((a, b) => a.t - b.t);
    const pad = 8000;
    const raw = resample(pts, ph.from - pad, ph.to + pad, HZ);
    const base = movingAvg(raw, 6 * HZ);
    const detr = raw.map((v, i) => v - base[i]);
    const smooth = movingAvg(detr, Math.round(0.25 * HZ));
    const deriv = smooth.map((v, i) => (i > 0 && i < smooth.length - 1 ? (smooth[i + 1] - smooth[i - 1]) * HZ / 2 : NaN));
    const skip = pad / (1000 / HZ);
    res[kind] = { detr: detr.slice(skip), deriv: deriv.slice(skip), padDeriv: deriv, padDetr: detr, gridT0: ph.from - pad };
  }
  return res;
}
const idxAt = (gridT0, t) => Math.round((t - gridT0) / (1000 / HZ));

// Ground-truth window: every Space press in warmup or breath (testers sometimes start early).
const spaceSpans = keySpans('Space').filter((s) => inPhase(s.from, 'breath') || inPhase(s.from, 'warmup'));
const breath = phases.breath && spaceSpans.length
  ? { from: Math.min(phases.breath.from, spaceSpans[0].from - 1000), to: phases.breath.to } : phases.breath;
if (breath) phases.keyed = breath;
out('## 2. Pha hít vào = giữ Space');
out(`Số lần hít vào được đánh dấu: **${spaceSpans.length}**`);
out();
const breathResult = {};
if (breath && spaceSpans.length >= 3) {
  for (const base of ['recv', 'ts']) {
    const sig = phaseSignals('keyed', base);
    const nGrid = sig.upper.deriv.length;
    const key = new Array(nGrid).fill(0);
    for (const s of spaceSpans) for (let i = idxAt(breath.from, s.from); i <= idxAt(breath.from, s.to); i++) if (i >= 0 && i < nGrid) key[i] = 1;
    for (const kind of ['upper', 'lower']) {
      let best = { r: 0, lag: NaN };
      // Clip derivative spikes (motion artifacts) at the 90th percentile so a few jumps cannot dominate.
      const lim = pct(sig[kind].deriv.filter(Number.isFinite).map(Math.abs), 0.9);
      const clipped = sig[kind].padDeriv.map((v) => (Number.isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : v));
      for (let lagMs = -1000; lagMs <= 4000; lagMs += 50) {
        const off = Math.round(lagMs / (1000 / HZ));
        const shifted = key.map((_, i) => clipped[idxAt(sig[kind].gridT0, breath.from) + i + off]);
        const r = pearson(shifted, key);
        if (Math.abs(r) > Math.abs(best.r)) best = { r, lag: lagMs };
      }
      breathResult[`${kind}_${base}`] = best;
    }
  }
  // Onset hits on receive time, polarity from the cross-correlation.
  const sig = phaseSignals('keyed', 'recv');
  out('| Đường | Tương quan đỉnh với phím | Độ trễ theo lúc nhận | Độ trễ theo timestamp SDK | Bắt được hơi hít trong 1 s | Độ trễ phản hồi (trung vị) |');
  out('|---|---:|---:|---:|---:|---:|');
  for (const kind of ['upper', 'lower']) {
    const xr = breathResult[`${kind}_recv`]; const xt = breathResult[`${kind}_ts`];
    const pol = Math.sign(xr.r) || 1;
    const d = sig[kind].padDeriv.map((v) => v * pol);
    const inPh = d.slice(idxAt(sig[kind].gridT0, breath.from), idxAt(sig[kind].gridT0, breath.to)).filter(Number.isFinite);
    const thr = 0.3 * pct(inPh.map(Math.abs), 0.9);
    const lat = [];
    for (const s of spaceSpans) {
      let hit = NaN;
      for (let t = s.from - 200; t <= s.from + 3000; t += 1000 / HZ) {
        const v = d[idxAt(sig[kind].gridT0, t)];
        if (Number.isFinite(v) && v > thr) { hit = t - s.from; break; }
      }
      lat.push(hit);
    }
    const hits = lat.filter((v) => Number.isFinite(v) && v <= 1000).length;
    // Direction accuracy per half-cycle (chance = 50%): after shifting by the measured lag, does the
    // trace move the inhale way during each inhale and the other way during each exhale?
    const lagMs = Number.isFinite(xr.lag) ? xr.lag : 0;
    const meanD = (a, b) => { const seg = d.slice(idxAt(sig[kind].gridT0, a + lagMs), idxAt(sig[kind].gridT0, b + lagMs)).filter(Number.isFinite); return seg.length ? mean(seg) : NaN; };
    let right = 0; let total = 0;
    spaceSpans.forEach((sp, i) => {
      const inh = meanD(sp.from, sp.to); if (Number.isFinite(inh)) { total++; if (inh > 0) right++; }
      const next = spaceSpans[i + 1];
      if (next && next.from - sp.to < 8000) { const exh = meanD(sp.to, next.from); if (Number.isFinite(exh)) { total++; if (exh < 0) right++; } }
    });
    breathResult[`${kind}_dirAcc`] = total ? right / total : NaN;
    const nullHits = `${right}/${total}`;
    breathResult[`${kind}_hits`] = hits; breathResult[`${kind}_lat`] = median(lat.filter(Number.isFinite));
    breathResult[`${kind}_pol`] = pol; breathResult[`${kind}_thr`] = thr;
    out(`| ${kind === 'upper' ? 'Ngực' : 'Bụng'} | ${f(xr.r)} (${pol > 0 ? 'hít vào làm sóng đi lên' : 'hít vào làm sóng đi xuống'}) | ${f(xr.lag, 0)} ms | ${f(xt.lag, 0)} ms | ${hits}/${spaceSpans.length} · đúng chiều từng nửa nhịp ${nullHits} | ${f(breathResult[`${kind}_lat`], 0)} ms |`);
  }
  out();
  out('Tương quan: so đạo hàm sóng (đã bỏ trôi nền 6 s) với tín hiệu phím, quét độ trễ từ −1 s tới +4 s. "Bắt được" = đạo hàm vượt 30% mức p90 theo đúng chiều hít vào trong 1 s sau khi nhấn Space.');
} else out('Không đủ dữ liệu (cần ít nhất 3 lần giữ Space trong pha 2).');
out();

// Typical breath excursion, used as the yardstick for false triggers.
function breathAmplitude(kind) {
  if (!breath || spaceSpans.length < 3) return NaN;
  const sig = phaseSignals('keyed', 'recv');
  const amps = [];
  for (let i = 0; i + 1 < spaceSpans.length; i++) {
    const a = idxAt(sig[kind].gridT0, spaceSpans[i].from); const b = idxAt(sig[kind].gridT0, spaceSpans[i + 1].from);
    const seg = sig[kind].padDetr.slice(a, b).filter(Number.isFinite);
    if (seg.length) amps.push(Math.max(...seg) - Math.min(...seg));
  }
  return median(amps);
}

// ---------- 3. shoulder rolls while holding breath ----------
out('## 3. Xoay vai khi nín thở');
const rMarks = events.filter((e) => e.type === 'key_down' && e.a === 'R' && inPhase(e.t, 'shoulder')).map((e) => e.t);
const shoulder = { falseHits: {} };
if (rMarks.length && phases.shoulder) {
  const sig = phaseSignals('shoulder', 'recv');
  out('| Đường | Biên độ một hơi thở (pha 2) | Dao động sau mỗi lần xoay, chia cho biên độ hơi thở | Số lần > 0,5 |');
  out('|---|---:|---|---:|');
  for (const kind of ['upper', 'lower']) {
    const amp = breathAmplitude(kind);
    const ratios = rMarks.map((t) => {
      const seg = sig[kind].padDetr.slice(idxAt(sig[kind].gridT0, t), idxAt(sig[kind].gridT0, t + 2000)).filter(Number.isFinite);
      return seg.length ? (Math.max(...seg) - Math.min(...seg)) / amp : NaN;
    });
    shoulder.falseHits[kind] = ratios.some((r) => !Number.isFinite(r)) ? NaN : ratios.filter((r) => r > 0.5).length;
    out(`| ${kind === 'upper' ? 'Ngực' : 'Bụng'} | ${f(amp, 3)} | ${ratios.map((r) => f(r)).join(' · ')} | ${shoulder.falseHits[kind]}/${rMarks.length} |`);
  }
  out();
  out('Đo trong 2 s sau khi bấm R. Người thử đang nín thở nên dao động ở đây chủ yếu do cử động vai. Tỷ lệ > 0,5 nghĩa là cử động tạo dao động bằng hơn nửa một hơi thở, đủ để làm "gió" nổi lên nhầm.');
} else out('Không có lần bấm R nào trong pha 3.');
out();

// ---------- 4. talking ----------
out('## 4. Đọc to');
if (phases.talk && breath) {
  const talk = phaseSignals('talk', 'recv'); const br = phaseSignals('keyed', 'recv');
  out('| Đường | Độ lệch chuẩn khi đọc / khi thở theo phím |');
  out('|---|---:|');
  for (const kind of ['upper', 'lower']) {
    const a = std(talk[kind].detr.filter(Number.isFinite)); const b = std(br[kind].detr.filter(Number.isFinite));
    out(`| ${kind === 'upper' ? 'Ngực' : 'Bụng'} | ${f(a / b)} |`);
  }
  out();
  out('Khi đọc to, người ta vẫn lấy hơi giữa các câu. Tỷ lệ gần 1 là bình thường. Tỷ lệ lớn hơn 2 cho thấy cử động khi nói làm nhiễu sóng.');
} else out('Thiếu pha 4 hoặc pha 2.');
out();

// ---------- 5. covering the camera ----------
out('## 5. Che camera');
const covers = keySpans('C').filter((s) => inPhase(s.from, 'cover'));
const validations = events.filter((e) => e.type === 'validation').map((e) => ({ t: e.t, code: +e.a, hint: e.b }));
const coverRows = [];
for (const c of covers) {
  const notOk = validations.find((v) => v.t >= c.from - 300 && v.code !== 0);
  const okAgain = validations.find((v) => v.t >= c.to && v.code === 0);
  const during = traces.upper.filter((s) => s.t > c.from + 2000 && s.t < c.to);
  coverRows.push({
    detect: notOk && notOk.t <= c.to ? notOk.t - c.from : NaN,
    code: notOk && notOk.t <= c.to ? `${notOk.code} ${notOk.hint || ''}`.trim() : 'không báo',
    recover: okAgain ? okAgain.t - c.to : NaN,
    samplesDuring: during.length,
    stableDuring: during.filter((s) => s.stable).length,
  });
}
if (coverRows.length) {
  out('| Lần | SDK báo sau | Mã báo | Mẫu ngực vẫn tới (sau 2 s đầu) | Trong đó "stable" | Báo OK lại sau khi mở |');
  out('|---:|---:|---|---:|---:|---:|');
  coverRows.forEach((r, i) => out(`| ${i + 1} | ${f(r.detect, 0)} ms | ${r.code} | ${r.samplesDuring} | ${r.stableDuring} | ${f(r.recover, 0)} ms |`));
} else out('Không có lần giữ C nào trong pha 5.');
out();

// ---------- 6. validation, errors, insight ----------
out('## 6. Trạng thái kiểm tra, lỗi và insight');
const vCount = {};
for (const v of validations) vCount[v.code] = (vCount[v.code] || 0) + 1;
out(`Số lần mỗi mã validation: ${Object.entries(vCount).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'không có'}`);
// Share of time the SDK reported OK, per phase (validation fires about once per frame).
const okShare = {};
for (const name of Object.keys(phases)) {
  const vs = validations.filter((v) => inPhase(v.t, name));
  okShare[name] = vs.length ? vs.filter((v) => v.code === 0).length / vs.length : NaN;
}
out(`Tỷ lệ thời gian SDK báo OK theo pha: ${Object.entries(okShare).map(([k, v]) => `${k} ${f(v * 100, 0)}%`).join(' · ')}`);
out(`Số mẫu không trùng: ngực ${traces.upper.length} · bụng ${traces.lower.length} · nhịp thở ${rates.length}`);
const errors = events.filter((e) => e.type === 'error');
out(`Lỗi: ${errors.length ? errors.map((e) => `${e.a} ${e.b}`).join(' · ') : 'không có'}`);
const insights = events.filter((e) => e.type === 'insight');
out(`Sự kiện insight (LLM): **${insights.length}**${insights.length ? ` · lúc ${insights.map((e) => f((e.t - t0) / 1000, 0) + ' s').join(', ')}` : ''}`);
out();

// ---------- 6b. short SDK sessions (insight check) ----------
const shorts = Object.keys(phases).filter((k) => /^short\d+$/.test(k));
if (shorts.length) {
  out('## 6b. Phiên SDK ngắn (kiểm tra insight)');
  out('| Phiên | SDK chạy (từ trạng thái "đang chạy" tới lúc tắt) | Mẫu ngực | Nhịp thở có confidence > 0 đầu tiên | Insight |');
  out('|---|---:|---:|---:|---:|');
  for (const k of shorts) {
    const ph = phases[k];
    const runAt = events.find((e) => e.type === 'status' && e.a === '3' && e.t >= ph.from && e.t < ph.to)?.t;
    const stopAt = events.find((e) => e.type === 'sdk_stop' && e.t >= ph.from)?.t;
    const ups = traces.upper.filter((x) => x.t >= ph.from && x.t < ph.to).length;
    const conf = rates.find((x) => x.t >= ph.from && x.t < ph.to && x.conf > 0);
    const ins = insights.filter((e) => e.t >= ph.from && e.t < ph.to);
    out(`| ${k} | ${runAt && stopAt ? f((stopAt - runAt) / 1000, 1) + ' s' : 'n/a'} | ${ups} | ${conf && runAt ? f((conf.t - runAt) / 1000, 1) + ' s sau khi chạy' : 'không có'} | ${ins.length}${ins.length ? ` (lúc ${ins.map((e) => f((e.t - runAt) / 1000, 0) + ' s').join(', ')})` : ''} |`);
  }
  out();
}

// ---------- 7. network ----------
out('## 7. Kết nối mạng của tiến trình Electron');
const net = parseCsv(path.join(runDir, 'net.csv')).map((n) => ({ t: +n.time_ms, pid: n.pid, addr: n.remote_address, port: n.remote_port, state: n.state }));
const dns = parseCsv(path.join(runDir, 'dns.csv'));
const names = {};
for (const d of dns) if (d.Data) (names[d.Data] = names[d.Data] || new Set()).add(d.Entry);
const endpoints = {};
for (const n of net) {
  const k = `${n.addr}:${n.port}`;
  const e = endpoints[k] || (endpoints[k] = { addr: n.addr, port: n.port, first: n.t, last: n.t, obs: 0, pids: new Set(), states: new Set() });
  e.first = Math.min(e.first, n.t); e.last = Math.max(e.last, n.t); e.obs++; e.pids.add(n.pid); e.states.add(n.state);
}
const eps = Object.values(endpoints).sort((a, b) => a.first - b.first);
if (eps.length) {
  out('| Địa chỉ | Tên miền (DNS cache) | Thấy lần đầu | Lần cuối | Số lần quan sát | Trạng thái |');
  out('|---|---|---:|---:|---:|---|');
  for (const e of eps) out(`| ${e.addr}:${e.port} | ${names[e.addr] ? [...names[e.addr]].join(', ') : '?'} | ${f((e.first - t0) / 1000, 0)} s | ${f((e.last - t0) / 1000, 0)} s | ${e.obs} | ${[...e.states].join(', ')} |`);
} else out('Không quan sát được kết nối TCP nào (có thể kết nối quá ngắn so với chu kỳ quét 0,4 s).');
out();

// ---------- verdict ----------
out('## Đối chiếu với ngưỡng trong 03-insights');
const best = ['upper', 'lower'].map((k) => ({ k, hits: breathResult[`${k}_hits`] ?? 0 })).sort((a, b) => b.hits - a.hits)[0];
const n = spaceSpans.length || 1;
const hitOk = best.hits / n >= 0.8;
const shoulderOk = (shoulder.falseHits[best.k] ?? Infinity) <= Math.max(1, Math.floor(rMarks.length / 5));
const coverOk = coverRows.length >= 3 && coverRows.every((r) => Number.isFinite(r.detect));
out(`- Bắt hơi hít trong 1 s ≥ 80%: ${hitOk ? 'ĐẠT' : 'CHƯA ĐẠT'} (tốt nhất: ${best.k === 'upper' ? 'ngực' : 'bụng'} ${best.hits}/${spaceSpans.length})`);
out(`- Xoay vai báo nhầm ≤ 1/5 (cùng đường ${best.k === 'upper' ? 'ngực' : 'bụng'}): ${shoulderOk ? 'ĐẠT' : 'CHƯA ĐẠT'} (${shoulder.falseHits[best.k] ?? 'n/a'}/${rMarks.length})`);
out(`- Che camera, cả 3 lần SDK đều báo: ${coverOk ? 'ĐẠT' : 'CHƯA ĐẠT'}`);
out(`- Insight LLM tự gửi khi tắt telemetry: ${insights.length ? `CÓ (${insights.length})` : 'không thấy sự kiện nào'}`);

const md = lines.join('\n');
fs.writeFileSync(path.join(runDir, 'summary.md'), md);
fs.writeFileSync(path.join(runDir, 'summary.json'), JSON.stringify({ stats, okShare, breathResult, shoulder, coverRows, insights: insights.length, endpoints: eps.map((e) => ({ ...e, pids: [...e.pids], states: [...e.states], names: names[e.addr] ? [...names[e.addr]] : [] })) }, null, 2));
console.log(md);
