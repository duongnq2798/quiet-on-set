/* global probe */
// Guides the tester through five timed phases and logs key marks to main.

const READ_TEXT = 'Ngày xưa có một chiếc thuyền giấy nằm bên bến sông. Mỗi sáng, gió từ cánh đồng thổi qua, '
  + 'làm cánh buồm nhỏ khẽ rung lên. Người lái đò già bảo rằng chiếc thuyền ấy chỉ chờ một cơn gió đủ hiền '
  + 'để ra khơi. Rồi một hôm, chuông phao ngân lên ba tiếng, và chiếc thuyền lặng lẽ rời bến.';

const OK_HOLD_MS = 5000;
const PHASES = [
  { id: 'framing', gate: true, title: '0 · Căn khung hình',
    body: 'Nhìn khung camera bên phải. Ngả màn hình laptop ra sau hoặc lùi ghế cho tới khi thấy từ đỉnh đầu xuống tới giữa ngực, mặt đủ sáng. Pha 1 tự bắt đầu khi ô bên phải báo OK liên tục 5 giây.' },
  { id: 'warmup', secs: 45, title: '1 · Khởi động',
    body: 'Ngồi yên, thở bình thường. Chưa cần bấm phím nào. SDK đang làm quen với khuôn mặt và lồng ngực của bạn.' },
  { id: 'breath', secs: 90, title: '2 · Hít vào = giữ Space',
    body: 'GIỮ phím Space trong suốt lúc HÍT VÀO, THẢ ra khi THỞ RA. Thở thoải mái và đổi nhịp vài lần: vài hơi sâu, vài hơi nông, vài hơi nhanh. Cần ít nhất 10 hơi.' },
  { id: 'shoulder', secs: 45, title: '3 · Xoay vai khi nín thở',
    body: 'Không bấm Space nữa. Làm 5 lần, cách nhau vài giây: thở ra nhẹ, nín thở, bấm R rồi xoay vai một vòng, xong thì thở lại bình thường.' },
  { id: 'talk', secs: 30, title: '4 · Đọc to',
    body: 'Đọc to đoạn văn dưới đây với giọng bình thường. Không bấm phím.', read: READ_TEXT },
  { id: 'cover', secs: 46, title: '5 · Che camera',
    body: 'Khi thấy chữ CHE: lấy tay che kín camera và GIỮ phím C. Khi thấy MỞ: bỏ tay ra và thả C. Lặp lại 3 lần.',
    cues: [[4, 'CHE'], [11, 'MỞ'], [19, 'CHE'], [26, 'MỞ'], [34, 'CHE'], [41, 'MỞ']] },
];

const $ = (id) => document.getElementById(id);
const VALID_NAMES = {
  0: 'OK', 1: 'không thấy mặt', 2: 'nhiều khuôn mặt', 3: 'mặt chưa ở giữa', 4: 'cỡ mặt không hợp',
  5: 'quá tối', 6: 'quá sáng', 7: 'không thấy ngực', 10: 'camera đang chỉnh', 11: 'fps quá thấp',
  12: 'cử động quá nhiều', 13: 'quá gần', 14: 'quá xa', 15: 'mặt quá cao', 16: 'mặt quá thấp', 17: 'không nhìn thẳng',
};
const STATUS_NAMES = { 0: 'chưa khởi tạo', 1: 'rảnh', 2: 'đang khởi động', 3: 'đang chạy', 4: 'đang dừng', 5: 'lỗi' };

const state = {
  running: false, phaseIdx: -1, phaseStart: 0, tick: null,
  upper: [], lower: [], // {t (recv ms), v, stable}
  spans: [], // {key, from, to}
  marks: [], // {t}
  held: {}, insights: 0, upperCount: [], okSince: null,
};

function showWarn(text) {
  $('st-status').textContent = text;
  $('st-status').className = 'warn';
}

function markKey(type, key) { probe.mark(type, key); }

function enterPhase(i) {
  state.phaseIdx = i;
  state.phaseStart = Date.now();
  if (i >= PHASES.length) { finish(); return; }
  const p = PHASES[i];
  probe.mark('phase', p.id);
  $('ph-title').textContent = p.title;
  $('ph-body').textContent = p.body;
  $('ph-read').textContent = p.read || '';
  $('ph-cue').textContent = '';
  $('ph-cue').className = 'cue';
}

function onTick() {
  const p = PHASES[state.phaseIdx];
  if (!p) return;
  const el = (Date.now() - state.phaseStart) / 1000;
  if (p.gate) {
    const held = state.okSince ? Date.now() - state.okSince : 0;
    $('ph-timer').textContent = held ? `OK ${Math.min(5, held / 1000).toFixed(1)} / 5 s` : 'chờ OK';
    if (held >= OK_HOLD_MS) enterPhase(state.phaseIdx + 1);
    return;
  }
  $('ph-timer').textContent = `${Math.max(0, Math.ceil(p.secs - el))} s`;
  if (p.cues) {
    let cue = '';
    for (const [at, name] of p.cues) if (el >= at) cue = name;
    if (cue !== $('ph-cue').textContent) {
      $('ph-cue').textContent = cue;
      $('ph-cue').className = `cue ${cue === 'CHE' ? 'cover' : cue ? 'open' : ''}`;
      if (cue) probe.mark('cue', cue);
    }
  }
  if (el >= p.secs) enterPhase(state.phaseIdx + 1);
}

async function begin() {
  $('btn-start').disabled = true;
  $('st-status').textContent = 'đang mở camera…';
  const res = await probe.start();
  if (!res.ok) {
    showWarn(res.message);
    $('btn-start').disabled = false;
    return;
  }
  $('run-dir').textContent = res.dir;
  state.running = true;
  $('btn-skip').disabled = false;
  $('btn-stop').disabled = false;
  enterPhase(0);
  state.tick = setInterval(onTick, 100);
}

async function finish() {
  if (!state.running) return;
  state.running = false;
  clearInterval(state.tick);
  for (const k of Object.keys(state.held)) if (state.held[k]) keyUp(k);
  $('btn-skip').disabled = true;
  $('btn-stop').disabled = true;
  $('ph-title').textContent = 'Đang lưu…';
  $('ph-body').textContent = 'Đang dừng camera và ghi lại kết nối mạng thêm 5 giây.';
  $('ph-read').textContent = '';
  $('ph-cue').textContent = '';
  $('ph-timer').textContent = '';
  const res = await probe.stop();
  $('ph-title').textContent = 'Xong · camera đã tắt';
  $('ph-body').textContent = `Đã lưu vào ${res.dir}. Bạn quay lại cửa sổ Claude và nhắn "đo xong".`;
}

function keyDown(k) {
  if (state.held[k]) return;
  state.held[k] = true;
  markKey('key_down', k);
  if (k === 'Space' || k === 'C') state.spans.push({ key: k, from: Date.now(), to: null });
  if (k === 'R') state.marks.push({ t: Date.now() });
}
function keyUp(k) {
  if (!state.held[k]) return;
  state.held[k] = false;
  markKey('key_up', k);
  for (let i = state.spans.length - 1; i >= 0; i--) {
    if (state.spans[i].key === k && state.spans[i].to === null) { state.spans[i].to = Date.now(); break; }
  }
}
const keyName = (e) => (e.code === 'Space' ? 'Space' : e.code === 'KeyR' ? 'R' : e.code === 'KeyC' ? 'C' : null);
window.addEventListener('keydown', (e) => {
  const k = keyName(e);
  if (!k || !state.running) return;
  e.preventDefault();
  if (!e.repeat) keyDown(k);
});
window.addEventListener('keyup', (e) => {
  const k = keyName(e);
  if (!k || !state.running) return;
  e.preventDefault();
  keyUp(k);
});

probe.onSamples((rows) => {
  for (const r of rows) {
    if (r.kind === 'upper') { state.upper.push({ t: r.recv, v: r.value, stable: r.stable }); state.upperCount.push(r.recv); }
    if (r.kind === 'lower') state.lower.push({ t: r.recv, v: r.value, stable: r.stable });
  }
});
const statusWaiters = [];
probe.onSdk((m) => {
  if (m.type === 'status') {
    $('st-status').textContent = STATUS_NAMES[m.status] ?? m.status;
    for (const w of statusWaiters.splice(0)) w(m.status);
  }
  if (m.type === 'validation') {
    const label = m.code === 0 ? 'OK' : `${VALID_NAMES[m.code] || m.code}${m.hint ? ` · ${m.hint}` : ''}`;
    $('st-valid').textContent = label;
    $('ph-valid').textContent = label;
    $('ph-valid').className = `valid ${m.code === 0 ? 'ok' : 'bad'}`;
    if (m.code === 0) { if (!state.okSince) state.okSince = Date.now(); } else state.okSince = null;
  }
  if (m.type === 'preview-unsupported') $('ph-valid').textContent = `Không hiển thị được khung hình (định dạng ${m.format})`;
  if (m.type === 'fps') $('st-fps').textContent = `${m.sent}${m.dropped ? ` (+${m.dropped} bỏ)` : ''}`;
  if (m.type === 'error') showWarn(`lỗi ${m.code}: ${m.message}`);
  if (m.type === 'insight') $('st-insight').textContent = ++state.insights;
});

// ---- camera preview (downscaled and mirrored in main) ----
const pctx = $('preview').getContext('2d');
probe.onPreview((f) => {
  if ($('preview').width !== f.w) { $('preview').width = f.w; $('preview').height = f.h; }
  pctx.putImageData(new ImageData(new Uint8ClampedArray(f.data), f.w, f.h), 0, 0);
});

// ---- plot: last 20 s, each trace min/max-normalised over the window ----
const canvas = $('plot');
const ctx = canvas.getContext('2d');
const WINDOW_MS = 20000;
function draw() {
  const now = Date.now();
  const W = canvas.width; const H = canvas.height;
  const x = (t) => W - ((now - t) / WINDOW_MS) * W;
  ctx.clearRect(0, 0, W, H);
  for (const s of state.spans) {
    const to = s.to ?? now;
    if (to < now - WINDOW_MS) continue;
    ctx.fillStyle = s.key === 'Space' ? '#2f5f3a' : '#5a2f2f';
    ctx.fillRect(x(s.from), 0, x(to) - x(s.from), H);
  }
  ctx.fillStyle = '#c678dd';
  for (const m of state.marks) if (m.t > now - WINDOW_MS) ctx.fillRect(x(m.t) - 3, 0, 6, H);
  ctx.strokeStyle = '#262b35';
  ctx.lineWidth = 2;
  for (let s = 0; s <= 20; s += 5) { ctx.beginPath(); ctx.moveTo(x(now - s * 1000), 0); ctx.lineTo(x(now - s * 1000), H); ctx.stroke(); }

  const lane = (pts, color, top, h) => {
    const vis = pts.filter((p) => p.t > now - WINDOW_MS);
    if (vis.length < 2) return;
    let lo = Infinity; let hi = -Infinity;
    for (const p of vis) { lo = Math.min(lo, p.v); hi = Math.max(hi, p.v); }
    const span = hi - lo || 1;
    const y = (v) => top + h - ((v - lo) / span) * h;
    for (let i = 1; i < vis.length; i++) {
      ctx.strokeStyle = vis[i].stable ? color : '#6b7280';
      ctx.lineWidth = vis[i].stable ? 4 : 2;
      ctx.beginPath(); ctx.moveTo(x(vis[i - 1].t), y(vis[i - 1].v)); ctx.lineTo(x(vis[i].t), y(vis[i].v)); ctx.stroke();
    }
  };
  lane(state.upper, '#5aa9ff', 30, H / 2 - 60);
  lane(state.lower, '#ffb454', H / 2 + 30, H / 2 - 60);

  state.upperCount = state.upperCount.filter((t) => t > now - 3000);
  if (state.running) $('st-rate').textContent = (state.upperCount.length / 3).toFixed(1);
  if (state.upper.length > 6000) state.upper.splice(0, 3000);
  if (state.lower.length > 6000) state.lower.splice(0, 3000);
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);

// ---- insight check: 3 separate SDK sessions, each stopped 35 s after it reaches "running" ----
const SHORT_SESSIONS = 3;
const SHORT_RUN_SECS = 35;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function waitForStatus(want, timeoutMs) {
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => { done = true; resolve(false); }, timeoutMs);
    const check = (st) => {
      if (done) return;
      if (st === want) { done = true; clearTimeout(timer); resolve(true); } else statusWaiters.push(check);
    };
    statusWaiters.push(check);
  });
}
async function countdown(secs, label) {
  const end = Date.now() + secs * 1000;
  while (Date.now() < end) {
    $('ph-timer').textContent = `${label} · còn ${Math.ceil((end - Date.now()) / 1000)} s`;
    await sleep(200);
  }
}
async function beginInsightCheck() {
  for (const id of ['btn-start', 'btn-insight', 'btn-skip', 'btn-stop']) $(id).disabled = true;
  const res = await probe.openRun();
  if (!res.ok) { showWarn(res.message); $('btn-start').disabled = false; $('btn-insight').disabled = false; return; }
  $('run-dir').textContent = res.dir;
  state.insights = 0;
  $('st-insight').textContent = '0';
  for (let i = 1; i <= SHORT_SESSIONS; i++) {
    probe.mark('phase', `short${i}`);
    $('ph-title').textContent = `Phiên ${i}/${SHORT_SESSIONS}`;
    $('ph-body').textContent = 'Ngồi yên trong khung hình, thở bình thường, không nói. Không cần bấm phím nào. SDK tự tắt sau 35 giây chạy.';
    const running = waitForStatus(3, 30000);
    const started = await probe.sdkStart();
    if (!started.ok) { showWarn(started.message); break; }
    if (!(await running)) { showWarn('SDK không vào trạng thái chạy sau 30 giây'); await probe.sdkStop(); break; }
    probe.mark('running_seen', i);
    await countdown(SHORT_RUN_SECS, `Phiên ${i}`);
    $('ph-timer').textContent = 'đang tắt SDK…';
    await probe.sdkStop();
    if (i < SHORT_SESSIONS) {
      $('ph-title').textContent = 'Nghỉ';
      $('ph-body').textContent = 'Camera đã tắt. Phiên tiếp theo tự bắt đầu sau 5 giây.';
      await countdown(5, 'Nghỉ');
    }
  }
  $('ph-title').textContent = 'Đang lưu…';
  $('ph-body').textContent = 'Đang ghi lại kết nối mạng thêm 5 giây.';
  $('ph-timer').textContent = '';
  const done = await probe.stop();
  $('ph-title').textContent = `Xong · camera đã tắt · insight: ${state.insights}`;
  $('ph-body').textContent = `Đã lưu vào ${done.dir}. Bạn quay lại cửa sổ Claude và nhắn "đo xong".`;
}

$('btn-insight').addEventListener('click', beginInsightCheck);
$('btn-start').addEventListener('click', begin);
$('btn-skip').addEventListener('click', () => enterPhase(state.phaseIdx + 1));
$('btn-stop').addEventListener('click', finish);
