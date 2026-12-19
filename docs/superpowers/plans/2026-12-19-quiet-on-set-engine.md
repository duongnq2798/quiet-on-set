# Quiet on Set · Kế hoạch 1: Lõi tín hiệu và một lượt thu chạy trọn

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dựng phần lõi của app Electron. Kết thúc kế hoạch này, một lượt thu thật chạy trọn: camera bật, hiệu chỉnh 4 giây, đếm ngược 3 giây, diễn 20 giây, có tiếng gió theo hơi thở, đèn gate, tự tắt SDK. Lượt thu được ghi vào RAM và phát lại được. Chế độ bản mẫu chạy được khi không có key.

**Architecture:** SDK và API key chỉ nằm ở tiến trình main (`TakeSession`, mỗi lượt một SDK, hẹn giờ tắt cứng 34 giây). Renderer nhận sóng ngực và mã validation qua IPC hẹp. Ở renderer, `BreathEngine` (gồm `ChestSignal`, `Gate`, `WindMapper`, hiệu chỉnh) là các module TypeScript thuần, được nghiệm thu bằng Vitest trên dữ liệu thật đã thu ở phép thử. Màn hình ở kế hoạch này là một "bàn thử" (bench) đơn giản để chạy và kiểm chứng. Cảnh thuyền, bảng tín hiệu, A/B, thu chèn trên giao diện và thẻ đồng ý thuộc Kế hoạch 2.

**Tech Stack:** Electron 43.8.1, `@smartspectra/node-sdk` 3.5.0, TypeScript (strict), esbuild, Vitest, Web Audio, Canvas 2D. Node 24 trên Windows 10 x64.

**Spec:** [docs/superpowers/specs/2026-12-19-quiet-on-set-design.md](../specs/2026-12-19-quiet-on-set-design.md)

**Phạm vi.** Spec được chia làm hai kế hoạch, vì phần giao diện cần một vòng thiết kế hình ảnh riêng trước khi viết code:

- **Kế hoạch 1 (file này, 19–20/12):** spec mục 2, 4, 5, 6 (phần code của main, IPC, CSP), mục 7 (phát hiện lỗi ở main) và mục 8 (test). Cùng với đó là các phần thuần logic của mục 3: mô hình bản thu, thu chèn, luồng một lượt thu, bản mẫu.
- **Kế hoạch 2 (viết sau khi Kế hoạch 1 xong, 21–24/12):** cảnh thuyền, bảng tín hiệu, đèn QUIET ON SET hoàn chỉnh, A/B, giao diện thu chèn, thẻ đồng ý, màn hình lỗi, README, tiếng chuông và tiếng nước.

## Global Constraints

- Khoá cứng phiên bản: `electron` **43.8.1**, `@smartspectra/node-sdk` **3.5.0**. Các devDependency khác cài với `--save-exact`.
- Chỉ tiến trình main được import `@smartspectra/node-sdk` và đọc `PRESAGE_API_KEY`. Key không bao giờ đi qua IPC, không vào log, không vào renderer.
- Renderer chỉ nhận: sóng ngực `{ tMs, chest }`, mã validation, trạng thái lượt thu, ảnh soi gương 160 px, **số lượng** insight. Không bao giờ nhận nội dung insight, nhịp thở hay số đo nào khác.
- Mỗi lượt thu là một `SmartSpectraSDK` mới với `enableTelemetry: false` và `logLevel: SmartSpectraLogLevel.kError`. Tắt cứng sau **34 000 ms** kể từ lần đầu thấy trạng thái chạy. Quá **30 000 ms** chưa chạy thì báo lỗi.
- App không ghi file nào khi chạy và không tự gọi mạng. CSP của renderer: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'`.
- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. Chặn mở cửa sổ mới, chặn điều hướng, từ chối mọi yêu cầu quyền của Chromium.
- Toàn bộ chữ trong app viết bằng **tiếng Anh**. Không hiển thị nhịp thở, không có câu chữ nào mang tính y tế.
- Hằng số tín hiệu lấy đúng theo spec mục 5: EMA đường nền 6 s, làm mượt 0,15 s, ngưỡng gió 0,12, trần 1,2, lên 80 ms, xuống 400 ms, khi gate đóng thì về 0 theo 300 ms, ngưỡng độ dốc `max(8, 3 × scale)` trong 2 mẫu liên tiếp, mất tín hiệu sau 300 ms, giữ 1 500 ms.
- Mỗi commit kết thúc bằng dòng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

Năm trường hợp spec ngầm đòi hỏi mà dễ bị bỏ sót:

1. **Đóng cửa sổ hoặc thoát app giữa lượt thu.** Camera phải tắt; `stop()` gọi đồng thời từ hai nơi chỉ `destroy()` SDK đúng một lần. Test ở Task 9.
2. **SDK gửi callback muộn sau khi đã dừng** (metrics, status, insight). Tất cả phải bị bỏ qua, không gửi gì sang renderer. Test ở Task 9.
3. **Bấm Thu hai lần hoặc bấm khi đang thu.** `start()` trả `false` và không tạo SDK thứ hai. Test ở Task 9; nút trên bàn thử bị khoá (Task 13).
4. **Renderer bị khựng** (cửa sổ bị che, `requestAnimationFrame` chậm) trong lúc diễn. Bản thu không được có lỗ. `TakeRecorder` lấp các khung bị bỏ qua. Test ở Task 8.
5. **Mẫu rác từ SDK** (NaN, timestamp lùi, gai ±700 sau khi bỏ tay che camera). Không được tạo gió. Test ở Task 3 (NaN, timestamp) và Task 7 (sau khi bỏ tay che camera).

---

## Cấu trúc file

```
package.json, tsconfig.json, vitest.config.ts, .gitignore (đã có)
scripts/build.mjs             esbuild: main, preload, renderer → dist/
scripts/make-fixtures.mjs     spike/runs → test/fixtures/*.json và assets/sample-take.json
scripts/probe-chest-only.cjs  phép thử 60 s: chỉ yêu cầu CHEST_BREATHING thì còn insight không
assets/sample-take.json       bản mẫu (sóng ngực thật, 27 s)
src/shared/ipc.ts             tên kênh IPC, kiểu dữ liệu dùng chung, QosBridge
src/main/env.ts               đọc PRESAGE_API_KEY
src/main/preview.ts           thu nhỏ khung hình thành ảnh soi gương
src/main/takeSession.ts       vòng đời một lượt thu (không import electron hay SDK)
src/main/sdkFactory.ts        tạo SDK thật, giải mã metrics
src/main/main.ts              cửa sổ, IPC, an toàn Electron
src/preload/preload.ts        contextBridge → window.qos
src/renderer/index.html, app.css, global.d.ts, app.ts (bàn thử)
src/renderer/breath/signal.ts, calibrator.ts, gate.ts, windMapper.ts, engine.ts
src/renderer/take/take.ts, recorder.ts, punchIn.ts, flow.ts, sampleFeed.ts
src/renderer/audio/wind.ts
test/helpers/fixtures.ts, test/helpers/replay.ts, test/helpers/fakeSdk.ts
test/**/*.test.ts
```

---

### Task 1: Khung dự án và đọc API key

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `scripts/build.mjs`
- Create: `src/shared/ipc.ts`, `src/main/env.ts`
- Create: `src/main/main.ts`, `src/preload/preload.ts`, `src/renderer/index.html`, `src/renderer/app.css`, `src/renderer/global.d.ts`, `src/renderer/app.ts` (bản tối thiểu, sẽ thay ở Task 10 và 13)
- Modify: `.gitignore`
- Test: `test/main/env.test.ts`

**Interfaces:**
- Produces: `parseEnvKey(text: string): string | null`, `loadApiKey(envPath: string, env?: NodeJS.ProcessEnv): string | null`. Toàn bộ `src/shared/ipc.ts` (`CH`, `TakeStatus`, `TakePhase`, `TakeErrorKind`, `ChestSample`, `PreviewFrame`, `QosBridge`).

- [ ] **Step 1: Tạo `package.json`**

```json
{
  "name": "quiet-on-set",
  "version": "0.1.0",
  "private": true,
  "description": "Breathe silently to perform the wind for a 20-second paper-boat scene. Built on the Presage SmartSpectra SDK.",
  "main": "dist/main.js",
  "license": "MIT",
  "scripts": {
    "build": "node scripts/build.mjs",
    "start": "npm run build && electron .",
    "test": "vitest run",
    "typecheck": "tsc --noEmit",
    "fixtures": "node scripts/make-fixtures.mjs"
  },
  "dependencies": {
    "@smartspectra/node-sdk": "3.5.0"
  },
  "devDependencies": {
    "electron": "43.8.1"
  }
}
```

- [ ] **Step 2: Cài dependency**

```bash
npm install
npm install --save-exact -D esbuild typescript vitest @types/node
node node_modules/electron/install.js
```

Expected: `node_modules/electron/dist/electron.exe` tồn tại. Lệnh cuối cần thiết vì ở phép thử, bản cài đầu không tự tải binary của Electron.

- [ ] **Step 3: Tạo `tsconfig.json` và `vitest.config.ts`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM"],
    "types": ["node"],
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "resolveJsonModule": true
  },
  "include": ["src", "test", "vitest.config.ts"]
}
```

```ts
// vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { environment: 'node', include: ['test/**/*.test.ts'] },
});
```

- [ ] **Step 4: Tạo `src/shared/ipc.ts`**

```ts
// The only shapes that cross the main ↔ renderer boundary. Nothing else does.

export const CH = {
  hasKey: 'app:has-key',
  start: 'take:start',
  stop: 'take:stop',
  status: 'take:status',
  sample: 'take:sample',
  validation: 'take:validation',
  preview: 'take:preview',
  insights: 'take:insights',
} as const;

export type TakePhase = 'opening' | 'running' | 'stopped' | 'error';
export type TakeErrorKind = 'no-key' | 'auth' | 'credits' | 'network' | 'camera' | 'start-timeout' | 'sdk';

export interface TakeStatus {
  phase: TakePhase;
  errorKind?: TakeErrorKind;
  detail?: string;
}

/** One chest-trace sample. tMs is the SDK timestamp converted to milliseconds. */
export interface ChestSample {
  tMs: number;
  chest: number;
}

export interface PreviewFrame {
  w: number;
  h: number;
  rgba: Uint8Array;
}

export interface QosBridge {
  hasKey(): Promise<boolean>;
  /** Resolves false when a take is already active or could not start. */
  startTake(): Promise<boolean>;
  stopTake(): Promise<void>;
  onStatus(cb: (s: TakeStatus) => void): () => void;
  onSample(cb: (s: ChestSample) => void): () => void;
  onValidation(cb: (code: number) => void): () => void;
  onPreview(cb: (f: PreviewFrame) => void): () => void;
  onInsights(cb: (count: number) => void): () => void;
}
```

- [ ] **Step 5: Viết test thất bại cho `env.ts`**

```ts
// test/main/env.test.ts
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadApiKey, parseEnvKey } from '../../src/main/env';

describe('parseEnvKey', () => {
  it('reads a plain value', () => expect(parseEnvKey('PRESAGE_API_KEY=abc123')).toBe('abc123'));
  it('strips quotes and spaces, handles CRLF', () =>
    expect(parseEnvKey('OTHER=1\r\n  PRESAGE_API_KEY = "abc 123" \r\n')).toBe('abc 123'));
  it('returns null when missing or empty', () => {
    expect(parseEnvKey('OTHER=1')).toBeNull();
    expect(parseEnvKey('PRESAGE_API_KEY=')).toBeNull();
  });
});

describe('loadApiKey', () => {
  it('prefers the environment variable', () =>
    expect(loadApiKey('does-not-exist.env', { PRESAGE_API_KEY: ' fromenv ' })).toBe('fromenv'));
  it('reads the file when the variable is absent', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qos-'));
    const file = path.join(dir, '.env');
    fs.writeFileSync(file, 'PRESAGE_API_KEY=fromfile\n');
    expect(loadApiKey(file, {})).toBe('fromfile');
    fs.rmSync(dir, { recursive: true });
  });
  it('returns null when the file is missing', () => expect(loadApiKey('does-not-exist.env', {})).toBeNull());
});
```

- [ ] **Step 6: Chạy test để thấy thất bại**

Run: `npx vitest run test/main/env.test.ts`
Expected: FAIL, "Failed to resolve import ../../src/main/env".

- [ ] **Step 7: Viết `src/main/env.ts`**

```ts
import fs from 'node:fs';

/** Finds PRESAGE_API_KEY in .env text. Never log the result. */
export function parseEnvKey(text: string): string | null {
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*PRESAGE_API_KEY\s*=\s*(.*?)\s*$/);
    if (m) {
      const value = m[1].replace(/^["']|["']$/g, '');
      return value || null;
    }
  }
  return null;
}

export function loadApiKey(envPath: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const fromEnv = env.PRESAGE_API_KEY?.trim();
  if (fromEnv) return fromEnv;
  try {
    return parseEnvKey(fs.readFileSync(envPath, 'utf8'));
  } catch {
    return null;
  }
}
```

- [ ] **Step 8: Chạy test để thấy đạt**

Run: `npx vitest run test/main/env.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 9: Viết script build và vỏ app tối thiểu**

```js
// scripts/build.mjs
import { build } from 'esbuild';
import fs from 'node:fs';

fs.rmSync('dist', { recursive: true, force: true });
fs.mkdirSync('dist');
const common = { bundle: true, sourcemap: true, logLevel: 'info', target: 'es2022' };

await build({
  ...common,
  entryPoints: ['src/main/main.ts'],
  outfile: 'dist/main.js',
  platform: 'node',
  format: 'cjs',
  external: ['electron', '@smartspectra/*'],
});
await build({
  ...common,
  entryPoints: ['src/preload/preload.ts'],
  outfile: 'dist/preload.js',
  platform: 'node',
  format: 'cjs',
  external: ['electron'],
});
await build({
  ...common,
  entryPoints: ['src/renderer/app.ts'],
  outfile: 'dist/renderer.js',
  platform: 'browser',
  format: 'iife',
});
for (const f of ['index.html', 'app.css']) fs.copyFileSync(`src/renderer/${f}`, `dist/${f}`);
```

```html
<!-- src/renderer/index.html -->
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy"
        content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'">
  <title>Quiet on Set</title>
  <link rel="stylesheet" href="app.css">
</head>
<body>
  <main id="app"></main>
  <script src="renderer.js"></script>
</body>
</html>
```

```css
/* src/renderer/app.css (bench styling; replaced by the real design in plan 2) */
:root { color-scheme: dark; font: 15px/1.5 system-ui, sans-serif; background: #101114; color: #e8e6e1; }
body { margin: 0; padding: 24px; }
button { font: inherit; padding: 8px 16px; border-radius: 8px; border: 1px solid #3a3d45; background: #23262d; color: inherit; cursor: pointer; }
button:disabled { opacity: .6; cursor: default; }
```

```ts
// src/renderer/global.d.ts
import type { QosBridge } from '../shared/ipc';

declare global {
  interface Window {
    qos: QosBridge;
  }
}
export {};
```

```ts
// src/renderer/app.ts (temporary shell; Task 13 replaces it)
const root = document.getElementById('app')!;
root.textContent = 'Quiet on Set: shell is running.';
```

```ts
// src/preload/preload.ts (temporary; Task 10 replaces it)
import { contextBridge } from 'electron';

contextBridge.exposeInMainWorld('qos', {});
```

```ts
// src/main/main.ts (temporary; Task 10 replaces it)
import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import fs from 'node:fs';

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    backgroundColor: '#101114',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  const snap = process.env.QOS_SNAPSHOT;
  if (snap) {
    win.webContents.once('did-finish-load', () => setTimeout(async () => {
      fs.writeFileSync(snap, (await win.webContents.capturePage()).toPNG());
      app.quit();
    }, 800));
  }
});
app.on('window-all-closed', () => app.quit());
```

- [ ] **Step 10: Thêm `dist/` vào `.gitignore`, build và chụp màn hình**

Thêm dòng `dist/` vào cuối `.gitignore`.

```powershell
npm run build
$env:QOS_SNAPSHOT = "$env:TEMP\qos-shell.png"; npx electron .; Remove-Item Env:QOS_SNAPSHOT
```

Expected: build in ra 3 bundle, không lỗi. File PNG có dòng chữ "Quiet on Set: shell is running.". Chạy thêm `npx tsc --noEmit`: không lỗi.

- [ ] **Step 11: Commit**

```bash
git add package.json package-lock.json tsconfig.json vitest.config.ts scripts/build.mjs src test .gitignore
git commit -m "feat: scaffold Electron app with API key loading"
```

---

### Task 2: Dữ liệu thật làm fixture và bản mẫu

**Files:**
- Create: `scripts/make-fixtures.mjs`
- Create (sinh ra): `test/fixtures/run2.json`, `test/fixtures/shorts.json`, `assets/sample-take.json`
- Create: `test/helpers/fixtures.ts`
- Test: `test/fixtures.test.ts`

**Interfaces:**
- Consumes: `ChestSample` từ `src/shared/ipc.ts`.
- Produces:
  - `interface Fixture { name: string; samples: ChestSample[]; validation: { tMs: number; code: number }[]; keys: { tMs: number; key: string; down: boolean }[]; phases: { name: string; startMs: number; endMs: number }[] }`
  - `loadFixture(name: 'run2' | 'shorts'): Fixture`
  - `assets/sample-take.json`: `{ note: string; samples: ChestSample[]; validation: { tMs: number; code: number }[] }`, thời gian tính từ 0.

Mọi thời điểm trong fixture đều theo đồng hồ SDK, đổi sang ms và **trừ đi thời điểm mẫu đầu tiên**, nên không còn giờ thật của buổi đo. Phím và mốc pha (ghi theo giờ nhận) được dời bằng trung vị của (giờ nhận − timestamp SDK), khoảng 10 ms.

- [ ] **Step 1: Viết `scripts/make-fixtures.mjs`**

```js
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
const readCsv = (file) => fs.readFileSync(file, 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/).slice(1).map(splitCsv);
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
```

- [ ] **Step 2: Chạy script**

Run: `npm run fixtures`
Expected: dòng `run2:` có hơn 6 000 mẫu, `shorts:` có khoảng 3 150 mẫu, `sample-take:` có khoảng 750 mẫu. Ba file JSON được tạo ra.

- [ ] **Step 3: Viết test thất bại cho fixture**

```ts
// test/helpers/fixtures.ts
import fs from 'node:fs';
import type { ChestSample } from '../../src/shared/ipc';

export interface Fixture {
  name: string;
  samples: ChestSample[];
  validation: { tMs: number; code: number }[];
  keys: { tMs: number; key: string; down: boolean }[];
  phases: { name: string; startMs: number; endMs: number }[];
}

export function loadFixture(name: 'run2' | 'shorts'): Fixture {
  return JSON.parse(fs.readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8')) as Fixture;
}
```

```ts
// test/fixtures.test.ts
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadFixture } from './helpers/fixtures';

describe('fixtures', () => {
  it('run2 has every guided phase and strictly increasing samples', () => {
    const fx = loadFixture('run2');
    expect(fx.phases.map((p) => p.name)).toEqual(['framing', 'warmup', 'breath', 'shoulder', 'talk', 'cover']);
    expect(fx.samples.length).toBeGreaterThan(6000);
    expect(fx.samples[0].tMs).toBe(0);
    for (let i = 1; i < fx.samples.length; i++) expect(fx.samples[i].tMs).toBeGreaterThan(fx.samples[i - 1].tMs);
    expect(fx.keys.filter((k) => k.key === 'C' && !k.down)).toHaveLength(3);
    expect(fx.keys.filter((k) => k.key === 'Space' && k.down).length).toBeGreaterThanOrEqual(18);
  });
  it('shorts has the three short sessions', () => {
    expect(loadFixture('shorts').phases.map((p) => p.name)).toEqual(['short1', 'short2', 'short3']);
  });
  it('sample take is 27 s of samples starting at 0 with a validation code at 0', () => {
    const s = JSON.parse(fs.readFileSync(new URL('../assets/sample-take.json', import.meta.url), 'utf8'));
    expect(s.samples[0].tMs).toBeGreaterThanOrEqual(0);
    expect(s.samples.at(-1).tMs).toBeGreaterThan(26000);
    expect(s.validation[0].tMs).toBe(0);
  });
});
```

- [ ] **Step 4: Chạy test**

Run: `npx vitest run test/fixtures.test.ts`
Expected: PASS. Bản ghi `run2` có 19 lần nhấn Space, 5 lần R và 3 lần C.

- [ ] **Step 5: Commit**

```bash
git add scripts/make-fixtures.mjs test/fixtures test/helpers/fixtures.ts test/fixtures.test.ts assets/sample-take.json
git commit -m "test: add real chest-trace fixtures and the sample take"
```

---

### Task 3: `ChestSignal` (trừ nền, làm mượt, độ dốc)

**Files:**
- Create: `src/renderer/breath/signal.ts`
- Test: `test/breath/signal.test.ts`

**Interfaces:**
- Produces: `SIGNAL` (hằng số), `class ChestSignal { push(tMs: number, value: number): number | null; reset(): void; get lastTMs(): number | null }`. Giá trị trả về là độ dốc (đơn vị sóng mỗi giây), `null` khi đang khởi tạo lại hoặc mẫu không hợp lệ.

- [ ] **Step 1: Viết test thất bại**

```ts
// test/breath/signal.test.ts
import { describe, expect, it } from 'vitest';
import { ChestSignal } from '../../src/renderer/breath/signal';

const feed = (sig: ChestSignal, f: (tS: number) => number, fromS: number, toS: number) => {
  const out: { tS: number; slope: number | null }[] = [];
  for (let tS = fromS; tS < toS; tS += 1 / 30) out.push({ tS, slope: sig.push(tS * 1000, f(tS)) });
  return out;
};

describe('ChestSignal', () => {
  it('returns null for the first sample, a number after', () => {
    const s = new ChestSignal();
    expect(s.push(0, 1)).toBeNull();
    expect(typeof s.push(33, 1.1)).toBe('number');
  });

  it('slope follows the derivative of a 0.25 Hz breath, lagged by the smoothing', () => {
    const s = new ChestSignal();
    const f = 0.25;
    const out = feed(s, (t) => Math.sin(2 * Math.PI * f * t), 0, 30).filter((o) => o.tS > 10);
    const agree = out.filter((o) => Math.sign(o.slope!) === Math.sign(Math.cos(2 * Math.PI * f * (o.tS - 0.15))));
    expect(agree.length / out.length).toBeGreaterThan(0.9);
  });

  it('ignores non-increasing timestamps and non-finite values without changing state', () => {
    const s = new ChestSignal();
    s.push(0, 0);
    const a = s.push(33, 1);
    expect(s.push(33, 5)).toBeNull();
    expect(s.push(20, 5)).toBeNull();
    expect(s.push(50, Number.NaN)).toBeNull();
    expect(s.lastTMs).toBe(33);
    expect(a).not.toBeNull();
  });

  it('re-seeds after a gap longer than 500 ms', () => {
    const s = new ChestSignal();
    s.push(0, 0);
    s.push(33, 1);
    expect(s.push(600, 50)).toBeNull();
    expect(s.push(633, 50.1)).not.toBeNull();
  });

  it('reset() makes the next sample re-seed', () => {
    const s = new ChestSignal();
    s.push(0, 0);
    s.push(33, 1);
    s.reset();
    expect(s.push(66, 900)).toBeNull();
  });
});
```

- [ ] **Step 2: Chạy test để thấy thất bại**

Run: `npx vitest run test/breath/signal.test.ts`
Expected: FAIL, không tìm thấy module.

- [ ] **Step 3: Viết `src/renderer/breath/signal.ts`**

```ts
// Detrended, smoothed chest trace → slope (trace units per second). Spec §5.

export const SIGNAL = { baselineTauS: 6, smoothTauS: 0.15, gapResetMs: 500 } as const;

export class ChestSignal {
  private base: number | null = null;
  private smooth: number | null = null;
  private last: number | null = null;

  get lastTMs(): number | null {
    return this.last;
  }

  /** Feed one sample (SDK clock, ms). Returns the slope, or null while (re)seeding or when the sample is invalid. */
  push(tMs: number, value: number): number | null {
    if (!Number.isFinite(tMs) || !Number.isFinite(value)) return null;
    if (this.last !== null && tMs <= this.last) return null;
    if (this.last !== null && tMs - this.last > SIGNAL.gapResetMs) {
      this.base = null;
      this.smooth = null;
    }
    const dtS = this.last === null ? 1 / 30 : (tMs - this.last) / 1000;
    this.last = tMs;
    this.base = this.base === null ? value : this.base + (value - this.base) * Math.min(1, dtS / SIGNAL.baselineTauS);
    const dev = value - this.base;
    const prev = this.smooth;
    this.smooth = prev === null ? dev : prev + (dev - prev) * Math.min(1, dtS / SIGNAL.smoothTauS);
    return prev === null ? null : (this.smooth - prev) / dtS;
  }

  /** Forget the baseline; the next sample seeds it again. Keeps the last timestamp so old samples stay rejected. */
  reset(): void {
    this.base = null;
    this.smooth = null;
  }
}
```

- [ ] **Step 4: Chạy test để thấy đạt**

Run: `npx vitest run test/breath/signal.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/renderer/breath/signal.ts test/breath/signal.test.ts
git commit -m "feat: chest signal detrend, smoothing and slope"
```

---

### Task 4: Hiệu chỉnh 4 giây

**Files:**
- Create: `src/renderer/breath/calibrator.ts`
- Test: `test/breath/calibrator.test.ts`

**Interfaces:**
- Produces: `interface Calibration { polarity: 1 | -1; scale: number; confident: boolean }`, `DEFAULT_CALIBRATION`, `CALIBRATION`, `interface SlopePoint { tMs: number; slope: number }`, `calibrate(points: SlopePoint[], startMs: number): Calibration`.
- Quy ước: `polarity = 1` nghĩa là hít vào làm sóng đi lên; độ dốc theo chiều thở ra là `-polarity * slope`.

- [ ] **Step 1: Viết test thất bại**

```ts
// test/breath/calibrator.test.ts
import { describe, expect, it } from 'vitest';
import { calibrate, DEFAULT_CALIBRATION, type SlopePoint } from '../../src/renderer/breath/calibrator';

const series = (start: number, first: number, second: number): SlopePoint[] => {
  const pts: SlopePoint[] = [];
  for (let t = 0; t < 4000; t += 33) pts.push({ tMs: start + t, slope: t < 2000 ? first : second });
  return pts;
};

describe('calibrate', () => {
  it('inhale up then exhale down → polarity 1, scale from the exhale slope', () => {
    expect(calibrate(series(1000, 3, -3), 1000)).toEqual({ polarity: 1, scale: 3, confident: true });
  });
  it('an inverted trace → polarity -1', () => {
    expect(calibrate(series(0, -2, 2), 0)).toEqual({ polarity: -1, scale: 2, confident: true });
  });
  it('clamps the scale to [1, 6]', () => {
    expect(calibrate(series(0, 20, -20), 0).scale).toBe(6);
    expect(calibrate(series(0, 0.5, -0.5), 0).scale).toBe(1);
  });
  it('no clear breath → defaults, not confident', () => {
    const pts: SlopePoint[] = [];
    for (let t = 0; t < 4000; t += 33) pts.push({ tMs: t, slope: (t / 33) % 2 ? 1 : -1 });
    expect(calibrate(pts, 0)).toEqual(DEFAULT_CALIBRATION);
    expect(calibrate([], 0)).toEqual(DEFAULT_CALIBRATION);
  });
  it('ignores points outside the 4 s window', () => {
    const pts = [...series(5000, 3, -3), { tMs: 0, slope: -500 }, { tMs: 9500, slope: 500 }];
    expect(calibrate(pts, 5000)).toEqual({ polarity: 1, scale: 3, confident: true });
  });
});
```

- [ ] **Step 2: Chạy test để thấy thất bại**

Run: `npx vitest run test/breath/calibrator.test.ts`
Expected: FAIL, không tìm thấy module.

- [ ] **Step 3: Viết `src/renderer/breath/calibrator.ts`**

```ts
// 4 s guided breath (2 s in, 2 s out) → trace polarity and the player's exhale slope scale. Spec §5.

export interface Calibration {
  /** 1: inhaling raises the trace. The exhale-direction slope is -polarity * slope. */
  polarity: 1 | -1;
  scale: number;
  confident: boolean;
}

export interface SlopePoint {
  tMs: number;
  slope: number;
}

export const CALIBRATION = {
  durationMs: 4000,
  confidence: 0.5,
  scaleMin: 1,
  scaleMax: 6,
  scalePercentile: 0.8,
  minExhalePoints: 10,
} as const;

/** Measured in the spike: inhaling raises the chest trace. */
export const DEFAULT_CALIBRATION: Readonly<Calibration> = Object.freeze({ polarity: 1, scale: 2.5, confident: false });

export function calibrate(points: SlopePoint[], startMs: number): Calibration {
  const mid = startMs + CALIBRATION.durationMs / 2;
  const end = startMs + CALIBRATION.durationMs;
  let first = 0;
  let second = 0;
  let total = 0;
  for (const p of points) {
    if (p.tMs < startMs || p.tMs >= end) continue;
    total += Math.abs(p.slope);
    if (p.tMs < mid) first += p.slope;
    else second += p.slope;
  }
  const diff = first - second;
  if (total === 0 || Math.abs(diff) <= CALIBRATION.confidence * total) return { ...DEFAULT_CALIBRATION };

  const polarity: 1 | -1 = diff > 0 ? 1 : -1;
  const exhale = points
    .filter((p) => p.tMs >= mid && p.tMs < end)
    .map((p) => -polarity * p.slope)
    .filter((v) => v > 0)
    .sort((a, b) => a - b);
  if (exhale.length < CALIBRATION.minExhalePoints) return { polarity, scale: DEFAULT_CALIBRATION.scale, confident: true };
  const p = exhale[Math.min(exhale.length - 1, Math.floor(CALIBRATION.scalePercentile * exhale.length))];
  return { polarity, scale: Math.min(CALIBRATION.scaleMax, Math.max(CALIBRATION.scaleMin, p)), confident: true };
}
```

- [ ] **Step 4: Chạy test để thấy đạt**

Run: `npx vitest run test/breath/calibrator.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/renderer/breath/calibrator.ts test/breath/calibrator.test.ts
git commit -m "feat: 4-second breath calibration"
```

---

### Task 5: `Gate`

**Files:**
- Create: `src/renderer/breath/gate.ts`
- Test: `test/breath/gate.test.ts`

**Interfaces:**
- Produces: `GATE`, `slopeLimit(scale: number): number`, `type GateState = 'ok' | 'hold' | 'lost'`, `type GateReason = 'ok' | 'no-signal' | 'validation' | 'still'`, `interface GateReading { state; reason; validation: number; reopened: boolean }`, `class Gate { onValidation(code: number): void; onSample(arrivalMs: number, slope: number | null, scale: number): void; read(nowMs: number): GateReading }`.
- `arrivalMs` và `nowMs` dùng cùng một đồng hồ (ở renderer là `performance.now()`; khi phát lại fixture là `tMs` của mẫu). `reopened` là `true` đúng một lần khi gate vừa mở lại sau thời gian giữ.

- [ ] **Step 1: Viết test thất bại**

```ts
// test/breath/gate.test.ts
import { describe, expect, it } from 'vitest';
import { Gate, GATE, slopeLimit } from '../../src/renderer/breath/gate';

describe('slopeLimit', () => {
  it('is max(8, 3 × scale)', () => {
    expect(slopeLimit(2.5)).toBe(8);
    expect(slopeLimit(4)).toBe(12);
  });
});

describe('Gate', () => {
  it('is lost before any sample', () => {
    expect(new Gate().read(0)).toMatchObject({ state: 'lost', reason: 'no-signal' });
  });

  it('is ok with fresh calm samples', () => {
    const g = new Gate();
    g.onSample(100, 1, 2.5);
    expect(g.read(120)).toEqual({ state: 'ok', reason: 'ok', validation: 0, reopened: false });
  });

  it('goes lost when no sample arrives for more than 300 ms', () => {
    const g = new Gate();
    g.onSample(100, 1, 2.5);
    expect(g.read(400).state).toBe('ok');
    expect(g.read(401)).toMatchObject({ state: 'lost', reason: 'no-signal' });
  });

  it('holds on a non-zero validation code and reports it', () => {
    const g = new Gate();
    g.onSample(100, 1, 2.5);
    g.onValidation(12);
    expect(g.read(110)).toMatchObject({ state: 'hold', reason: 'validation', validation: 12 });
  });

  it('holds only after two consecutive over-limit slopes', () => {
    const g = new Gate();
    g.onSample(100, 9, 2.5);
    expect(g.read(101).state).toBe('ok');
    g.onSample(133, -9, 2.5);
    expect(g.read(134)).toMatchObject({ state: 'hold', reason: 'still' });
  });

  it('keeps the last bad reading for the holdover, then reopens once', () => {
    const g = new Gate();
    g.onSample(0, 9, 2.5);
    g.onSample(33, 9, 2.5);
    expect(g.read(40).reason).toBe('still');
    g.onSample(66, 1, 2.5);
    expect(g.read(70).reason).toBe('still');
    for (let t = 100; t < 40 + GATE.holdoverMs; t += 33) {
      g.onSample(t, 1, 2.5);
      expect(g.read(t + 1).state).toBe('hold');
    }
    g.onSample(40 + GATE.holdoverMs, 1, 2.5);
    expect(g.read(40 + GATE.holdoverMs + 1)).toEqual({ state: 'ok', reason: 'ok', validation: 0, reopened: true });
    g.onSample(40 + GATE.holdoverMs + 30, 1, 2.5);
    expect(g.read(40 + GATE.holdoverMs + 31).reopened).toBe(false);
  });

  it('a null slope (re-seeding) does not reset the over-limit count', () => {
    const g = new Gate();
    g.onSample(0, 9, 2.5);
    g.onSample(10, null, 2.5);
    g.onSample(20, 9, 2.5);
    expect(g.read(21).reason).toBe('still');
  });
});
```

- [ ] **Step 2: Chạy test để thấy thất bại**

Run: `npx vitest run test/breath/gate.test.ts`
Expected: FAIL, không tìm thấy module.

- [ ] **Step 3: Viết `src/renderer/breath/gate.ts`**

```ts
// Decides whether breath may drive the wind right now. Spec §5, Gate table.

export const GATE = { staleMs: 300, slopeMin: 8, slopeScaleMul: 3, consecutive: 2, holdoverMs: 1500 } as const;

export type GateState = 'ok' | 'hold' | 'lost';
export type GateReason = 'ok' | 'no-signal' | 'validation' | 'still';

export interface GateReading {
  state: GateState;
  reason: GateReason;
  /** Last SDK validation code (0 = OK); lets the UI show the SDK's own hint. */
  validation: number;
  /** True exactly once, when the gate opens again after a hold or loss. */
  reopened: boolean;
}

export function slopeLimit(scale: number): number {
  return Math.max(GATE.slopeMin, GATE.slopeScaleMul * scale);
}

const OK: GateReading = Object.freeze({ state: 'ok', reason: 'ok', validation: 0, reopened: false });

export class Gate {
  private validation = 0;
  private overCount = 0;
  private lastSampleAt: number | null = null;
  private held: GateReading | null = null;
  private holdUntil = -Infinity;

  onValidation(code: number): void {
    this.validation = code;
  }

  onSample(arrivalMs: number, slope: number | null, scale: number): void {
    this.lastSampleAt = arrivalMs;
    if (slope === null) return;
    this.overCount = Math.abs(slope) > slopeLimit(scale) ? this.overCount + 1 : 0;
  }

  read(nowMs: number): GateReading {
    const raw = this.rawReading(nowMs);
    if (raw) {
      this.held = raw;
      this.holdUntil = nowMs + GATE.holdoverMs;
      return raw;
    }
    if (this.held) {
      if (nowMs < this.holdUntil) return this.held;
      this.held = null;
      return { ...OK, reopened: true };
    }
    return { ...OK };
  }

  private rawReading(nowMs: number): GateReading | null {
    if (this.lastSampleAt === null || nowMs - this.lastSampleAt > GATE.staleMs) {
      return { state: 'lost', reason: 'no-signal', validation: this.validation, reopened: false };
    }
    if (this.validation !== 0) return { state: 'hold', reason: 'validation', validation: this.validation, reopened: false };
    if (this.overCount >= GATE.consecutive) return { state: 'hold', reason: 'still', validation: 0, reopened: false };
    return null;
  }
}
```

- [ ] **Step 4: Chạy test để thấy đạt**

Run: `npx vitest run test/breath/gate.test.ts`
Expected: PASS (8 tests).

- [ ] **Step 5: Commit**

```bash
git add src/renderer/breath/gate.ts test/breath/gate.test.ts
git commit -m "feat: gate for motion, speech, SDK validation and signal loss"
```

---

### Task 6: `WindMapper`

**Files:**
- Create: `src/renderer/breath/windMapper.ts`
- Test: `test/breath/windMapper.test.ts`

**Interfaces:**
- Consumes: `Calibration` (Task 4), `slopeLimit` (Task 5).
- Produces: `WIND`, `windTarget(slope: number | null, cal: Calibration): number`, `class WindSmoother { value: number; step(target: number, gateOk: boolean, dtS: number): number; reset(): void }`.

- [ ] **Step 1: Viết test thất bại**

```ts
// test/breath/windMapper.test.ts
import { describe, expect, it } from 'vitest';
import { WIND, WindSmoother, windTarget } from '../../src/renderer/breath/windMapper';

const cal = { polarity: 1 as const, scale: 2.5, confident: true };

describe('windTarget', () => {
  it('maps the exhale slope to wind, scaled by calibration', () => {
    expect(windTarget(-2.5, cal)).toBeCloseTo(1);
    expect(windTarget(-1.25, cal)).toBeCloseTo(0.5);
  });
  it('inhaling, tiny slopes and null give no wind', () => {
    expect(windTarget(3, cal)).toBe(0);
    expect(windTarget(-0.2, cal)).toBe(0);
    expect(windTarget(null, cal)).toBe(0);
  });
  it('caps at 1.2, and an over-limit slope gives no wind at all', () => {
    expect(windTarget(-5, cal)).toBe(WIND.max);
    expect(windTarget(-8.5, cal)).toBe(0);
  });
  it('honours inverted polarity', () => {
    expect(windTarget(2.5, { ...cal, polarity: -1 })).toBeCloseTo(1);
  });
});

describe('WindSmoother', () => {
  it('rises to ~63% in 80 ms', () => {
    const s = new WindSmoother();
    expect(s.step(1, true, 0.08)).toBeCloseTo(1 - Math.exp(-1), 3);
  });
  it('falls more slowly than it rises', () => {
    const s = new WindSmoother();
    s.value = 1;
    expect(s.step(0, true, 0.08)).toBeGreaterThan(0.8);
  });
  it('decays toward 0 with tau 0.3 s when the gate is closed, whatever the target', () => {
    const s = new WindSmoother();
    s.value = 1;
    expect(s.step(1, false, 0.3)).toBeCloseTo(Math.exp(-1), 3);
  });
  it('ignores non-positive dt', () => {
    const s = new WindSmoother();
    s.value = 0.5;
    expect(s.step(1, true, 0)).toBe(0.5);
  });
});
```

- [ ] **Step 2: Chạy test để thấy thất bại**

Run: `npx vitest run test/breath/windMapper.test.ts`
Expected: FAIL, không tìm thấy module.

- [ ] **Step 3: Viết `src/renderer/breath/windMapper.ts`**

```ts
// Exhale slope → wind 0..1.2, then attack/release smoothing. Spec §5.
import type { Calibration } from './calibrator';
import { slopeLimit } from './gate';

export const WIND = { floor: 0.12, max: 1.2, riseTauS: 0.08, fallTauS: 0.4, gateTauS: 0.3 } as const;

export function windTarget(slope: number | null, cal: Calibration): number {
  if (slope === null || Math.abs(slope) > slopeLimit(cal.scale)) return 0;
  const raw = Math.max(0, -cal.polarity * slope) / cal.scale;
  return raw < WIND.floor ? 0 : Math.min(WIND.max, raw);
}

export class WindSmoother {
  value = 0;

  step(target: number, gateOk: boolean, dtS: number): number {
    if (!(dtS > 0)) return this.value;
    const goal = gateOk ? target : 0;
    const tau = !gateOk ? WIND.gateTauS : goal > this.value ? WIND.riseTauS : WIND.fallTauS;
    this.value += (goal - this.value) * (1 - Math.exp(-dtS / tau));
    return this.value;
  }

  reset(): void {
    this.value = 0;
  }
}
```

- [ ] **Step 4: Chạy test để thấy đạt**

Run: `npx vitest run test/breath/windMapper.test.ts`
Expected: PASS (8 tests).

- [ ] **Step 5: Commit**

```bash
git add src/renderer/breath/windMapper.ts test/breath/windMapper.test.ts
git commit -m "feat: exhale-driven wind mapping and smoothing"
```

---

### Task 7: `BreathEngine` và nghiệm thu trên dữ liệu thật

**Files:**
- Create: `src/renderer/breath/engine.ts`
- Create: `test/helpers/replay.ts`
- Test: `test/breath/engine.test.ts`, `test/breath/acceptance.test.ts`

**Interfaces:**
- Consumes: `ChestSignal` (Task 3), `calibrate`, `Calibration`, `DEFAULT_CALIBRATION`, `SlopePoint` (Task 4), `Gate`, `GateReading` (Task 5), `windTarget`, `WindSmoother` (Task 6), `ChestSample` (Task 1), `Fixture`, `loadFixture` (Task 2).
- Produces:
  - `interface EngineFrame { wind: number; gate: GateReading }`
  - `class BreathEngine { constructor(cal?: Calibration); get calibration(): Calibration; setCalibration(c: Calibration): void; pushSample(s: ChestSample, arrivalMs: number): void; pushValidation(code: number): void; step(nowMs: number): EngineFrame; get lastSampleTMs(): number | null; slopesSince(tMs: number): SlopePoint[] }`
  - `replay(fx: Fixture, cal?: Calibration, stepMs?: number): ReplayFrame[]` với `ReplayFrame = { tMs: number; wind: number; state: GateState }`

- [ ] **Step 1: Viết test thất bại cho engine**

```ts
// test/breath/engine.test.ts
import { describe, expect, it } from 'vitest';
import { BreathEngine } from '../../src/renderer/breath/engine';

describe('BreathEngine', () => {
  it('turns a steady exhale into wind and keeps slopes for calibration', () => {
    const e = new BreathEngine();
    let wind = 0;
    for (let i = 0; i < 60; i++) {
      const t = i * 33;
      e.pushSample({ tMs: t, chest: 10 - i * 0.08 }, t);
      wind = e.step(t).wind;
    }
    expect(wind).toBeGreaterThan(0.3);
    expect(e.lastSampleTMs).toBe(59 * 33);
    expect(e.slopesSince(1000).length).toBeGreaterThan(20);
  });

  it('closes the gate and drops the wind on a validation code', () => {
    const e = new BreathEngine();
    for (let i = 0; i < 60; i++) {
      e.pushSample({ tMs: i * 33, chest: 10 - i * 0.08 }, i * 33);
      e.step(i * 33);
    }
    e.pushValidation(12);
    let f = e.step(60 * 33);
    for (let t = 61 * 33; t < 61 * 33 + 1500; t += 33) {
      e.pushSample({ tMs: t, chest: 5 }, t);
      f = e.step(t);
    }
    expect(f.gate).toMatchObject({ state: 'hold', reason: 'validation', validation: 12 });
    expect(f.wind).toBeLessThan(0.01);
  });

  it('keeps only the last 10 s of slopes', () => {
    const e = new BreathEngine();
    for (let i = 0; i < 400; i++) e.pushSample({ tMs: i * 33, chest: Math.sin(i / 10) }, i * 33);
    expect(e.slopesSince(0)[0].tMs).toBeGreaterThanOrEqual(399 * 33 - 10_000);
  });
});
```

- [ ] **Step 2: Chạy test để thấy thất bại**

Run: `npx vitest run test/breath/engine.test.ts`
Expected: FAIL, không tìm thấy module.

- [ ] **Step 3: Viết `src/renderer/breath/engine.ts`**

```ts
// Composes signal → gate → wind. Live: arrival/now are performance.now(); replay: sample tMs.
import type { ChestSample } from '../../shared/ipc';
import { DEFAULT_CALIBRATION, type Calibration, type SlopePoint } from './calibrator';
import { Gate, type GateReading } from './gate';
import { ChestSignal } from './signal';
import { WindSmoother, windTarget } from './windMapper';

export interface EngineFrame {
  wind: number;
  gate: GateReading;
}

const KEEP_SLOPES_MS = 10_000;

export class BreathEngine {
  private readonly signal = new ChestSignal();
  private readonly gate = new Gate();
  private readonly smoother = new WindSmoother();
  private cal: Calibration;
  private target = 0;
  private lastStep: number | null = null;
  private slopes: SlopePoint[] = [];

  constructor(cal: Calibration = DEFAULT_CALIBRATION) {
    this.cal = { ...cal };
  }

  get calibration(): Calibration {
    return { ...this.cal };
  }

  setCalibration(cal: Calibration): void {
    this.cal = { ...cal };
  }

  get lastSampleTMs(): number | null {
    return this.signal.lastTMs;
  }

  slopesSince(tMs: number): SlopePoint[] {
    return this.slopes.filter((p) => p.tMs >= tMs);
  }

  pushSample(s: ChestSample, arrivalMs: number): void {
    const slope = this.signal.push(s.tMs, s.chest);
    this.gate.onSample(arrivalMs, slope, this.cal.scale);
    this.target = windTarget(slope, this.cal);
    if (slope !== null) {
      this.slopes.push({ tMs: s.tMs, slope });
      const cutoff = s.tMs - KEEP_SLOPES_MS;
      let drop = 0;
      while (drop < this.slopes.length && this.slopes[drop].tMs < cutoff) drop++;
      if (drop) this.slopes.splice(0, drop);
    }
  }

  pushValidation(code: number): void {
    this.gate.onValidation(code);
  }

  step(nowMs: number): EngineFrame {
    const dtS = this.lastStep === null ? 0 : Math.max(0, (nowMs - this.lastStep) / 1000);
    this.lastStep = nowMs;
    const gate = this.gate.read(nowMs);
    if (gate.reopened) {
      this.signal.reset();
      this.target = 0;
    }
    const wind = this.smoother.step(this.target, gate.state === 'ok', dtS);
    return { wind, gate };
  }
}
```

- [ ] **Step 4: Chạy test engine để thấy đạt**

Run: `npx vitest run test/breath/engine.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Viết helper phát lại và test nghiệm thu**

```ts
// test/helpers/replay.ts
import { DEFAULT_CALIBRATION, type Calibration } from '../../src/renderer/breath/calibrator';
import { BreathEngine } from '../../src/renderer/breath/engine';
import type { GateState } from '../../src/renderer/breath/gate';
import type { Fixture } from './fixtures';

export interface ReplayFrame {
  tMs: number;
  wind: number;
  state: GateState;
}

/** Plays a fixture through the engine at a 60 Hz "render" clock that equals the SDK clock. */
export function replay(fx: Fixture, cal: Calibration = DEFAULT_CALIBRATION, stepMs = 1000 / 60): ReplayFrame[] {
  const engine = new BreathEngine(cal);
  const out: ReplayFrame[] = [];
  let si = 0;
  let vi = 0;
  const t1 = fx.samples[fx.samples.length - 1].tMs;
  for (let now = fx.samples[0].tMs; now <= t1; now += stepMs) {
    while (vi < fx.validation.length && fx.validation[vi].tMs <= now) engine.pushValidation(fx.validation[vi++].code);
    while (si < fx.samples.length && fx.samples[si].tMs <= now) {
      const s = fx.samples[si++];
      engine.pushSample(s, s.tMs);
    }
    const f = engine.step(now);
    out.push({ tMs: now, wind: f.wind, state: f.gate.state });
  }
  return out;
}
```

```ts
// test/breath/acceptance.test.ts
// Spec §5 acceptance on the spike recordings (one person, one laptop). Numbers in comments
// are what the 19/12 prototype measured with the same constants.
import { describe, expect, it } from 'vitest';
import { loadFixture, type Fixture } from '../helpers/fixtures';
import { replay, type ReplayFrame } from '../helpers/replay';

const run2 = loadFixture('run2');
const shorts = loadFixture('shorts');
const frames2 = replay(run2);
const framesS = replay(shorts);

/** Frames of a phase, from 2 s after its first chest sample to its last sample. */
function phaseFrames(fx: Fixture, frames: ReplayFrame[], name: string): ReplayFrame[] {
  const p = fx.phases.find((x) => x.name === name)!;
  const inPhase = fx.samples.filter((s) => s.tMs >= p.startMs && s.tMs < p.endMs);
  const a = inPhase[0].tMs + 2000;
  const b = inPhase[inPhase.length - 1].tMs;
  return frames.filter((f) => f.tMs >= a && f.tMs < b);
}
const closedShare = (fs: ReplayFrame[]) => fs.filter((f) => f.state !== 'ok').length / fs.length;
const meanWind = (fs: ReplayFrame[]) => fs.reduce((a, f) => a + f.wind, 0) / Math.max(1, fs.length);
const between = (fs: ReplayFrame[], a: number, b: number) => fs.filter((f) => f.tMs >= a && f.tMs < b);

describe('acceptance on recorded data', () => {
  it('quiet breathing closes the gate less than 5% of the time (prototype: 3.5%)', () => {
    const quiet = [
      ...phaseFrames(run2, frames2, 'warmup'),
      ...phaseFrames(run2, frames2, 'breath'),
      ...['short1', 'short2', 'short3'].flatMap((n) => phaseFrames(shorts, framesS, n)),
    ];
    expect(closedShare(quiet)).toBeLessThan(0.05);
  });

  it('reading aloud closes the gate at least 65% of the time (prototype: 73%)', () => {
    expect(closedShare(phaseFrames(run2, frames2, 'talk'))).toBeGreaterThanOrEqual(0.65);
  });

  it('exhales make wind, and clearly more than inhales (prototype: 15/18, ratio 2.0)', () => {
    const LAG_MS = 400; // the chest leads the key press
    const space = run2.keys.filter((k) => k.key === 'Space');
    const spans: [number, number][] = [];
    for (let i = 0; i + 1 < space.length; i++) {
      if (space[i].down && !space[i + 1].down) spans.push([space[i].tMs - LAG_MS, space[i + 1].tMs - LAG_MS]);
    }
    const rows = spans.slice(0, -1).map(([a, b], i) => ({
      inhale: meanWind(between(frames2, a, b)),
      exhale: meanWind(between(frames2, b, spans[i + 1][0])),
    }));
    const windy = rows.filter((r) => r.exhale > 0.2).length / rows.length;
    const ratio = rows.reduce((s, r) => s + r.exhale, 0) / rows.reduce((s, r) => s + r.inhale, 0);
    expect(windy).toBeGreaterThanOrEqual(0.75);
    expect(ratio).toBeGreaterThanOrEqual(1.8);
  });

  it('no wind in the 1.5 s after uncovering the camera', () => {
    const uncovers = run2.keys.filter((k) => k.key === 'C' && !k.down);
    expect(uncovers).toHaveLength(3);
    for (const u of uncovers) {
      const xs = between(frames2, u.tMs, u.tMs + 1500);
      expect(Math.max(...xs.map((f) => f.wind))).toBeLessThan(0.01);
    }
  });

  it('records how many shoulder rolls the gate catches (known limitation, no pass mark)', () => {
    const rolls = run2.keys.filter((k) => k.key === 'R' && k.down);
    const caught = rolls.filter((r) => between(frames2, r.tMs, r.tMs + 2000).some((f) => f.state !== 'ok')).length;
    console.info(`shoulder rolls caught by the gate: ${caught}/${rolls.length}`);
    expect(rolls.length).toBe(5);
  });
});
```

- [ ] **Step 6: Chạy nghiệm thu**

Run: `npx vitest run test/breath`
Expected: PASS hết. Ghi lại dòng `shoulder rolls caught by the gate: x/5` để dùng trong bài.

Nếu một tiêu chí nghiệm thu không đạt: **không nới tiêu chí**. Chỉnh hằng số trong `GATE` hoặc `WIND`, ghi giá trị mới và lý do vào spec mục 5, rồi chạy lại toàn bộ `npx vitest run`. Nếu chỉnh hằng số mà vẫn không đạt, dừng lại và báo người dùng.

- [ ] **Step 7: Commit**

```bash
git add src/renderer/breath/engine.ts test/helpers/replay.ts test/breath/engine.test.ts test/breath/acceptance.test.ts
git commit -m "feat: breath engine with acceptance tests on recorded data"
```

---

### Task 8: Bản thu, ghi bản thu và thu chèn

**Files:**
- Create: `src/renderer/take/take.ts`, `src/renderer/take/recorder.ts`, `src/renderer/take/punchIn.ts`
- Test: `test/take/take.test.ts`

**Interfaces:**
- Produces:
  - `TAKE = { fps: 30, durationS: 20, frames: 600 }`
  - `interface Take { id: number; label: string; source: 'live' | 'sample'; wind: Float32Array; gated: Uint8Array }`
  - `createTake(id: number, label: string, source: 'live' | 'sample'): Take`
  - `frameIndex(tS: number): number`, `windAt(take: Take, tS: number): number`, `gatedAt(take: Take, tS: number): boolean`
  - `class TakeRecorder { constructor(take: Take, fromS?: number, toS?: number); write(tS: number, wind: number, gated: boolean): void }`
  - `PUNCH = { preS: 2, postS: 2, crossfadeS: 0.15 }`, `punchWindow(cueS: number): { fromS: number; toS: number }`, `applyPunch(base: Take, insert: Take, fromS: number, toS: number, id: number, label: string): Take`

- [ ] **Step 1: Viết test thất bại**

```ts
// test/take/take.test.ts
import { describe, expect, it } from 'vitest';
import { createTake, frameIndex, gatedAt, TAKE, windAt } from '../../src/renderer/take/take';
import { TakeRecorder } from '../../src/renderer/take/recorder';
import { applyPunch, punchWindow } from '../../src/renderer/take/punchIn';

describe('take', () => {
  it('has 600 frames at 30 fps, clamps indices and interpolates', () => {
    const t = createTake(1, 'Take 1', 'live');
    expect(t.wind.length).toBe(TAKE.frames);
    expect(frameIndex(-1)).toBe(0);
    expect(frameIndex(25)).toBe(599);
    t.wind[30] = 1;
    expect(windAt(t, 1)).toBeCloseTo(1);
    expect(windAt(t, 1 - 1 / 60)).toBeCloseTo(0.5);
  });
});

describe('TakeRecorder', () => {
  it('writes the frame for each scene time and fills skipped frames', () => {
    const t = createTake(1, 'Take 1', 'live');
    const r = new TakeRecorder(t);
    r.write(0, 0.2, false);
    r.write(1, 0.8, true); // renderer stalled for a second
    for (let i = 1; i <= 30; i++) expect(t.wind[i]).toBeCloseTo(0.8);
    expect(gatedAt(t, 0.5)).toBe(true);
    expect(t.wind[0]).toBeCloseTo(0.2);
  });
  it('ignores writes outside its window', () => {
    const t = createTake(1, 'Punch', 'live');
    const r = new TakeRecorder(t, 4, 8);
    r.write(3.9, 1, false);
    r.write(8, 1, false);
    expect(Math.max(...t.wind)).toBe(0);
    r.write(4, 1, false);
    expect(t.wind[120]).toBe(1);
  });
});

describe('punch-in', () => {
  it('window is 2 s either side of the cue, clamped to the scene', () => {
    expect(punchWindow(6)).toEqual({ fromS: 4, toS: 8 });
    expect(punchWindow(1)).toEqual({ fromS: 0, toS: 3 });
    expect(punchWindow(19)).toEqual({ fromS: 17, toS: 20 });
  });
  it('replaces the window with a short crossfade and leaves the rest alone', () => {
    const base = createTake(1, 'Take 1', 'live');
    base.wind.fill(0.2);
    const insert = createTake(9, 'insert', 'live');
    insert.wind.fill(1);
    insert.gated.fill(1);
    const out = applyPunch(base, insert, 4, 8, 3, 'Take 1 + punch');
    expect(out.id).toBe(3);
    expect(base.wind[150]).toBeCloseTo(0.2);
    expect(out.wind[100]).toBeCloseTo(0.2);
    expect(out.wind[180]).toBeCloseTo(1);
    expect(out.gated[180]).toBe(1);
    expect(out.wind[121]).toBeGreaterThan(0.2);
    expect(out.wind[121]).toBeLessThan(1);
    expect(out.wind[240]).toBeCloseTo(0.2);
  });
});
```

- [ ] **Step 2: Chạy test để thấy thất bại**

Run: `npx vitest run test/take/take.test.ts`
Expected: FAIL, không tìm thấy module.

- [ ] **Step 3: Viết ba module**

```ts
// src/renderer/take/take.ts
// A take is only the wind envelope (30 points per second) and where the gate was closed. RAM only.

export const TAKE = { fps: 30, durationS: 20, frames: 600 } as const;

export interface Take {
  id: number;
  label: string;
  source: 'live' | 'sample';
  wind: Float32Array;
  gated: Uint8Array;
}

export function createTake(id: number, label: string, source: 'live' | 'sample'): Take {
  return { id, label, source, wind: new Float32Array(TAKE.frames), gated: new Uint8Array(TAKE.frames) };
}

export function frameIndex(tS: number): number {
  return Math.min(TAKE.frames - 1, Math.max(0, Math.floor(tS * TAKE.fps)));
}

export function windAt(take: Take, tS: number): number {
  const x = Math.min(TAKE.frames - 1, Math.max(0, tS * TAKE.fps));
  const i = Math.floor(x);
  const j = Math.min(TAKE.frames - 1, i + 1);
  return take.wind[i] + (take.wind[j] - take.wind[i]) * (x - i);
}

export function gatedAt(take: Take, tS: number): boolean {
  return take.gated[frameIndex(tS)] === 1;
}
```

```ts
// src/renderer/take/recorder.ts
import { frameIndex, TAKE, type Take } from './take';

/** Writes wind into a take at scene time. Frames skipped by a slow renderer get the next value. */
export class TakeRecorder {
  private lastFrame = -1;

  constructor(private readonly take: Take, private readonly fromS = 0, private readonly toS: number = TAKE.durationS) {}

  write(tS: number, wind: number, gated: boolean): void {
    if (tS < this.fromS || tS >= this.toS) return;
    const f = frameIndex(tS);
    const start = this.lastFrame < 0 || f <= this.lastFrame ? f : this.lastFrame + 1;
    for (let i = start; i <= f; i++) {
      this.take.wind[i] = wind;
      this.take.gated[i] = gated ? 1 : 0;
    }
    this.lastFrame = Math.max(this.lastFrame, f);
  }
}
```

```ts
// src/renderer/take/punchIn.ts
import { createTake, TAKE, type Take } from './take';

export const PUNCH = { preS: 2, postS: 2, crossfadeS: 0.15 } as const;

export function punchWindow(cueS: number): { fromS: number; toS: number } {
  return { fromS: Math.max(0, cueS - PUNCH.preS), toS: Math.min(TAKE.durationS, cueS + PUNCH.postS) };
}

/** New take = base, with [fromS, toS) taken from insert and 150 ms crossfades at both edges. */
export function applyPunch(base: Take, insert: Take, fromS: number, toS: number, id: number, label: string): Take {
  const out = createTake(id, label, base.source);
  out.wind.set(base.wind);
  out.gated.set(base.gated);
  const a = Math.round(fromS * TAKE.fps);
  const b = Math.round(toS * TAKE.fps);
  const fade = Math.max(1, Math.round(PUNCH.crossfadeS * TAKE.fps));
  for (let i = a; i < b && i < TAKE.frames; i++) {
    const w = Math.min(1, (i - a + 1) / fade, (b - i) / fade);
    out.wind[i] = base.wind[i] * (1 - w) + insert.wind[i] * w;
    out.gated[i] = w >= 0.5 ? insert.gated[i] : base.gated[i];
  }
  return out;
}
```

- [ ] **Step 4: Chạy test để thấy đạt**

Run: `npx vitest run test/take/take.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add src/renderer/take test/take/take.test.ts
git commit -m "feat: take envelope, recorder and punch-in splice"
```

---

### Task 9: `TakeSession` trong tiến trình main

**Files:**
- Create: `src/main/preview.ts`, `src/main/takeSession.ts`
- Create: `test/helpers/fakeSdk.ts`
- Test: `test/main/preview.test.ts`, `test/main/takeSession.test.ts`

**Interfaces:**
- Consumes: `TakeStatus`, `TakeErrorKind`, `ChestSample`, `PreviewFrame` (Task 1).
- Produces:
  - `previewFrame(buf: Uint8Array, w: number, h: number, stride: number, fmt: number, outW: number): PreviewFrame | null`
  - `interface SdkLike { on(event: string, cb: (...args: any[]) => void): unknown; useCamera(sel: unknown, opts: { width: number; height: number; fps: number }): unknown; start(): void; stopAsync(): Promise<void>; destroy(): Promise<void> }`
  - `interface SdkFactory { hasCamera(): boolean; create(apiKey: string): SdkLike; camera(): unknown; decode(buf: Uint8Array): ChestSample[] }`
  - `interface TakeSink { status(s: TakeStatus): void; sample(s: ChestSample): void; validation(code: number): void; preview(f: PreviewFrame): void; insights(count: number): void }`
  - `SESSION`, `errorKindFor(code: unknown): TakeErrorKind`
  - `class TakeSession { constructor(factory: SdkFactory, sink: TakeSink, apiKey: string | null); get active(): boolean; get insights(): number; start(): boolean; stop(): Promise<void> }`

- [ ] **Step 1: Viết test thất bại cho `preview.ts`**

```ts
// test/main/preview.test.ts
import { describe, expect, it } from 'vitest';
import { previewFrame } from '../../src/main/preview';

describe('previewFrame', () => {
  it('downscales, mirrors and converts RGB to RGBA', () => {
    // 4×2 RGB, red value = x index, stride padded to 16 bytes
    const w = 4, h = 2, stride = 16;
    const buf = new Uint8Array(stride * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) buf[y * stride + x * 3] = x * 10;
    const f = previewFrame(buf, w, h, stride, 0, 2)!;
    expect(f.w).toBe(2);
    expect(f.h).toBe(1);
    expect(Array.from(f.rgba.slice(0, 4))).toEqual([20, 0, 0, 255]); // mirrored: left pixel comes from x = 2
    expect(f.rgba[7]).toBe(255);
  });
  it('swaps channels for BGRA and rejects YUV formats', () => {
    const buf = new Uint8Array([1, 2, 3, 255]);
    expect(Array.from(previewFrame(buf, 1, 1, 4, 3, 1)!.rgba)).toEqual([3, 2, 1, 255]);
    expect(previewFrame(buf, 1, 1, 4, 4, 1)).toBeNull();
  });
});
```

- [ ] **Step 2: Chạy test để thấy thất bại**

Run: `npx vitest run test/main/preview.test.ts`
Expected: FAIL, không tìm thấy module.

- [ ] **Step 3: Viết `src/main/preview.ts`**

```ts
import type { PreviewFrame } from '../shared/ipc';

/** Nearest-neighbour downscale to outW wide, mirrored for a selfie view, RGB/BGR/RGBA/BGRA in → RGBA out. */
export function previewFrame(buf: Uint8Array, w: number, h: number, stride: number, fmt: number, outW: number): PreviewFrame | null {
  if (fmt < 0 || fmt > 3) return null;
  const bpp = fmt < 2 ? 3 : 4;
  const r = fmt === 0 || fmt === 2 ? 0 : 2;
  const b = 2 - r;
  const scale = w / outW;
  const outH = Math.max(1, Math.round(h / scale));
  const rgba = new Uint8Array(outW * outH * 4);
  for (let y = 0; y < outH; y++) {
    const row = Math.min(h - 1, Math.floor(y * scale)) * stride;
    for (let x = 0; x < outW; x++) {
      const o = row + Math.min(w - 1, Math.floor((outW - 1 - x) * scale)) * bpp;
      const d = (y * outW + x) * 4;
      rgba[d] = buf[o + r];
      rgba[d + 1] = buf[o + 1];
      rgba[d + 2] = buf[o + b];
      rgba[d + 3] = 255;
    }
  }
  return { w: outW, h: outH, rgba };
}
```

- [ ] **Step 4: Chạy test để thấy đạt**

Run: `npx vitest run test/main/preview.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Viết SDK giả và test thất bại cho `TakeSession`**

```ts
// test/helpers/fakeSdk.ts
import { EventEmitter } from 'node:events';
import type { ChestSample } from '../../src/shared/ipc';
import type { SdkFactory, SdkLike } from '../../src/main/takeSession';

export class FakeSdk extends EventEmitter implements SdkLike {
  started = 0;
  stopCalls = 0;
  destroyCalls = 0;
  startError: (Error & { code?: number }) | null = null;
  stopError: Error | null = null;
  useCamera(): this {
    return this;
  }
  start(): void {
    if (this.startError) throw this.startError;
    this.started++;
  }
  async stopAsync(): Promise<void> {
    this.stopCalls++;
    if (this.stopError) throw this.stopError;
  }
  async destroy(): Promise<void> {
    this.destroyCalls++;
  }
}

export function fakeFactory(opts: { hasCamera?: boolean; startError?: Error & { code?: number } } = {}) {
  const made: FakeSdk[] = [];
  const factory: SdkFactory = {
    hasCamera: () => opts.hasCamera ?? true,
    camera: () => ({ kind: 'default' }),
    create: () => {
      const sdk = new FakeSdk();
      sdk.startError = opts.startError ?? null;
      made.push(sdk);
      return sdk;
    },
    // The fake encodes samples as JSON so tests can emit them.
    decode: (buf) => JSON.parse(Buffer.from(buf).toString('utf8')) as ChestSample[],
  };
  return { factory, made };
}

export const metricsBuf = (samples: ChestSample[]) => Buffer.from(JSON.stringify(samples));
```

```ts
// test/main/takeSession.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION, TakeSession, type TakeSink } from '../../src/main/takeSession';
import { fakeFactory, metricsBuf } from '../helpers/fakeSdk';

function sink() {
  const calls: { ch: string; v: unknown }[] = [];
  const s: TakeSink = {
    status: (v) => calls.push({ ch: 'status', v }),
    sample: (v) => calls.push({ ch: 'sample', v }),
    validation: (v) => calls.push({ ch: 'validation', v }),
    preview: (v) => calls.push({ ch: 'preview', v }),
    insights: (v) => calls.push({ ch: 'insights', v }),
  };
  const statuses = () => calls.filter((c) => c.ch === 'status').map((c) => c.v);
  return { s, calls, statuses };
}
const flush = () => vi.advanceTimersByTimeAsync(0);

describe('TakeSession', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('refuses to start without a key and never creates an SDK', () => {
    const { factory, made } = fakeFactory();
    const k = sink();
    expect(new TakeSession(factory, k.s, null).start()).toBe(false);
    expect(made).toHaveLength(0);
    expect(k.statuses()).toEqual([{ phase: 'error', errorKind: 'no-key' }]);
  });

  it('reports a camera error when there is no camera', () => {
    const { factory } = fakeFactory({ hasCamera: false });
    const k = sink();
    expect(new TakeSession(factory, k.s, 'key').start()).toBe(false);
    expect(k.statuses()).toEqual([{ phase: 'error', errorKind: 'camera' }]);
  });

  it('opens, runs, and stops itself 34 s after running', async () => {
    const { factory, made } = fakeFactory();
    const k = sink();
    const t = new TakeSession(factory, k.s, 'key');
    expect(t.start()).toBe(true);
    expect(k.statuses()).toEqual([{ phase: 'opening' }]);
    await vi.advanceTimersByTimeAsync(6000);
    made[0].emit('processingStatus', 3);
    expect(k.statuses()).toEqual([{ phase: 'opening' }, { phase: 'running' }]);
    await vi.advanceTimersByTimeAsync(SESSION.maxRunningMs - 1);
    expect(made[0].stopCalls).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    await flush();
    expect(made[0].stopCalls).toBe(1);
    expect(made[0].destroyCalls).toBe(1);
    expect(k.statuses().at(-1)).toEqual({ phase: 'stopped' });
    expect(t.active).toBe(false);
  });

  it('fails with start-timeout when the SDK never runs', async () => {
    const { factory, made } = fakeFactory();
    const k = sink();
    new TakeSession(factory, k.s, 'key').start();
    await vi.advanceTimersByTimeAsync(SESSION.startTimeoutMs);
    await flush();
    expect(made[0].destroyCalls).toBe(1);
    expect(k.statuses().at(-1)).toEqual({ phase: 'error', errorKind: 'start-timeout' });
  });

  it('counts insights but never forwards their content', () => {
    const { factory, made } = fakeFactory();
    const k = sink();
    const t = new TakeSession(factory, k.s, 'key');
    t.start();
    made[0].emit('insight', Buffer.from('SECRET breathing rate 12.8'), 7);
    expect(t.insights).toBe(1);
    expect(k.calls.filter((c) => c.ch === 'insights')).toEqual([{ ch: 'insights', v: 1 }]);
    expect(JSON.stringify(k.calls)).not.toContain('SECRET');
  });

  it.each([
    [2, 'auth'],
    [4, 'credits'],
    [5, 'network'],
    [6, 'network'],
    [7, 'camera'],
    [8, 'sdk'],
  ])('maps SDK error code %i to %s after tearing down', async (code, kind) => {
    const { factory, made } = fakeFactory();
    const k = sink();
    new TakeSession(factory, k.s, 'key').start();
    made[0].emit('error', code, 'boom', false);
    await flush();
    expect(made[0].destroyCalls).toBe(1);
    expect(k.statuses().at(-1)).toEqual({ phase: 'error', errorKind: kind, detail: 'boom' });
  });

  it('maps an exception thrown by start()', async () => {
    const err = Object.assign(new Error('bad key'), { code: 2 });
    const { factory, made } = fakeFactory({ startError: err });
    const k = sink();
    expect(new TakeSession(factory, k.s, 'key').start()).toBe(false);
    await flush();
    expect(made[0].destroyCalls).toBe(1);
    expect(k.statuses().at(-1)).toEqual({ phase: 'error', errorKind: 'auth', detail: 'bad key' });
  });

  it('forwards samples and only changed validation codes', () => {
    const { factory, made } = fakeFactory();
    const k = sink();
    new TakeSession(factory, k.s, 'key').start();
    made[0].emit('metrics', metricsBuf([{ tMs: 1, chest: 0.5 }, { tMs: 2, chest: 0.6 }]), 0);
    for (const code of [0, 0, 12, 12, 0]) made[0].emit('validationStatus', code, 0, 'hint');
    expect(k.calls.filter((c) => c.ch === 'sample').map((c) => c.v)).toEqual([{ tMs: 1, chest: 0.5 }, { tMs: 2, chest: 0.6 }]);
    expect(k.calls.filter((c) => c.ch === 'validation').map((c) => c.v)).toEqual([0, 12, 0]);
  });

  it('ignores a second start while active', () => {
    const { factory, made } = fakeFactory();
    const t = new TakeSession(factory, sink().s, 'key');
    expect(t.start()).toBe(true);
    expect(t.start()).toBe(false);
    expect(made).toHaveLength(1);
  });

  it('concurrent stops destroy once, and late callbacks are ignored', async () => {
    const { factory, made } = fakeFactory();
    const k = sink();
    const t = new TakeSession(factory, k.s, 'key');
    t.start();
    await Promise.all([t.stop(), t.stop()]);
    expect(made[0].destroyCalls).toBe(1);
    const before = k.calls.length;
    made[0].emit('metrics', metricsBuf([{ tMs: 9, chest: 1 }]), 0);
    made[0].emit('processingStatus', 3);
    made[0].emit('insight', Buffer.from('late'), 1);
    expect(k.calls.length).toBe(before);
  });

  it('still destroys and reports stopped when stopAsync rejects', async () => {
    const { factory, made } = fakeFactory();
    const k = sink();
    const t = new TakeSession(factory, k.s, 'key');
    t.start();
    made[0].stopError = new Error('stop failed');
    await t.stop();
    expect(made[0].destroyCalls).toBe(1);
    expect(k.statuses().at(-1)).toEqual({ phase: 'stopped' });
  });

  it('sends previews while opening and for the first 7 s of running only, at most every 100 ms', async () => {
    const { factory, made } = fakeFactory();
    const k = sink();
    new TakeSession(factory, k.s, 'key').start();
    const frame = () => made[0].emit('videoOutput', new Uint8Array(4 * 4 * 3), 4, 4, 12, 0, 0);
    frame();
    frame();
    expect(k.calls.filter((c) => c.ch === 'preview')).toHaveLength(1);
    made[0].emit('processingStatus', 3);
    await vi.advanceTimersByTimeAsync(SESSION.previewRunningMs + 1);
    frame();
    expect(k.calls.filter((c) => c.ch === 'preview')).toHaveLength(1);
  });
});
```

- [ ] **Step 6: Chạy test để thấy thất bại**

Run: `npx vitest run test/main/takeSession.test.ts`
Expected: FAIL, không tìm thấy module `takeSession`.

- [ ] **Step 7: Viết `src/main/takeSession.ts`**

```ts
// One take = one SmartSpectra SDK instance. Hard stop 34 s after running (the SDK's
// auto LLM insight first fired ~41 s into a session in the spike). No electron/SDK imports
// here so it can be tested with a fake.
import type { ChestSample, PreviewFrame, TakeErrorKind, TakeStatus } from '../shared/ipc';
import { previewFrame } from './preview';

export interface SdkLike {
  on(event: string, cb: (...args: any[]) => void): unknown;
  useCamera(selection: unknown, opts: { width: number; height: number; fps: number }): unknown;
  start(): void;
  stopAsync(): Promise<void>;
  destroy(): Promise<void>;
}

export interface SdkFactory {
  hasCamera(): boolean;
  camera(): unknown;
  create(apiKey: string): SdkLike;
  decode(buf: Uint8Array): ChestSample[];
}

export interface TakeSink {
  status(s: TakeStatus): void;
  sample(s: ChestSample): void;
  validation(code: number): void;
  preview(f: PreviewFrame): void;
  insights(count: number): void;
}

export const SESSION = {
  maxRunningMs: 34_000,
  startTimeoutMs: 30_000,
  previewRunningMs: 7_000,
  previewIntervalMs: 100,
  previewWidth: 160,
  camera: { width: 1280, height: 720, fps: 30 },
} as const;

const RUNNING = 3;

export function errorKindFor(code: unknown): TakeErrorKind {
  switch (Number(code)) {
    case 2: return 'auth';
    case 4: return 'credits';
    case 5:
    case 6: return 'network';
    case 7: return 'camera';
    default: return 'sdk';
  }
}

export class TakeSession {
  private sdk: SdkLike | null = null;
  private teardown: Promise<void> | null = null;
  private startTimer: ReturnType<typeof setTimeout> | null = null;
  private runTimer: ReturnType<typeof setTimeout> | null = null;
  private runningAt: number | null = null;
  private lastValidation: number | null = null;
  private lastPreviewAt = -Infinity;
  private insightCount = 0;

  constructor(private readonly factory: SdkFactory, private readonly sink: TakeSink, private readonly apiKey: string | null) {}

  get active(): boolean {
    return this.sdk !== null;
  }

  get insights(): number {
    return this.insightCount;
  }

  start(): boolean {
    if (this.sdk || this.teardown) return false;
    if (!this.apiKey) {
      this.sink.status({ phase: 'error', errorKind: 'no-key' });
      return false;
    }
    if (!this.factory.hasCamera()) {
      this.sink.status({ phase: 'error', errorKind: 'camera' });
      return false;
    }
    let sdk: SdkLike;
    try {
      sdk = this.factory.create(this.apiKey);
    } catch (e) {
      const err = e as { code?: unknown; message?: string };
      this.sink.status({ phase: 'error', errorKind: errorKindFor(err.code), detail: err.message ?? String(e) });
      return false;
    }
    this.sdk = sdk;
    this.runningAt = null;
    this.lastValidation = null;
    this.lastPreviewAt = -Infinity;
    this.wire(sdk);
    try {
      sdk.useCamera(this.factory.camera(), { ...SESSION.camera });
      sdk.start();
    } catch (e) {
      const err = e as { code?: unknown; message?: string };
      void this.fail(errorKindFor(err.code), err.message ?? String(e));
      return false;
    }
    this.sink.status({ phase: 'opening' });
    this.startTimer = setTimeout(() => void this.fail('start-timeout'), SESSION.startTimeoutMs);
    return true;
  }

  /** Stop the camera now. Safe to call repeatedly and concurrently. */
  async stop(): Promise<void> {
    if (!this.sdk) {
      await this.teardown;
      return;
    }
    await this.tearDown();
    this.sink.status({ phase: 'stopped' });
  }

  private wire(sdk: SdkLike): void {
    const live = () => this.sdk === sdk;
    sdk.on('processingStatus', (status: number) => {
      if (!live() || status !== RUNNING || this.runningAt !== null) return;
      this.runningAt = Date.now();
      this.clearTimers();
      this.sink.status({ phase: 'running' });
      this.runTimer = setTimeout(() => void this.stop(), SESSION.maxRunningMs);
    });
    sdk.on('metrics', (buf: Uint8Array) => {
      if (!live()) return;
      for (const s of this.factory.decode(buf)) this.sink.sample(s);
    });
    sdk.on('validationStatus', (code: number) => {
      if (!live() || code === this.lastValidation) return;
      this.lastValidation = code;
      this.sink.validation(code);
    });
    sdk.on('insight', () => {
      if (!live()) return;
      this.insightCount++;
      this.sink.insights(this.insightCount); // the content is never read or forwarded
    });
    sdk.on('error', (code: number, message: string) => {
      if (live()) void this.fail(errorKindFor(code), message);
    });
    sdk.on('videoOutput', (buf: Uint8Array, w: number, h: number, stride: number, fmt: number) => {
      if (!live()) return;
      const now = Date.now();
      if (this.runningAt !== null && now - this.runningAt > SESSION.previewRunningMs) return;
      if (now - this.lastPreviewAt < SESSION.previewIntervalMs) return;
      this.lastPreviewAt = now;
      const frame = previewFrame(buf, w, h, stride, fmt, SESSION.previewWidth);
      if (frame) this.sink.preview(frame);
    });
  }

  private async fail(kind: TakeErrorKind, detail?: string): Promise<void> {
    if (!this.sdk) return;
    await this.tearDown();
    this.sink.status(detail === undefined ? { phase: 'error', errorKind: kind } : { phase: 'error', errorKind: kind, detail });
  }

  private tearDown(): Promise<void> {
    const sdk = this.sdk;
    if (!sdk) return this.teardown ?? Promise.resolve();
    this.sdk = null;
    this.clearTimers();
    this.teardown = (async () => {
      try {
        await sdk.stopAsync();
      } catch {
        // stopping a session that never ran can throw; destroy() below still releases the camera
      }
      try {
        await sdk.destroy();
      } catch {
        // nothing left to release
      }
    })().finally(() => {
      this.teardown = null;
    });
    return this.teardown;
  }

  private clearTimers(): void {
    if (this.startTimer) clearTimeout(this.startTimer);
    if (this.runTimer) clearTimeout(this.runTimer);
    this.startTimer = null;
    this.runTimer = null;
  }
}
```

- [ ] **Step 8: Chạy test để thấy đạt**

Run: `npx vitest run test/main`
Expected: PASS hết (env, preview, takeSession).

- [ ] **Step 9: Commit**

```bash
git add src/main/preview.ts src/main/takeSession.ts test/helpers/fakeSdk.ts test/main
git commit -m "feat: take session with 34 s hard stop and insight-blind forwarding"
```

---

### Task 10: Nối SDK thật, IPC, preload; phép thử chỉ yêu cầu sóng ngực

**Files:**
- Create: `src/main/sdkFactory.ts`, `scripts/probe-chest-only.cjs`
- Modify (viết lại): `src/main/main.ts`, `src/preload/preload.ts`

**Interfaces:**
- Consumes: `TakeSession`, `SdkFactory`, `TakeSink`, `SESSION` (Task 9), `loadApiKey` (Task 1), `CH`, `QosBridge` (Task 1).
- Produces: `REQUESTED_METRICS: number[]`, `realSdkFactory(): SdkFactory`. Ở renderer có `window.qos: QosBridge`.

- [ ] **Step 1: Viết `scripts/probe-chest-only.cjs`**

```js
// One-off probe (costs ~2 credits): run the SDK for 60 s requesting ONLY the chest trace.
// Question: do chest samples still arrive, and does the auto LLM insight still fire (~41 s)?
// Run: npx electron scripts/probe-chest-only.cjs   (sit in frame, breathe quietly)
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const { SmartSpectraSDK, CameraSelection, MetricType, SmartSpectraLogLevel } = require('@smartspectra/node-sdk');
const { decodeMetrics } = require('@smartspectra/node-sdk/messages');

function key() {
  const text = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8');
  const m = text.match(/^\s*PRESAGE_API_KEY\s*=\s*(.*?)\s*$/m);
  return m ? m[1].replace(/^["']|["']$/g, '') : null;
}

app.whenReady().then(async () => {
  const counts = { upper: 0, lower: 0, rate: 0, insights: 0, errors: [] };
  let runningAt = null;
  const sdk = new SmartSpectraSDK({
    apiKey: key(),
    requestedMetrics: [MetricType.CHEST_BREATHING],
    enableTelemetry: false,
    logLevel: SmartSpectraLogLevel.kError,
  });
  sdk.on('processingStatus', (s) => { if (s === 3 && runningAt === null) runningAt = Date.now(); });
  sdk.on('metrics', (buf) => {
    const b = decodeMetrics(buf).breathing || {};
    counts.upper += (b.upperTrace || []).length;
    counts.lower += (b.lowerTrace || []).length;
    counts.rate += (b.rate || []).length;
  });
  sdk.on('insight', () => { counts.insights++; console.log(`insight at ${((Date.now() - runningAt) / 1000).toFixed(1)} s`); });
  sdk.on('error', (code, message) => counts.errors.push(`${code} ${message}`));
  const cams = SmartSpectraSDK.availableCameras();
  sdk.useCamera(cams.length ? CameraSelection.byId(cams[0].id) : CameraSelection.default, { width: 1280, height: 720, fps: 30 });
  try {
    sdk.start();
  } catch (e) {
    console.log('start() threw:', e.code, e.message);
    app.exit(1);
    return;
  }
  const tick = setInterval(() => console.log(runningAt ? `${((Date.now() - runningAt) / 1000).toFixed(0)} s` : 'opening', JSON.stringify(counts)), 5000);
  const wait = () => new Promise((r) => setTimeout(r, 1000));
  while (runningAt === null || Date.now() - runningAt < 60_000) await wait();
  clearInterval(tick);
  await sdk.stopAsync().catch(() => {});
  await sdk.destroy().catch(() => {});
  console.log('RESULT', JSON.stringify(counts));
  app.exit(0);
});
```

- [ ] **Step 2: Chạy phép thử cùng người dùng**

Nhờ người dùng ngồi vào khung hình, thở yên, không nói, rồi chạy (khoảng 75 giây, tốn khoảng 2 credit):

Run: `npx electron scripts/probe-chest-only.cjs`
Expected: dòng `RESULT` có `upper` khoảng 1 600 mẫu trở lên. Ghi lại `insights` và `rate`.

Quyết định cho Step 3:
- Nếu `upper > 1000` và `insights === 0`: dùng `[MetricType.CHEST_BREATHING]`. Ghi vào `spike/RESULTS.md` và spec mục 6 rằng không yêu cầu nhịp thở thì không có insight trong 60 giây (lớp chặn thứ hai).
- Nếu `start()` ném lỗi, `upper` gần 0, hoặc `insights > 0`: giữ `[...breathingMetrics]`. Ghi kết quả vào hai file đó; hẹn giờ 34 giây vẫn là lớp bảo vệ chính.

- [ ] **Step 3: Viết `src/main/sdkFactory.ts`**

Đặt `REQUESTED_METRICS` theo quyết định ở Step 2. Code dưới đây là nhánh "chỉ sóng ngực"; nếu dùng nhánh còn lại thì thay dòng đó bằng `export const REQUESTED_METRICS: number[] = [...breathingMetrics];` và import thêm `breathingMetrics`.

```ts
import { CameraSelection, MetricType, SmartSpectraLogLevel, SmartSpectraSDK } from '@smartspectra/node-sdk';
import { decodeMetrics } from '@smartspectra/node-sdk/messages';
import type { ChestSample } from '../shared/ipc';
import type { SdkFactory, SdkLike } from './takeSession';

/** Decided by scripts/probe-chest-only.cjs on 2026-12-19; see spike/RESULTS.md. */
export const REQUESTED_METRICS: number[] = [MetricType.CHEST_BREATHING];

const toNumber = (v: unknown): number => (typeof v === 'number' ? v : Number(String(v)));

export function realSdkFactory(): SdkFactory {
  return {
    hasCamera: () => SmartSpectraSDK.availableCameras().length > 0,
    camera: () => {
      const cams = SmartSpectraSDK.availableCameras();
      return cams.length ? CameraSelection.byId(cams[0].id) : CameraSelection.default;
    },
    create: (apiKey: string): SdkLike =>
      new SmartSpectraSDK({
        apiKey,
        requestedMetrics: REQUESTED_METRICS,
        enableTelemetry: false,
        logLevel: SmartSpectraLogLevel.kError,
      }) as unknown as SdkLike,
    decode: (buf: Uint8Array): ChestSample[] => {
      const upper = decodeMetrics(buf as Buffer).breathing?.upperTrace ?? [];
      return upper
        .map((m) => ({ tMs: toNumber(m.timestamp) / 1000, chest: Number(m.value) }))
        .filter((s) => Number.isFinite(s.tMs) && Number.isFinite(s.chest));
    },
  };
}
```

Nếu `tsc` báo kiểu của `decodeMetrics(...)` khác (ví dụ không có `breathing`), mở `node_modules/@smartspectra/node-sdk/js/messages/index.d.ts` và sửa đường dẫn trường cho đúng; phép thử đã đọc được `breathing.upperTrace[].value` và `.timestamp` (µs, có thể là Long).

- [ ] **Step 4: Viết lại `src/main/main.ts`**

```ts
import { app, BrowserWindow, ipcMain, session } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { CH, type TakeStatus } from '../shared/ipc';
import { loadApiKey } from './env';
import { realSdkFactory } from './sdkFactory';
import { TakeSession, type TakeSink } from './takeSession';

let win: BrowserWindow | null = null;
const apiKey = loadApiKey(path.join(app.getAppPath(), '.env'));

const send = (channel: string, payload: unknown) => {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
};
const sink: TakeSink = {
  status: (s: TakeStatus) => send(CH.status, s),
  sample: (s) => send(CH.sample, s),
  validation: (code) => send(CH.validation, code),
  preview: (f) => send(CH.preview, f),
  insights: (count) => send(CH.insights, count),
};
const take = new TakeSession(realSdkFactory(), sink, apiKey);

ipcMain.handle(CH.hasKey, () => apiKey !== null);
ipcMain.handle(CH.start, () => take.start());
ipcMain.handle(CH.stop, () => take.stop());

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  win = new BrowserWindow({
    width: 1100,
    height: 760,
    backgroundColor: '#101114',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.on('close', () => void take.stop());
  win.loadFile(path.join(__dirname, 'index.html'));

  const snap = process.env.QOS_SNAPSHOT;
  if (snap) {
    win.webContents.once('did-finish-load', () => setTimeout(async () => {
      fs.writeFileSync(snap, (await win!.webContents.capturePage()).toPNG());
      app.quit();
    }, 800));
  }
});

let quitting = false;
app.on('before-quit', (e) => {
  if (quitting || !take.active) return;
  e.preventDefault();
  quitting = true;
  void take.stop().finally(() => app.quit());
});
app.on('window-all-closed', () => app.quit());
```

- [ ] **Step 5: Viết lại `src/preload/preload.ts`**

```ts
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { CH, type QosBridge } from '../shared/ipc';

const subscribe = <T>(channel: string) => (cb: (value: T) => void) => {
  const handler = (_e: IpcRendererEvent, value: T) => cb(value);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
};

const bridge: QosBridge = {
  hasKey: () => ipcRenderer.invoke(CH.hasKey),
  startTake: () => ipcRenderer.invoke(CH.start),
  stopTake: () => ipcRenderer.invoke(CH.stop),
  onStatus: subscribe(CH.status),
  onSample: subscribe(CH.sample),
  onValidation: subscribe(CH.validation),
  onPreview: subscribe(CH.preview),
  onInsights: subscribe(CH.insights),
};

contextBridge.exposeInMainWorld('qos', bridge);
```

- [ ] **Step 6: Kiểm tra kiểu, test và build**

Run: `npx tsc --noEmit; npx vitest run; npm run build`
Expected: không lỗi kiểu, mọi test đạt, build ra 3 bundle. Mở `dist/main.js` và tìm `PRESAGE_API_KEY`: chỉ được xuất hiện trong code của `env.ts`, không có giá trị key nào.

- [ ] **Step 7: Commit**

```bash
git add src/main/sdkFactory.ts src/main/main.ts src/preload/preload.ts scripts/probe-chest-only.cjs spike/RESULTS.md docs/superpowers/specs/2026-12-19-quiet-on-set-design.md
git commit -m "feat: wire the real SDK, IPC bridge and Electron hardening"
```

---

### Task 11: Tiếng gió tổng hợp

**Files:**
- Create: `src/renderer/audio/wind.ts`
- Test: `test/audio/wind.test.ts`

**Interfaces:**
- Produces: `WIND_AUDIO`, `windGain(w: number): number`, `windCutoff(w: number): number`, `pinkNoise(length: number, seed?: number): Float32Array`, `class WindVoice { constructor(ctx: AudioContext, dest: AudioNode); set(wind: number): void; dispose(): void }`.
- Hai hàm ánh xạ và `pinkNoise` là hàm thuần, có test. `WindVoice` chạm vào Web Audio nên được kiểm bằng tai ở Task 13.

- [ ] **Step 1: Viết test thất bại**

```ts
// test/audio/wind.test.ts
import { describe, expect, it } from 'vitest';
import { pinkNoise, WIND_AUDIO, windCutoff, windGain } from '../../src/renderer/audio/wind';

describe('wind audio mapping', () => {
  it('gain is 0 at rest, max at full wind, monotonic and clamped', () => {
    expect(windGain(0)).toBe(0);
    expect(windGain(1.2)).toBeCloseTo(WIND_AUDIO.gainMax);
    expect(windGain(5)).toBeCloseTo(WIND_AUDIO.gainMax);
    expect(windGain(-1)).toBe(0);
    expect(windGain(0.6)).toBeLessThan(windGain(0.9));
  });
  it('cutoff spans 400 → 2400 Hz exponentially', () => {
    expect(windCutoff(0)).toBeCloseTo(400);
    expect(windCutoff(1.2)).toBeCloseTo(2400);
    expect(windCutoff(0.6)).toBeCloseTo(Math.sqrt(400 * 2400));
  });
  it('pink noise is deterministic, bounded and not silent', () => {
    const a = pinkNoise(48000, 7);
    expect(Array.from(a.slice(0, 5))).toEqual(Array.from(pinkNoise(48000, 7).slice(0, 5)));
    expect(a.reduce((m, x) => Math.max(m, Math.abs(x)), 0)).toBeLessThanOrEqual(1);
    const rms = Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);
    expect(rms).toBeGreaterThan(0.05);
  });
});
```

- [ ] **Step 2: Chạy test để thấy thất bại**

Run: `npx vitest run test/audio/wind.test.ts`
Expected: FAIL, không tìm thấy module.

- [ ] **Step 3: Viết `src/renderer/audio/wind.ts`**

```ts
// Wind = looped pink noise → highpass → lowpass(cutoff from wind) → gain(power curve). All synthesised.

export const WIND_AUDIO = { gainMax: 0.5, cutoffMin: 400, cutoffMax: 2400, highpassHz: 150, rampS: 0.03, noiseSeconds: 4 } as const;

const unit = (w: number) => Math.min(1, Math.max(0, w / 1.2));

export function windGain(w: number): number {
  const x = unit(w);
  return WIND_AUDIO.gainMax * x * x;
}

export function windCutoff(w: number): number {
  return WIND_AUDIO.cutoffMin * Math.pow(WIND_AUDIO.cutoffMax / WIND_AUDIO.cutoffMin, unit(w));
}

/** Paul Kellet's economy pink filter over a seeded LCG white noise, normalised to ±1. */
export function pinkNoise(length: number, seed = 1): Float32Array {
  const out = new Float32Array(length);
  let s = seed >>> 0 || 1;
  let b0 = 0, b1 = 0, b2 = 0;
  let peak = 0;
  for (let i = 0; i < length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const white = s / 2147483648 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    const v = b0 + b1 + b2 + white * 0.1848;
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  if (peak > 0) for (let i = 0; i < length; i++) out[i] /= peak;
  return out;
}

export class WindVoice {
  private readonly source: AudioBufferSourceNode;
  private readonly lowpass: BiquadFilterNode;
  private readonly gain: GainNode;

  constructor(private readonly ctx: AudioContext, dest: AudioNode) {
    const len = Math.floor(ctx.sampleRate * WIND_AUDIO.noiseSeconds);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    buffer.copyToChannel(pinkNoise(len, 7), 0);
    this.source = ctx.createBufferSource();
    this.source.buffer = buffer;
    this.source.loop = true;
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = WIND_AUDIO.highpassHz;
    this.lowpass = ctx.createBiquadFilter();
    this.lowpass.type = 'lowpass';
    this.lowpass.frequency.value = WIND_AUDIO.cutoffMin;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.source.connect(highpass).connect(this.lowpass).connect(this.gain).connect(dest);
    this.source.start();
  }

  set(wind: number): void {
    const t = this.ctx.currentTime;
    this.gain.gain.setTargetAtTime(windGain(wind), t, WIND_AUDIO.rampS);
    this.lowpass.frequency.setTargetAtTime(windCutoff(wind), t, WIND_AUDIO.rampS);
  }

  dispose(): void {
    this.source.stop();
    this.gain.disconnect();
  }
}
```

- [ ] **Step 4: Chạy test để thấy đạt**

Run: `npx vitest run test/audio/wind.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/renderer/audio/wind.ts test/audio/wind.test.ts
git commit -m "feat: synthesised wind voice"
```

---

### Task 12: Luồng một lượt thu và nguồn bản mẫu

**Files:**
- Create: `src/renderer/take/flow.ts`, `src/renderer/take/sampleFeed.ts`
- Test: `test/take/flow.test.ts`, `test/take/sampleFeed.test.ts`

**Interfaces:**
- Consumes: `TAKE` (Task 8), `ChestSample` (Task 1).
- Produces:
  - `FLOW = { calibrateMs: 4000, countdownMs: 3000 }`
  - `type FlowPhase = 'idle' | 'opening' | 'calibrating' | 'countdown' | 'performing' | 'done'`
  - `interface FlowView { phase: FlowPhase; phaseElapsedMs: number; sceneS: number | null }`
  - `class TakeFlow { constructor(fromS?: number, toS?: number); open(nowMs: number): void; running(nowMs: number): void; view(nowMs: number): FlowView; get fromS(): number; get toS(): number }`
  - `interface SampleTake { samples: ChestSample[]; validation: { tMs: number; code: number }[] }`
  - `class SampleFeed { constructor(data: SampleTake, openingMs?: number); start(nowMs: number): void; poll(nowMs: number): { running: boolean; samples: ChestSample[]; validation: number[]; ended: boolean } }`

`SampleFeed` giả lập phía main cho chế độ bản mẫu: sau `openingMs` (mặc định 1 500 ms) thì báo "running", rồi trả các mẫu đến hạn theo thời gian thực. Mẫu được dời mốc thời gian để `tMs` tăng liên tục, nên `BreathEngine` xử lý y như dữ liệu trực tiếp.

- [ ] **Step 1: Viết test thất bại**

```ts
// test/take/flow.test.ts
import { describe, expect, it } from 'vitest';
import { FLOW, TakeFlow } from '../../src/renderer/take/flow';

describe('TakeFlow', () => {
  it('walks opening → calibrating → countdown → performing → done', () => {
    const f = new TakeFlow();
    expect(f.view(0).phase).toBe('idle');
    f.open(100);
    expect(f.view(5000)).toMatchObject({ phase: 'opening', phaseElapsedMs: 4900, sceneS: null });
    f.running(7000);
    expect(f.view(7000 + 3999)).toMatchObject({ phase: 'calibrating', phaseElapsedMs: 3999 });
    expect(f.view(7000 + FLOW.calibrateMs).phase).toBe('countdown');
    const perf = 7000 + FLOW.calibrateMs + FLOW.countdownMs;
    expect(f.view(perf + 10_000)).toMatchObject({ phase: 'performing', sceneS: 10 });
    expect(f.view(perf + 20_000).phase).toBe('done');
  });
  it('a punch-in performs only its window, in scene time', () => {
    const f = new TakeFlow(4, 8);
    f.open(0);
    f.running(0);
    const perf = FLOW.calibrateMs + FLOW.countdownMs;
    expect(f.view(perf).sceneS).toBe(4);
    expect(f.view(perf + 3999).sceneS).toBeCloseTo(7.999);
    expect(f.view(perf + 4000).phase).toBe('done');
  });
  it('the whole take stays under the 34 s hard stop', () => {
    expect(FLOW.calibrateMs + FLOW.countdownMs + 20_000).toBeLessThan(34_000);
  });
});
```

```ts
// test/take/sampleFeed.test.ts
import { describe, expect, it } from 'vitest';
import { SampleFeed } from '../../src/renderer/take/sampleFeed';

const data = {
  samples: [{ tMs: 0, chest: 1 }, { tMs: 33, chest: 2 }, { tMs: 66, chest: 3 }],
  validation: [{ tMs: 0, code: 0 }, { tMs: 40, code: 12 }],
};

describe('SampleFeed', () => {
  it('opens, then releases samples and validation codes on time, then ends', () => {
    const f = new SampleFeed(data, 1000);
    f.start(500);
    expect(f.poll(1400)).toEqual({ running: false, samples: [], validation: [], ended: false });
    const a = f.poll(1500);
    expect(a.running).toBe(true);
    expect(a.samples.map((s) => s.chest)).toEqual([1]);
    expect(a.validation).toEqual([0]);
    const b = f.poll(1540);
    expect(b.samples.map((s) => s.chest)).toEqual([2]);
    expect(b.validation).toEqual([12]);
    expect(f.poll(1566).samples.map((s) => s.chest)).toEqual([3]);
    expect(f.poll(1600).ended).toBe(true);
  });
  it('re-times samples onto the feed clock so tMs keeps increasing across runs', () => {
    const f = new SampleFeed(data, 0);
    f.start(10_000);
    expect(f.poll(10_000).samples[0].tMs).toBe(10_000);
    const g = new SampleFeed(data, 0);
    g.start(20_000);
    expect(g.poll(20_033).samples.map((s) => s.tMs)).toEqual([20_000, 20_033]);
  });
});
```

- [ ] **Step 2: Chạy test để thấy thất bại**

Run: `npx vitest run test/take/flow.test.ts test/take/sampleFeed.test.ts`
Expected: FAIL, không tìm thấy module.

- [ ] **Step 3: Viết hai module**

```ts
// src/renderer/take/flow.ts
// Timeline of one take in renderer time. Spec §5: calibrate 4 s, countdown 3 s, perform 20 s (or the punch window).
import { TAKE } from './take';

export const FLOW = { calibrateMs: 4000, countdownMs: 3000 } as const;

export type FlowPhase = 'idle' | 'opening' | 'calibrating' | 'countdown' | 'performing' | 'done';

export interface FlowView {
  phase: FlowPhase;
  phaseElapsedMs: number;
  /** Scene time in seconds while performing, otherwise null. */
  sceneS: number | null;
}

export class TakeFlow {
  private openedAt: number | null = null;
  private runningAt: number | null = null;

  constructor(private readonly from = 0, private readonly to: number = TAKE.durationS) {}

  get fromS(): number {
    return this.from;
  }

  get toS(): number {
    return this.to;
  }

  open(nowMs: number): void {
    this.openedAt = nowMs;
  }

  running(nowMs: number): void {
    if (this.runningAt === null) this.runningAt = nowMs;
  }

  view(nowMs: number): FlowView {
    if (this.openedAt === null) return { phase: 'idle', phaseElapsedMs: 0, sceneS: null };
    if (this.runningAt === null) return { phase: 'opening', phaseElapsedMs: nowMs - this.openedAt, sceneS: null };
    const t = nowMs - this.runningAt;
    if (t < FLOW.calibrateMs) return { phase: 'calibrating', phaseElapsedMs: t, sceneS: null };
    const c = t - FLOW.calibrateMs;
    if (c < FLOW.countdownMs) return { phase: 'countdown', phaseElapsedMs: c, sceneS: null };
    const p = c - FLOW.countdownMs;
    const sceneS = this.from + p / 1000;
    if (sceneS >= this.to) return { phase: 'done', phaseElapsedMs: p - (this.to - this.from) * 1000, sceneS: null };
    return { phase: 'performing', phaseElapsedMs: p, sceneS };
  }
}
```

```ts
// src/renderer/take/sampleFeed.ts
// Stands in for the main process in sample mode: the bundled recording, released in real time.
import type { ChestSample } from '../../shared/ipc';

export interface SampleTake {
  samples: ChestSample[];
  validation: { tMs: number; code: number }[];
}

export interface FeedPoll {
  running: boolean;
  samples: ChestSample[];
  validation: number[];
  ended: boolean;
}

export class SampleFeed {
  private startAt: number | null = null;
  private si = 0;
  private vi = 0;

  constructor(private readonly data: SampleTake, private readonly openingMs = 1500) {}

  start(nowMs: number): void {
    this.startAt = nowMs;
    this.si = 0;
    this.vi = 0;
  }

  poll(nowMs: number): FeedPoll {
    if (this.startAt === null) return { running: false, samples: [], validation: [], ended: false };
    const zero = this.startAt + this.openingMs;
    if (nowMs < zero) return { running: false, samples: [], validation: [], ended: false };
    const t = nowMs - zero;
    const samples: ChestSample[] = [];
    while (this.si < this.data.samples.length && this.data.samples[this.si].tMs <= t) {
      const s = this.data.samples[this.si++];
      samples.push({ tMs: zero + s.tMs, chest: s.chest });
    }
    const validation: number[] = [];
    while (this.vi < this.data.validation.length && this.data.validation[this.vi].tMs <= t) validation.push(this.data.validation[this.vi++].code);
    return { running: true, samples, validation, ended: this.si >= this.data.samples.length };
  }
}
```

- [ ] **Step 4: Chạy test để thấy đạt**

Run: `npx vitest run test/take`
Expected: PASS hết.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/take/flow.ts src/renderer/take/sampleFeed.ts test/take/flow.test.ts test/take/sampleFeed.test.ts
git commit -m "feat: take timeline and sample-mode feed"
```

---

### Task 13: Bàn thử: một lượt thu chạy trọn, phát lại, bản mẫu

**Files:**
- Modify (viết lại): `src/renderer/app.ts`, `src/renderer/app.css`, `src/renderer/index.html`

**Interfaces:**
- Consumes: mọi thứ ở Task 1–12: `window.qos`, `BreathEngine`, `calibrate`, `TakeFlow`, `FLOW`, `SampleFeed`, `createTake`, `TakeRecorder`, `windAt`, `gatedAt`, `WindVoice`, `assets/sample-take.json`.
- Produces: màn hình bàn thử. Không có module nào khác phụ thuộc vào nó; Kế hoạch 2 sẽ thay giao diện, giữ lại phần điều phối.

Màn hình gồm: dòng trạng thái (pha, lý do của gate, số insight), đèn gate (xanh / đỏ kèm lý do bằng tiếng Anh), thanh gió, khung soi gương 160 px, biểu đồ sóng ngực 10 giây gần nhất, các nút **Record take**, **Stop**, **Play take N**, **Sample take**. Không cần đẹp; Kế hoạch 2 lo phần đó.

- [ ] **Step 1: Viết `index.html`**

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy"
        content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'">
  <title>Quiet on Set</title>
  <link rel="stylesheet" href="app.css">
</head>
<body>
  <main class="bench">
    <header>
      <h1>Quiet on Set <small>bench</small></h1>
      <p id="status" role="status">Camera off.</p>
    </header>
    <section class="row">
      <canvas id="preview" width="160" height="90" aria-label="Camera framing preview"></canvas>
      <div class="meters">
        <p id="light" class="light off">CAMERA OFF</p>
        <div class="wind"><div id="wind-bar"></div></div>
        <p id="phase">Idle</p>
      </div>
    </section>
    <canvas id="plot" width="900" height="160" aria-label="Chest trace, last 10 seconds"></canvas>
    <nav>
      <button id="record">Record take</button>
      <button id="stop" disabled>Stop</button>
      <button id="sample">Sample take</button>
      <span id="takes"></span>
    </nav>
    <p class="note">Not a medical device. Breath is only a controller here.</p>
  </main>
  <script src="renderer.js"></script>
</body>
</html>
```

- [ ] **Step 2: Viết `app.css`**

```css
:root { color-scheme: dark; font: 15px/1.5 system-ui, sans-serif; background: #101114; color: #e8e6e1; }
body { margin: 0; padding: 24px; }
h1 { font-size: 28px; margin: 0; } h1 small { font-size: 14px; color: #9a978f; font-weight: 400; }
.bench { display: grid; gap: 16px; max-width: 960px; }
.row { display: flex; gap: 24px; align-items: center; }
#preview { background: #000; border-radius: 6px; width: 160px; height: 90px; }
.meters { flex: 1; display: grid; gap: 8px; }
.light { margin: 0; font-weight: 700; letter-spacing: .08em; padding: 6px 12px; border-radius: 6px; width: fit-content; }
.light.off { background: #2a2c31; color: #9a978f; }
.light.ok { background: #1f3b2a; color: #9be0b0; }
.light.quiet { background: #5c1d1d; color: #ffd2cc; }
.wind { height: 14px; background: #23262d; border-radius: 7px; overflow: hidden; }
#wind-bar { height: 100%; width: 0; background: #8fc3e8; }
#plot { width: 100%; height: 160px; background: #16181d; border-radius: 6px; }
nav { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
button { font: inherit; padding: 8px 16px; border-radius: 8px; border: 1px solid #3a3d45; background: #23262d; color: inherit; cursor: pointer; }
button:disabled { opacity: .6; cursor: default; }
.note { color: #9a978f; font-size: 13px; }
```

- [ ] **Step 3: Viết `app.ts`**

```ts
// Bench: drives one take end to end (live or sample) through the real pipeline. Plan 2 replaces the UI.
import sampleData from '../../assets/sample-take.json';
import { WindVoice } from './audio/wind';
import { calibrate } from './breath/calibrator';
import { BreathEngine } from './breath/engine';
import type { GateReading } from './breath/gate';
import { FLOW, TakeFlow } from './take/flow';
import { TakeRecorder } from './take/recorder';
import { SampleFeed, type SampleTake } from './take/sampleFeed';
import { createTake, gatedAt, TAKE, windAt, type Take } from './take/take';
import type { ChestSample, TakeStatus } from '../shared/ipc';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const statusEl = $('status'), lightEl = $('light'), phaseEl = $('phase'), windBar = $('wind-bar'), takesEl = $('takes');
const recordBtn = $<HTMLButtonElement>('record'), stopBtn = $<HTMLButtonElement>('stop'), sampleBtn = $<HTMLButtonElement>('sample');
const preview = $<HTMLCanvasElement>('preview').getContext('2d')!;
const plotCanvas = $<HTMLCanvasElement>('plot');
const plot = plotCanvas.getContext('2d')!;

const VALIDATION_TEXT: Record<number, string> = {
  1: 'No face found', 2: 'More than one face', 3: 'Center your face', 5: 'Too dark', 6: 'Too bright',
  7: 'Show more of your chest', 10: 'Camera adjusting', 11: 'Frame rate too low', 12: 'Too much movement',
  13: 'Move back a little', 14: 'Move closer', 15: 'Lower the camera or sit up', 16: 'Raise the camera', 17: 'Face the camera',
};
const ERROR_TEXT: Record<string, string> = {
  'no-key': 'No API key. Add PRESAGE_API_KEY to .env, or try the sample take.',
  auth: 'The API key was rejected.',
  credits: 'SmartSpectra credits are used up. Try the sample take.',
  network: 'Could not reach Presage. Check the connection and try again.',
  camera: 'Camera unavailable. Close other apps using it, and allow desktop apps to use the camera in Windows Settings › Privacy › Camera.',
  'start-timeout': 'The camera did not start within 30 s. Try again.',
  sdk: 'The SDK stopped with an error. Try again.',
};
const gateText = (g: GateReading) =>
  g.reason === 'still' ? 'Hold still, don’t talk'
    : g.reason === 'validation' ? VALIDATION_TEXT[g.validation] ?? 'Adjust your framing'
      : g.reason === 'no-signal' ? (VALIDATION_TEXT[g.validation] ?? 'Signal lost') : '';

interface Active { mode: 'live' | 'sample'; flow: TakeFlow; engine: BreathEngine; take: Take; recorder: TakeRecorder; feed: SampleFeed | null; calibrated: boolean; calStartT: number | null }
let active: Active | null = null;
let playing: { take: Take; startAt: number } | null = null;
const takes: Take[] = [];
const trace: ChestSample[] = [];
let insights = 0;
let hasKey = true;
let audio: { ctx: AudioContext; voice: WindVoice } | null = null;

function ensureAudio() {
  if (!audio) {
    const ctx = new AudioContext();
    audio = { ctx, voice: new WindVoice(ctx, ctx.destination) };
  }
  void audio.ctx.resume();
  return audio.voice;
}

function setStatus(text: string) { statusEl.textContent = text; }
function setButtons(busy: boolean) { recordBtn.disabled = busy || !hasKey; sampleBtn.disabled = busy; stopBtn.disabled = !busy; }

function begin(mode: 'live' | 'sample') {
  if (active) return;
  ensureAudio();
  const flow = new TakeFlow();
  const engine = new BreathEngine();
  const take = createTake(takes.length + 1, `Take ${takes.length + 1}`, mode);
  active = { mode, flow, engine, take, recorder: new TakeRecorder(take), feed: null, calibrated: false, calStartT: null };
  trace.length = 0;
  flow.open(performance.now());
  setButtons(true);
  if (mode === 'sample') {
    active.feed = new SampleFeed(sampleData as SampleTake);
    active.feed.start(performance.now());
    setStatus('PLAYBACK · not a live signal');
  } else {
    void window.qos.startTake().then((ok) => { if (!ok && active?.mode === 'live') finish(false); });
  }
}

function finish(keep: boolean) {
  const a = active;
  if (!a) return;
  active = null;
  if (a.mode === 'live') void window.qos.stopTake();
  if (keep) takes.push(a.take);
  audio?.voice.set(0);
  setButtons(false);
  lightEl.className = 'light off';
  lightEl.textContent = 'CAMERA OFF';
  renderTakes();
}

function renderTakes() {
  takesEl.replaceChildren(...takes.map((t) => {
    const b = document.createElement('button');
    b.textContent = `Play ${t.label}${t.source === 'sample' ? ' (sample)' : ''}`;
    b.addEventListener('click', () => { ensureAudio(); playing = { take: t, startAt: performance.now() }; });
    return b;
  }));
}

function onSample(s: ChestSample, arrival: number) {
  if (!active) return;
  active.engine.pushSample(s, arrival);
  trace.push(s);
  while (trace.length && trace[0].tMs < s.tMs - 10_000) trace.shift();
}

window.qos.onStatus((s: TakeStatus) => {
  if (!active || active.mode !== 'live') return;
  if (s.phase === 'running') active.flow.running(performance.now());
  if (s.phase === 'error') { setStatus(ERROR_TEXT[s.errorKind ?? 'sdk']); finish(false); }
  if (s.phase === 'stopped' && active.flow.view(performance.now()).phase !== 'done') { setStatus('Stopped.'); finish(false); }
});
window.qos.onSample((s) => onSample(s, performance.now()));
window.qos.onValidation((code) => active?.engine.pushValidation(code));
window.qos.onInsights((n) => { insights = n; });
window.qos.onPreview((f) => {
  const img = new ImageData(new Uint8ClampedArray(f.rgba), f.w, f.h);
  preview.canvas.width = f.w;
  preview.canvas.height = f.h;
  preview.putImageData(img, 0, 0);
});

recordBtn.addEventListener('click', () => begin('live'));
sampleBtn.addEventListener('click', () => begin('sample'));
stopBtn.addEventListener('click', () => finish(false));
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(false); });
void window.qos.hasKey().then((has) => { hasKey = has; setButtons(active !== null); if (!has) setStatus(ERROR_TEXT['no-key']); });

function drawPlot() {
  const w = plotCanvas.width, h = plotCanvas.height;
  plot.clearRect(0, 0, w, h);
  if (trace.length < 2) return;
  const t1 = trace[trace.length - 1].tMs, t0 = t1 - 10_000;
  let lo = Infinity, hi = -Infinity;
  for (const s of trace) { lo = Math.min(lo, s.chest); hi = Math.max(hi, s.chest); }
  const span = hi - lo || 1;
  plot.strokeStyle = '#8fc3e8';
  plot.beginPath();
  trace.forEach((s, i) => {
    const x = ((s.tMs - t0) / 10_000) * w, y = h - ((s.chest - lo) / span) * (h - 20) - 10;
    if (i) plot.lineTo(x, y); else plot.moveTo(x, y);
  });
  plot.stroke();
}

function frame(now: number) {
  let wind = 0;
  if (active) {
    const a = active;
    if (a.feed) {
      const p = a.feed.poll(now);
      if (p.running) a.flow.running(now);
      for (const code of p.validation) a.engine.pushValidation(code);
      for (const s of p.samples) onSample(s, now);
    }
    const v = a.flow.view(now);
    const f = a.engine.step(now);
    if (v.phase === 'calibrating' && a.calStartT === null) a.calStartT = a.engine.lastSampleTMs;
    if (v.phase !== 'opening' && v.phase !== 'calibrating' && !a.calibrated) {
      a.calibrated = true;
      if (a.calStartT !== null) a.engine.setCalibration(calibrate(a.engine.slopesSince(a.calStartT), a.calStartT));
    }
    if (v.phase === 'countdown' || v.phase === 'performing') wind = f.wind;
    if (v.phase === 'performing' && v.sceneS !== null) a.recorder.write(v.sceneS, f.wind, f.gate.state !== 'ok');
    const quiet = f.gate.state !== 'ok';
    lightEl.className = `light ${v.phase === 'opening' ? 'off' : quiet ? 'quiet' : 'ok'}`;
    lightEl.textContent = v.phase === 'opening' ? 'CAMERA ON · framing' : quiet ? `QUIET ON SET · ${gateText(f.gate)}` : 'ROLLING';
    const cal = a.engine.calibration;
    phaseEl.textContent = v.phase === 'calibrating' ? `Calibrating: breathe in, then out (${((FLOW.calibrateMs - v.phaseElapsedMs) / 1000).toFixed(1)} s)`
      : v.phase === 'countdown' ? `${Math.ceil((FLOW.countdownMs - v.phaseElapsedMs) / 1000)}…`
        : v.phase === 'performing' ? `Scene ${v.sceneS!.toFixed(1)} / ${TAKE.durationS} s · polarity ${cal.polarity} scale ${cal.scale.toFixed(2)}${cal.confident ? '' : ' (default)'} · insights ${insights}`
          : v.phase === 'opening' ? `Opening camera… ${(v.phaseElapsedMs / 1000).toFixed(0)} s` : v.phase;
    if (v.phase === 'done') { setStatus(`${a.take.label} recorded.`); finish(true); }
  } else if (playing) {
    const s = (now - playing.startAt) / 1000;
    if (s >= TAKE.durationS) { playing = null; phaseEl.textContent = 'Idle'; }
    else {
      wind = windAt(playing.take, s);
      phaseEl.textContent = `Playing ${playing.take.label} · ${s.toFixed(1)} s${gatedAt(playing.take, s) ? ' · (gated here)' : ''}`;
    }
  }
  audio?.voice.set(wind);
  windBar.style.width = `${Math.min(100, (wind / 1.2) * 100)}%`;
  drawPlot();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
```

- [ ] **Step 4: Kiểm tra kiểu, test, build, chụp màn hình**

```powershell
npx tsc --noEmit; npx vitest run; npm run build
$env:QOS_SNAPSHOT = "$env:TEMP\qos-bench.png"; npx electron .; Remove-Item Env:QOS_SNAPSHOT
```

Expected: không lỗi; ảnh chụp có đủ các phần ở Step 1, đèn ghi "CAMERA OFF".

- [ ] **Step 5: Kiểm tra bản mẫu (không cần camera)**

Chạy `npm start`, bấm **Sample take**. Kiểm tra lần lượt:
- Dòng trạng thái ghi "PLAYBACK · not a live signal".
- Thấy pha hiệu chỉnh → đếm ngược → diễn 20 giây.
- Có tiếng gió và thanh gió nhích lên ở mỗi lần thở ra.
- Kết thúc thì có nút **Play Take 1 (sample)**, bấm vào nghe lại được.

- [ ] **Step 6: Thử thật cùng người dùng (khoảng 3 phút, 2–3 credit)**

Nhờ người dùng ngồi vào khung hình như ở phép thử rồi bấm **Record take**. Kiểm tra lần lượt:
1. Ô soi gương hiện hình trong lúc mở camera và hiệu chỉnh, rồi đứng yên.
2. Sau hiệu chỉnh, dòng pha hiện `polarity 1` và `scale` trong khoảng 1–6.
3. Thở ra thì nghe gió. Nói một câu thì đèn đổi sang "QUIET ON SET · Hold still, don't talk" và gió tắt.
4. Hết 20 giây thì đèn về "CAMERA OFF" và đèn camera của laptop tắt.
5. `insights 0` suốt lượt thu.

Thu lượt thứ hai rồi bấm **Stop** giữa chừng: camera tắt ngay, không có bản thu mới. Đóng cửa sổ khi đang thu: đèn camera tắt.

- [ ] **Step 7: Commit**

```bash
git add src/renderer/app.ts src/renderer/app.css src/renderer/index.html
git commit -m "feat: bench screen runs a full live or sample take"
```

---

## Sau Kế hoạch 1

- Cập nhật `spike/RESULTS.md` và memory với kết quả phép thử chỉ yêu cầu sóng ngực, cùng số lần xoay vai bị chặn ở Task 7.
- Viết **Kế hoạch 2** (giao diện) sau một vòng thiết kế hình ảnh: cảnh thuyền, bảng tín hiệu, đèn QUIET ON SET, A/B, thu chèn, thẻ đồng ý, màn hình lỗi, nhật ký lượt thu, tiếng chuông và tiếng nước, README, thử từ bản clone sạch.

## Sau khi thực thi (19/12)

### Phán quyết trong lúc làm

- Setup: Ruling: work on branch feat/plan1-engine in the main checkout, not a worktree — make-fixtures reads gitignored spike/runs and the app reads gitignored .env, neither exists in a fresh worktree — cost if wrong: none beyond a dirty main checkout if abandoned.
- Task 2: Ruling: added .gitattributes (* text=auto eol=lf) — silences autocrlf warnings and keeps LF in the repo — cost if wrong: none.
- Task 10: Ruling: write code now with REQUESTED_METRICS = [...breathingMetrics] (the combination the spike proved works), defer the 60 s chest-only probe until the user sits for Task 13's live take, then switch per the plan's decision rule — batches the two camera sessions into one sitting — cost if wrong: one extra one-line change + rebuild.
- Task 11: Ruling: pinkNoise returns Float32Array<ArrayBuffer> — TS 7 lib types reject ArrayBufferLike in copyToChannel — cost if wrong: none.
- Task 13: Ruling: bench light shows the SDK validation hint while opening and preview is 320 px — live check showed the user can't frame without it (stuck on code 7 'chest not visible' for 40 s, three runs) — cost if wrong: none, Plan 2 replaces the bench. Finding: the chest-only vs full-set question is NOT the cause; control run with breathingMetrics also stuck on 7 → framing.
- Final: Ruling: stopAsync hang without timeout — destroy() waits on it anyway and only a real camera can show it; the 30 s start timeout and 34 s stop already bound camera time from our side — cost if wrong: a stuck teardown blocks the next Record until restart.
- Final: Ruling: CHEST_BREATHING-only insight suppression beyond one 61 s probe — stays a stated limitation; the 34 s stop remains the primary guard — cost if wrong: none while the 34 s stop holds.
- Final: Ruling: retryable SDK errors 10/11/14 discard the take — matches spec §7 — cost if wrong: a take lost to a transient error, user re-records.
- Final: Ruling: reviewer's other declined items (signal tuning, bench visuals, packaging, CloudFront port 80, fixture bodies) stand as they are — owned by spec §5 / Plan 2 / out of scope — cost if wrong: none for this branch.
- Task 13: Ruling correction: preview frames stay 160 px (SESSION.previewWidth); only the CSS displays them at 320×180.
- Final: fixed takes with holes or invented wind after a stall — "marks a long stall as gated silence…" and "finish() marks frames never written…" RED→GREEN, suite 83/83 (+ backgroundThrottling false, bench calls recorder.finish on done). Ruling: replaced the old Task 8 test that expected a 1 s stall to be filled with the next value — that expectation was the defect.

### Góp ý nhỏ để lại cho Plan 2

- spec §4 IPC table differs from code (status {phase,errorKind,detail}, bare-number validation/insights, app:has-key) — update spec in Plan 2.
- previews run 7 s (covers countdown), spec says opening+calibration.
- insight count is per app run, not per take — Plan 2 take log decides.
- status messages carry no take id (narrow race; mostly closed by the async start fix).
- PRESAGE_API_KEY from the environment is inherited by child processes — delete process.env key after load.
- bench nits — stale phase line, Play during a take, unhandled ctx.resume() rejection, no setPermissionCheckHandler.
- probe-chest-only runs 60 s past the 34 s guard on purpose — label it in README/post or move under spike/.
