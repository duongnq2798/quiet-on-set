# Quiet on Set · Plan 2: The open window UI

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the bench with the real app UI from concept C, "The open window". By the end of this plan:
- A judge can run the whole flow on screen: consent, framing, calibration, countdown, a 20 s take with the QUIET ON SET lamp, lost signal, A/B, punch-in, keeping a take, the final cut with the bell and the water, CAMERA OFF, and every error in spec §7.
- The same flow runs in sample mode without a key.

**Architecture:**
- Logic stays pure TypeScript and is tested with Vitest:
  - the take model, with a per-frame reason and a log;
  - take notes;
  - the studio state (takes, A/B slots, undo, limits);
  - the key map;
  - the scene pose and the sail;
  - `TakeRunner`, which merges the engine, flow and recorder now spread through the bench.
- The screen is plain DOM and SVG. Each frame the controller builds a `ViewModel`, and small view modules draw it. Views use `textContent` only, never `innerHTML` with data.
- A preview harness (`dist/preview.html`) builds a `ViewModel` from `design/data/takes.json` for each state. `scripts/design-check.mjs` captures screenshots and runs axe on it in Chrome.

**Tech Stack:** Electron 43.8.1, TypeScript 7.1.2, esbuild 0.28.2, Vitest 5.1.2, Web Audio, SVG. Fonts are self-hosted from Fontsource (OFL).

**Spec:** [docs/superpowers/specs/2026-12-19-quiet-on-set-design.md](../specs/2026-12-19-quiet-on-set-design.md), with these as design references:
- [design/BRIEF.md](../../../design/BRIEF.md)
- concept C in `design/v2/c/`: `index.src.html`, `style.css`, `tokens.css`, `base.css`, `app.js`, `build.mjs` (scene SVG)
- [design/v2/SCORECARD.md](../../../design/v2/SCORECARD.md) (the pick and what to borrow)

## Rulings made before the plan (from the three-lens review of C, 19/12)

The review read C against the spec, the real code, hardening and the eye of an art director. Each finding below is a ruling: what was decided, why, and what it costs if wrong.

1. **Vanilla TypeScript, no React or Tailwind.**
   - Why: spec §4 says "TypeScript thuần, không dùng framework". It was approved by the owner and outranks the playbook's default stack. Concept C is already plain HTML, CSS and JS, so it ports directly.
   - Cost if wrong: there are no shadcn or motion primitives, so the few interactions are written by hand.
2. **Chillax is replaced by Urbanist 500/600 (OFL). Geist Mono 400/500 (OFL) stays.**
   - Why: the ITF Free Font License (read 19/12 at fontshare.com/licenses/itf-ffl) forbids distributing the font files through a repository or a public server, and forbids subsetting. The repo will be public.
   - Cost if wrong: the display voice shifts slightly from the comp. Task 1 shows the result in a screenshot before anything else is built on it.
3. **The scene stays SVG** (the cut-paper look of C), in two layers:
   - a static background whose paper filters rasterise once;
   - an overlay for the boat, sail, pennant, streaks and bell, updated with `transform` and one sail `d` at no more than 30 Hz.

   Why: spec §4 says Canvas 2D, but the look is SVG and only one path changes. Cost if wrong: repaint cost on a slow machine. Task 11 measures it.
4. **No camera preview during the scene.**
   - Main sends previews only while opening and for the first 7 s of running, which covers calibration and the countdown. During the scene the camera block shows the chest trace and "Reading your chest".
   - The claim "The box is the chest region the SDK reads" is dropped; the SDK sends no region.
5. **A/B uses two slots.**
   - A new take goes on slot B and on air; the take that was on air moves to A.
   - Picking a lane (keys 1–4, or clicking its keycap) puts that take on air. If it is in neither slot, it replaces the slot that is not on air.
   - Keys A and B flip between the slots at the playhead.
   - At most **4 takes**. Record is disabled at the limit, and the screen says why.
6. **Each frame records why it gave no wind:** movement or talking, framing, signal lost, or *gap* (a stall, or the take ended early).
   - Notes never call a gap "light on". Lanes draw a gap in grey.
   - The take log keeps light on/off changes with time and reason (spec §4).
7. **Insights are counted per take.** `TakeSession.start()` resets the count and sends 0. This was a deferred minor from Plan 1.
8. **The calibration line says "Default", never "Estimated",** when `confident` is false.
9. **Locked grid.** The window column is the same width in every state, so the layout does not jump between cuts in the video.
   - During a live take, the cue sheet collapses to the live lane, so the scene gains height.
   - The column keeps "Camera on" and Stop (Esc) at full size (C3).
10. **The lamp reads as a lamp, not a button.**
    - Camera off: it shows **CAMERA OFF**, dim.
    - Camera on and quiet: **QUIET ON SET**, dim, with "Light off" under it.
    - Lit: red **QUIET ON SET**, with "ON ·" and the reason. A red wash at about 12% falls across the set, and the scene edge is hatched.

    Red never appears in the countdown or during playback.
11. **Signature interaction: "Exhale fills the sail".**
    - A spring drives the sail belly from the wind. Streaks run across the water and the LED card tabs rise.
    - When the lamp comes on, the streaks freeze and fade within 300 ms and the sail goes limp.
    - A/B at the playhead is the supporting moment.
    - The boat moves on scene time, not with total wind, so it does not read as a score.
12. **Sound in the final cut only.** Two wind voices for A/B with a 30 ms switch; the bell at 12.0 s; water through 17–20 s.
13. **Copy fixed against the spec:**
    - Consent says what is kept: wind, light-on stretches, and the take log.
    - The network line names the unknown CloudFront connections on port 80.
    - The camera stops 34 s after SmartSpectra **starts reading**, or after 30 s if it cannot start.
    - Stop **discards** the take; it is never kept.
    - "Opening camera…" becomes "Finding you".

## Global Constraints

- Pinned versions: `electron` **43.8.1**, `@smartspectra/node-sdk` **3.5.0**. New devDependencies are installed with `--save-exact`.
- Only the main process imports the SDK and reads `PRESAGE_API_KEY`. The key never crosses IPC or reaches a log, and is removed from `process.env` once read.
- The renderer CSP stays exactly as it is:

  ```
  default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'
  ```

  So: no inline `style=""` attributes (set `el.style.x` through the CSSOM), no external URL, and no remote font.
- Untrusted text (SDK error `detail`, validation hints) is rendered only through `textContent`, in the machine voice (Geist Mono), clamped to 3 lines with the full text in a `<details>`.
- All in-app text is **English**. Nothing medical. No breathing rate is shown.
- Red (`--color-onset`) is used only for the lit lamp, its wash, and lit stretches (always hatched and labelled). Green (`--color-accent`) is used only for the primary action and focus.
- Window: content size 1280×800 by default, minimum **1024×700**.
- Motion: only `transform` and `opacity`, plus the sail `d`. Under `prefers-reduced-motion` there is no bob, drift, flutter or bell swing. The sail shape and the lamp still change, because they carry information.
- The take timing comes from `FLOW` and `SESSION`: calibrate 4 s, countdown 3 s, scene 20 s, punch-in 2 s either side of the cue, stop 34 s after running, start timeout 30 s.
- Every commit ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Delete during playback, or deleting the take on air.** Playback must not crash or play a removed take. The slots repair themselves. Tested in Task 4.
2. **Esc during calibration or countdown, and Stop during a punch-in.** The camera turns off, nothing is kept, and the base take is untouched. Tested in Task 9 (runner) and Task 10 (controller via the harness `live-stop` state).
3. **Keys with modifiers or auto-repeat** (Ctrl+R, a held R), and Space on a focused button. None of them may start a second action. Tested in Task 5.
4. **A long SDK error message, five takes, 99 insights.** Nothing overflows or clips at 1024×700. Covered by the harness states `error-sdk-long` and `takes-4` and design-check in Task 11.
5. **An SDK error mid-take after the light was on.** The take is discarded, and the error says what to do. The lamp goes back to CAMERA OFF. Tested in Task 10 (`error-mid-take` harness state) and Task 9.

---

## File map

```
src/renderer/
  index.html                 shell markup (port of C's index.src.html, ids below), CSP unchanged
  styles/fonts.css           @font-face: Urbanist 500/600, Geist Mono 400/500 (dist/fonts)
  styles/tokens.css          C tokens, display font → Urbanist
  styles/base.css            C base
  styles/app.css             C style.css port + lamp, wash, tabs, ring, slate, final, error tag
  take/take.ts               + REASON, reasons[], log[], calibration, insights, derivedFrom
  take/recorder.ts           write(tS, wind, reason, validation)
  take/punchIn.ts            copies reasons and log
  take/notes.ts              NEW plain-words notes
  take/sampleFeed.ts         + offsetMs (sample punch-in uses another stretch)
  take/runner.ts             NEW TakeRunner (engine + flow + recorder + calibration)
  studio/studio.ts           NEW studio state reducer
  studio/keys.ts             NEW key map
  studio/errors.ts           NEW error copy per TakeErrorKind
  scene/cues.ts              NEW the three cues
  scene/pose.ts              NEW scene pose, spring, sail geometry
  scene/sceneView.ts         NEW SVG scene (static layer + overlay)
  audio/mixer.ts             NEW A/B voices
  audio/sfx.ts               NEW bell + water
  ui/dom.ts                  NEW el(), text helpers (no innerHTML with data)
  ui/viewModel.ts            NEW ViewModel type + buildView()
  ui/windowColumn.ts, ui/lamp.ts, ui/cueSheet.ts, ui/transport.ts, ui/overlays.ts, ui/announcer.ts   NEW views
  app.ts                     controller (replaces the bench)
  preview/harness.ts, preview/preview.html   NEW design harness (dev only, never loaded by main)
src/main/takeSession.ts      insights per take
src/main/env.ts              forget the key from the env
src/main/main.ts             window size, min size, paper background
scripts/build.mjs            css + fonts + licences + harness
test/...                     tests named per task
```

---

### Task 1: Fonts, tokens and stylesheets in the build

**Files:**
- Create: `src/renderer/styles/{fonts,tokens,base,app}.css`, `test/renderer/noExternal.test.ts`
- Modify: `scripts/build.mjs`, `src/renderer/index.html` (link the four sheets), `package.json`
- Delete: `src/renderer/app.css`

**Interfaces:** Produces the CSS custom properties from C's `tokens.css`; `--font-display: "Urbanist", …`; `--font-outlier: "Geist Mono", …`.

- [ ] **Step 1: Install the fonts, exact versions.** Look up the current versions with `npm view @fontsource/urbanist version` and `npm view @fontsource/geist-mono version`, then:

  ```bash
  npm i -D --save-exact @fontsource/urbanist@<that> @fontsource/geist-mono@<that>
  ```

  Expected: both appear in `devDependencies` with exact versions.

- [ ] **Step 2: Write the failing test** `test/renderer/noExternal.test.ts`:

```ts
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../../src/renderer');
const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? (d.name === 'preview' ? [] : files(path.join(dir, d.name))) : [path.join(dir, d.name)]);

describe('renderer makes no third-party requests', () => {
  it('has no external URL except the SVG namespace', () => {
    const hits = files(root)
      .filter((f) => /\.(html|css|ts)$/.test(f))
      .flatMap((f) => (fs.readFileSync(f, 'utf8').match(/https?:\/\/[^\s"')]+/g) ?? [])
        .filter((u) => !u.startsWith('http://www.w3.org/'))
        .map((u) => `${path.relative(root, f)}: ${u}`));
    expect(hits).toEqual([]);
  });

  it('keeps the CSP', () => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    expect(html).toContain("default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'");
  });

  it('loads only local fonts', () => {
    const css = fs.readFileSync(path.join(root, 'styles/fonts.css'), 'utf8');
    expect(css).toMatch(/url\("fonts\/urbanist-latin-600-normal\.woff2"\)/);
    expect(css).not.toMatch(/fontshare|googleapis|gstatic/);
  });
});
```

- [ ] **Step 3: Run it.** `npx vitest run test/renderer/noExternal.test.ts`. Expected: FAIL, because `styles/fonts.css` does not exist.

- [ ] **Step 4: Write the stylesheets.**

  `fonts.css` declares four `@font-face` rules: Urbanist 500 and 600, Geist Mono 400 and 500. Each uses `src: url("fonts/<file>.woff2") format("woff2"); font-display: swap; unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+2074, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;`.

  `tokens.css` is a copy of `design/v2/c/tokens.css` with three changes:
  - `--font-display: "Urbanist", ui-sans-serif, system-ui, sans-serif;`
  - `--display-weight: 600`
  - keep `--grain` and `--fibre`, because `data:` SVG is allowed by `img-src 'self' data:`.

  `base.css` is `design/v2/c/base.css`.

  `app.css` is `design/v2/c/style.css` (Task 10 extends it), with these changes:
  - no `@import` of remote fonts;
  - the `.win` column fixed at `width: 320px` in every state (Ruling 9);
  - `.win { overflow-y: auto }`.

- [ ] **Step 5: Build script.** In `scripts/build.mjs`, replace the copy loop with:

```js
fs.mkdirSync('dist/styles', { recursive: true });
fs.mkdirSync('dist/styles/fonts', { recursive: true });
for (const f of ['fonts.css', 'tokens.css', 'base.css', 'app.css']) fs.copyFileSync(`src/renderer/styles/${f}`, `dist/styles/${f}`);
const fontFiles = [
  ['@fontsource/urbanist', 'urbanist-latin-500-normal.woff2'],
  ['@fontsource/urbanist', 'urbanist-latin-600-normal.woff2'],
  ['@fontsource/geist-mono', 'geist-mono-latin-400-normal.woff2'],
  ['@fontsource/geist-mono', 'geist-mono-latin-500-normal.woff2'],
];
for (const [pkg, file] of fontFiles) fs.copyFileSync(`node_modules/${pkg}/files/${file}`, `dist/styles/fonts/${file}`);
fs.copyFileSync('node_modules/@fontsource/urbanist/LICENSE', 'dist/styles/fonts/Urbanist-OFL.txt');
fs.copyFileSync('node_modules/@fontsource/geist-mono/LICENSE', 'dist/styles/fonts/GeistMono-OFL.txt');
fs.copyFileSync('src/renderer/index.html', 'dist/index.html');
```

  In `index.html`, replace `<link rel="stylesheet" href="app.css">` with four links: `styles/fonts.css`, `styles/tokens.css`, `styles/base.css`, `styles/app.css`. If a Fontsource file name differs, use the real name from `node_modules/<pkg>/files/` and log a Ruling.

- [ ] **Step 6: Run the tests and the build.** `npx vitest run test/renderer/noExternal.test.ts && npm run build`. Expected: 3/3 PASS, and `dist/styles/fonts/` holds 4 woff2 files and 2 licences.

- [ ] **Step 7: Check the new face before building on it (Ruling 2).**
  1. Copy `design/v2/c/` to `design/v2/c-urbanist/`.
  2. In the copy, replace the remote font links in `index.html` with `<link rel="stylesheet" href="../../../dist/styles/fonts.css">`, and set `--font-display` to Urbanist in `tokens.css`.
  3. Run `node scripts/design-check.mjs design/v2/c-urbanist/index.html --states consent,take --sizes 1280x800`.

  Expected: `DESIGN-CHECK: PASS`. Look at both shots next to `design/v2/c/shots/` and write one line in the commit message on how the voice changed. If Urbanist reads clearly worse, try Gabarito the same way, keep the better one, and log a Ruling.

- [ ] **Step 8: Commit.**

```bash
git add -A src/renderer scripts/build.mjs package.json package-lock.json test/renderer design/v2/c-urbanist
git commit -m "ui: self-hosted OFL fonts, concept C tokens and sheets in the build"
```

---

### Task 2: The take model records why each frame gave no wind

**Files:**
- Modify: `src/renderer/take/take.ts`, `src/renderer/take/recorder.ts`, `src/renderer/take/punchIn.ts`, `test/take/take.test.ts`, `design/data/make-takes.ts` (the new `write` signature)
- Test: `test/take/take.test.ts`

**Interfaces:**
- Consumes: `GateReading` from `breath/gate.ts`, `Calibration` from `breath/calibrator.ts`.
- Produces:
  - `REASON = { ok: 0, still: 1, validation: 2, noSignal: 3, gap: 4 }`, `type Reason`, `reasonOf(g: GateReading): Reason`;
  - `interface TakeLogEntry { tS: number; light: 'on' | 'off'; reason: Reason; validation: number }`;
  - `Take` gains `reasons: Uint8Array`, `calibration: Calibration | null`, `insights: number`, `log: TakeLogEntry[]`, `derivedFrom: string | null`;
  - `TakeRecorder.write(tS: number, wind: number, reason: Reason, validation?: number): void`;
  - `applyPunch(...)` keeps its signature.

- [ ] **Step 1: Write the failing tests.** In `test/take/take.test.ts`, change every existing `write(t, w, false)` to `write(t, w, REASON.ok)`, and every `write(t, w, true)` to `write(t, w, REASON.still)`. Then add:

```ts
import { REASON, reasonOf } from '../../src/renderer/take/take';

describe('reasons and log', () => {
  it('maps gate readings to reasons', () => {
    const g = (reason: 'ok' | 'still' | 'validation' | 'no-signal') => ({ state: reason === 'ok' ? 'ok' : 'hold', reason, validation: 0, reopened: false }) as const;
    expect([g('ok'), g('still'), g('validation'), g('no-signal')].map(reasonOf)).toEqual([0, 1, 2, 3]);
  });

  it('stores the reason per frame and logs light changes once', () => {
    const t = createTake(1, 'Take 1', 'live');
    const r = new TakeRecorder(t);
    r.write(1.0, 0.5, REASON.ok);
    r.write(1.0 + 1 / 30, 0, REASON.still, 0);
    r.write(1.0 + 2 / 30, 0, REASON.still, 0);
    r.write(1.0 + 3 / 30, 0.2, REASON.ok);
    expect(t.reasons[frameIndex(1.0 + 1 / 30)]).toBe(REASON.still);
    expect(t.gated[frameIndex(1.0 + 1 / 30)]).toBe(1);
    expect(t.log.map((e) => e.light)).toEqual(['on', 'off']);
    expect(t.log[0].tS).toBeCloseTo(1.0 + 1 / 30, 3);
  });

  it('marks a stall and an early finish as gap, not light', () => {
    const t = createTake(1, 'Take 1', 'live');
    const r = new TakeRecorder(t);
    r.write(0, 0.2, REASON.ok);
    r.write(1, 0.8, REASON.ok);
    r.finish();
    expect(t.reasons[frameIndex(0.5)]).toBe(REASON.gap);
    expect(t.reasons[frameIndex(19.9)]).toBe(REASON.gap);
    expect(t.log).toEqual([]);
  });

  it('punch-in carries reasons and merges the log by window', () => {
    const base = createTake(1, 'Take 1', 'live');
    const ins = createTake(9, 'insert', 'live');
    base.reasons.fill(REASON.still, 0, 30);
    base.log.push({ tS: 0, light: 'on', reason: REASON.still, validation: 0 }, { tS: 5, light: 'off', reason: REASON.ok, validation: 0 });
    ins.reasons.fill(REASON.validation, 120, 240);
    ins.log.push({ tS: 4.5, light: 'on', reason: REASON.validation, validation: 7 });
    const out = applyPunch(base, ins, 4, 8, 2, 'Take 2');
    expect(out.reasons[frameIndex(6)]).toBe(REASON.validation);
    expect(out.reasons[frameIndex(0.5)]).toBe(REASON.still);
    expect(out.log.map((e) => e.tS)).toEqual([0, 4.5]);
    expect(out.derivedFrom).toBe('Take 1 with 4.0–8.0 s re-recorded');
  });
});
```

- [ ] **Step 2: Run them.** `npx vitest run test/take/take.test.ts`. Expected: FAIL, because `REASON` is not exported.

- [ ] **Step 3: Implement it.** In `take.ts`, add the following and extend `Take` and `createTake` (`reasons: new Uint8Array(TAKE.frames), calibration: null, insights: 0, log: [], derivedFrom: null`):

```ts
import type { Calibration } from '../breath/calibrator';
import type { GateReading } from '../breath/gate';

/** Why a frame gave no wind. ok = it could. gap = no frames arrived (stall, early end). */
export const REASON = { ok: 0, still: 1, validation: 2, noSignal: 3, gap: 4 } as const;
export type Reason = (typeof REASON)[keyof typeof REASON];

export function reasonOf(g: GateReading): Reason {
  return g.reason === 'still' ? REASON.still
    : g.reason === 'validation' ? REASON.validation
      : g.reason === 'no-signal' ? REASON.noSignal : REASON.ok;
}

export interface TakeLogEntry { tS: number; light: 'on' | 'off'; reason: Reason; validation: number }
```

  In `recorder.ts`:
  - `write(tS, wind, reason, validation = 0)`.
  - Stall-filled frames get `REASON.gap`; short-hiccup frames get the incoming reason.
  - `set(i, wind, reason)` writes `wind`, `gated = reason !== 0 ? 1 : 0` and `reasons[i] = reason`.
  - A private `lit = false` tracks the light: a light reason (1–3) while not lit pushes `{tS, light: 'on', reason, validation}`; `REASON.ok` while lit pushes `{tS, light: 'off', reason: 0, validation}`. Gaps don't change `lit`.
  - `finish()` fills with `REASON.gap`.

  In `punchIn.ts`:
  - copy `reasons` the same way as `gated` (a weight ≥ 0.5 takes the insert);
  - `log = [...base.log.filter((e) => e.tS < fromS || e.tS >= toS), ...insert.log.filter((e) => e.tS >= fromS && e.tS < toS)].sort((x, y) => x.tS - y.tS)`;
  - `calibration = base.calibration`, `insights = base.insights + insert.insights`;
  - ``derivedFrom = `${base.label} with ${fromS.toFixed(1)}–${toS.toFixed(1)} s re-recorded` ``.

  Change the call in `design/data/make-takes.ts` to pass `reasonOf(f.gate)`.

- [ ] **Step 4: Run all tests.** `npm test`. Expected: all green, including the old take tests with their new arguments.

- [ ] **Step 5: Commit.** `git commit -am "take: per-frame reason, light log, calibration and insights on the take"`

---

### Task 3: Take notes in plain words

**Files:** Create `src/renderer/take/notes.ts`, `test/take/notes.test.ts`

**Interfaces:**
- Consumes: `Take`, `REASON`, `TAKE`.
- Produces:
  - `NOTES = { windyMin: 0.12, maxStretches: 3, minStretchS: 0.3 }`;
  - `interface Stretch { fromS: number; toS: number; reason: Reason }`;
  - `stretches(take): Stretch[]`;
  - `lightShare(take): number`, the share of frames with reason 1–3;
  - `takeNotes(take): string[]`.

- [ ] **Step 1: Write the failing test.**

```ts
import { describe, expect, it } from 'vitest';
import { lightShare, stretches, takeNotes } from '../../src/renderer/take/notes';
import { createTake, REASON } from '../../src/renderer/take/take';

const take = () => createTake(1, 'Take 1', 'live');

describe('take notes', () => {
  it('says where the most wind was and where the light was on', () => {
    const t = take();
    t.wind[309] = 1.1;
    t.reasons.fill(REASON.still, 231, 279);
    t.reasons.fill(REASON.gap, 570, 600);
    t.calibration = { polarity: 1, scale: 2.5, confident: false };
    expect(takeNotes(t)).toEqual([
      'Most wind at 10.3 s.',
      'Light on 7.7–9.3 s: movement or talking.',
      'No signal 19.0–20.0 s.',
      'Default calibration: the calibration breath was too even to read.',
    ]);
  });

  it('says so when there was no wind', () => {
    expect(takeNotes(take())[0]).toBe('No wind in this take.');
  });

  it('skips stretches shorter than 0.3 s and counts the overflow', () => {
    const t = take();
    t.reasons.fill(REASON.still, 10, 14); // 0.13 s: skipped
    for (const a of [60, 120, 180, 240, 300]) t.reasons.fill(REASON.validation, a, a + 15);
    const notes = takeNotes(t);
    expect(notes.filter((n) => n.startsWith('Light on'))).toHaveLength(3);
    expect(notes).toContain('2 more stretches.');
    expect(notes).toContain('Light on 2.0–2.5 s: framing.');
  });

  it('splits stretches by reason and measures the light share without gaps', () => {
    const t = take();
    t.reasons.fill(REASON.still, 0, 30);
    t.reasons.fill(REASON.noSignal, 30, 60);
    t.reasons.fill(REASON.gap, 60, 90);
    expect(stretches(t).map((s) => s.reason)).toEqual([1, 3, 4]);
    expect(lightShare(t)).toBeCloseTo(60 / 600, 6);
  });

  it('names a punch-in and a confident calibration', () => {
    const t = take();
    t.calibration = { polarity: -1, scale: 3, confident: true };
    t.derivedFrom = 'Take 1 with 4.0–8.0 s re-recorded';
    expect(takeNotes(t).slice(-2)).toEqual(['Calibrated from your breath.', 'Take 1 with 4.0–8.0 s re-recorded.']);
  });
});
```

- [ ] **Step 2: Run it.** `npx vitest run test/take/notes.test.ts`. Expected: FAIL, the module is missing.

- [ ] **Step 3: Implement it.**

```ts
// What a take did, in plain words. Never a score.
import { REASON, TAKE, type Reason, type Take } from './take';

export const NOTES = { windyMin: 0.12, maxStretches: 3, minStretchS: 0.3 } as const;

export interface Stretch { fromS: number; toS: number; reason: Reason }

const WHY: Record<1 | 2 | 3, string> = { 1: 'movement or talking', 2: 'framing', 3: 'signal lost' };
const s1 = (x: number) => x.toFixed(1);

export function stretches(take: Take): Stretch[] {
  const out: Stretch[] = [];
  let i = 0;
  while (i < TAKE.frames) {
    const r = take.reasons[i] as Reason;
    if (r === REASON.ok) { i++; continue; }
    let j = i + 1;
    while (j < TAKE.frames && take.reasons[j] === r) j++;
    out.push({ fromS: i / TAKE.fps, toS: j / TAKE.fps, reason: r });
    i = j;
  }
  return out;
}

export function lightShare(take: Take): number {
  let n = 0;
  for (let i = 0; i < TAKE.frames; i++) if (take.reasons[i] >= 1 && take.reasons[i] <= 3) n++;
  return n / TAKE.frames;
}

export function takeNotes(take: Take): string[] {
  let peak = 0;
  let at = 0;
  for (let i = 0; i < TAKE.frames; i++) if (take.wind[i] > peak) { peak = take.wind[i]; at = i; }
  const notes = [peak >= NOTES.windyMin ? `Most wind at ${s1(at / TAKE.fps)} s.` : 'No wind in this take.'];
  const long = stretches(take).filter((s) => s.toS - s.fromS >= NOTES.minStretchS);
  for (const s of long.slice(0, NOTES.maxStretches)) {
    notes.push(s.reason === REASON.gap
      ? `No signal ${s1(s.fromS)}–${s1(s.toS)} s.`
      : `Light on ${s1(s.fromS)}–${s1(s.toS)} s: ${WHY[s.reason as 1 | 2 | 3]}.`);
  }
  if (long.length > NOTES.maxStretches) notes.push(`${long.length - NOTES.maxStretches} more stretches.`);
  if (take.calibration) {
    notes.push(take.calibration.confident ? 'Calibrated from your breath.' : 'Default calibration: the calibration breath was too even to read.');
  }
  if (take.derivedFrom) notes.push(`${take.derivedFrom}.`);
  return notes;
}
```

- [ ] **Step 4: Run it.** `npx vitest run test/take/notes.test.ts`. Expected: 5/5 PASS. Then `npm test`, all green.
- [ ] **Step 5: Commit.** `git add src/renderer/take/notes.ts test/take/notes.test.ts && git commit -m "take: plain-words notes"`

---

### Task 4: Studio state (takes, A/B slots, undo, limits)

**Files:** Create `src/renderer/studio/studio.ts`, `src/renderer/scene/cues.ts`, `test/studio/studio.test.ts`

**Interfaces:**
- Consumes: `Take`, `punchWindow` from `take/punchIn.ts`.
- Produces:
  - `CUES`;
  - `STUDIO`, `StudioState`, `StudioAction`, `initialStudio()`, `reduce(s, a)`;
  - `onAirId(s)`, `onAirTake(s)`;
  - `canRecord(s, env)`, `canSample(s, env)`, `canPunch(s, env)`, where `env = { hasKey: boolean; busy: boolean }` and each returns `{ ok: true } | { ok: false; why: string }`.

- [ ] **Step 1: Write the cues.** `scene/cues.ts`:

```ts
export interface Cue { id: 'sail' | 'bell' | 'water'; label: string; atS: number; toS?: number }
export const CUES: readonly Cue[] = Object.freeze([
  { id: 'sail', label: 'Sail fills', atS: 6 },
  { id: 'bell', label: 'Buoy bell', atS: 12 },
  { id: 'water', label: 'Water settles', atS: 17, toS: 20 },
]);
export const cueById = (id: string | null) => CUES.find((c) => c.id === id) ?? null;
```

- [ ] **Step 2: Write the failing tests.** In `test/studio/studio.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { canPunch, canRecord, initialStudio, onAirId, reduce, STUDIO, type StudioState } from '../../src/renderer/studio/studio';
import { createTake } from '../../src/renderer/take/take';

const t = (id: number, source: 'live' | 'sample' = 'live') => createTake(id, `Take ${id}`, source);
const run = (s: StudioState, ...acts: Parameters<typeof reduce>[1][]) => acts.reduce(reduce, s);
const env = { hasKey: true, busy: false };

describe('studio', () => {
  it('consent: allow opens the studio, decline keeps the sample only', () => {
    expect(run(initialStudio(), { type: 'allow' })).toMatchObject({ consent: 'allowed', screen: 'studio' });
    const d = run(initialStudio(), { type: 'decline' });
    expect(canRecord(d, env)).toEqual({ ok: false, why: 'Camera not allowed. Open the consent card (i) to change that.' });
    expect(run(d, { type: 'reopen-consent' }).screen).toBe('consent');
    expect(run(initialStudio(), { type: 'close-consent' }).screen).toBe('consent');
  });

  it('a new take goes on B and on air; the previous on-air take moves to A', () => {
    const s = run(initialStudio(), { type: 'allow' }, { type: 'add', take: t(1) }, { type: 'add', take: t(2) });
    expect([s.a, s.b, s.onAir]).toEqual([1, 2, 'b']);
    expect(run(s, { type: 'slot', slot: 'a' }).onAir).toBe('a');
  });

  it('selecting a lane outside the slots replaces the slot that is not on air', () => {
    let s = run(initialStudio(), { type: 'allow' }, { type: 'add', take: t(1) }, { type: 'add', take: t(2) }, { type: 'add', take: t(3) });
    expect([s.a, s.b]).toEqual([2, 3]);
    s = reduce(s, { type: 'select', id: 1 });
    expect([s.a, s.b, s.onAir, onAirId(s)]).toEqual([1, 3, 'a', 1]);
    expect(reduce(s, { type: 'select', id: 3 }).onAir).toBe('b');
  });

  it('deleting the take on air repairs the slots, and undo restores it in place', () => {
    let s = run(initialStudio(), { type: 'allow' }, { type: 'add', take: t(1) }, { type: 'add', take: t(2) });
    s = reduce(s, { type: 'delete', id: 2, now: 1000 });
    expect(s.takes.map((x) => x.id)).toEqual([1]);
    expect(onAirId(s)).toBe(1);
    s = reduce(s, { type: 'undo' });
    expect(s.takes.map((x) => x.id)).toEqual([1, 2]);
    expect(s.undo).toBeNull();
  });

  it('undo expires after 5 s', () => {
    let s = run(initialStudio(), { type: 'allow' }, { type: 'add', take: t(1) }, { type: 'delete', id: 1, now: 0 });
    expect(reduce(s, { type: 'tick', now: STUDIO.undoMs - 1 }).undo).not.toBeNull();
    s = reduce(s, { type: 'tick', now: STUDIO.undoMs });
    expect(s.undo).toBeNull();
    expect(onAirId(s)).toBeNull();
  });

  it('keep goes to the final cut with that take on air; deleting the kept take clears it', () => {
    let s = run(initialStudio(), { type: 'allow' }, { type: 'add', take: t(1) }, { type: 'add', take: t(2) }, { type: 'keep', id: 1 });
    expect([s.screen, s.kept, onAirId(s)]).toEqual(['final', 1, 1]);
    s = run(s, { type: 'leave-final' }, { type: 'delete', id: 1, now: 0 });
    expect(s.kept).toBeNull();
  });

  it('stops at four takes and says why', () => {
    const s = run(initialStudio(), { type: 'allow' }, ...[1, 2, 3, 4].map((i) => ({ type: 'add' as const, take: t(i) })));
    expect(canRecord(s, env)).toEqual({ ok: false, why: 'Four takes is the limit. Delete one to record another.' });
    expect(reduce(s, { type: 'add', take: t(5) }).takes).toHaveLength(4);
  });

  it('record needs consent, a key and no take running', () => {
    const s = reduce(initialStudio(), { type: 'allow' });
    expect(canRecord(s, env)).toEqual({ ok: true });
    expect(canRecord(s, { hasKey: false, busy: false })).toEqual({ ok: false, why: 'No API key. Add PRESAGE_API_KEY to .env, or play the sample.' });
    expect(canRecord(s, { hasKey: true, busy: true })).toEqual({ ok: false, why: 'A take is running.' });
  });

  it('punch-in needs a take on air and a cue; a sample take needs no camera', () => {
    let s = run(initialStudio(), { type: 'decline' }, { type: 'add', take: t(1, 'sample') });
    expect(canPunch(s, env)).toEqual({ ok: false, why: 'Pick a cue to punch in on.' });
    s = reduce(s, { type: 'cue', cue: 'sail' });
    expect(canPunch(s, env)).toEqual({ ok: true });
    s = run(initialStudio(), { type: 'decline' }, { type: 'add', take: t(1, 'live') }, { type: 'cue', cue: 'sail' });
    expect(canPunch(s, env).ok).toBe(false);
  });

  it('delete all empties everything', () => {
    const s = run(initialStudio(), { type: 'allow' }, { type: 'add', take: t(1) }, { type: 'delete-all' });
    expect([s.takes.length, s.a, s.b, s.kept, s.undo]).toEqual([0, null, null, null, null]);
  });
});
```

- [ ] **Step 3: Run them.** `npx vitest run test/studio/studio.test.ts`. Expected: FAIL, the module is missing.

- [ ] **Step 4: Implement it.**

```ts
// Everything the studio remembers between frames. Pure: (state, action) → state.
import type { Take } from '../take/take';

export const STUDIO = { maxTakes: 4, undoMs: 5000 } as const;
export type Slot = 'a' | 'b';

export interface StudioState {
  consent: 'unasked' | 'allowed' | 'declined';
  screen: 'consent' | 'studio' | 'final';
  takes: Take[];
  a: number | null;
  b: number | null;
  onAir: Slot;
  kept: number | null;
  punchCue: string | null;
  undo: { take: Take; index: number; at: number } | null;
}

export type StudioAction =
  | { type: 'allow' } | { type: 'decline' } | { type: 'reopen-consent' } | { type: 'close-consent' }
  | { type: 'add'; take: Take }
  | { type: 'slot'; slot: Slot } | { type: 'select'; id: number }
  | { type: 'cue'; cue: string | null }
  | { type: 'keep'; id: number } | { type: 'leave-final' }
  | { type: 'delete'; id: number; now: number } | { type: 'undo' } | { type: 'tick'; now: number } | { type: 'delete-all' };

export type Allowed = { ok: true } | { ok: false; why: string };
export interface StudioEnv { hasKey: boolean; busy: boolean }

export const initialStudio = (): StudioState => ({
  consent: 'unasked', screen: 'consent', takes: [], a: null, b: null, onAir: 'b', kept: null, punchCue: null, undo: null,
});

export const onAirId = (s: StudioState): number | null => (s.onAir === 'a' ? s.a : s.b);
export const onAirTake = (s: StudioState): Take | null => s.takes.find((t) => t.id === onAirId(s)) ?? null;
const has = (s: StudioState, id: number) => s.takes.some((t) => t.id === id);
const other = (slot: Slot): Slot => (slot === 'a' ? 'b' : 'a');

function repair(s: StudioState): StudioState {
  const a = s.a !== null && has(s, s.a) ? s.a : null;
  const b = s.b !== null && has(s, s.b) ? s.b : null;
  let next: StudioState = { ...s, a, b, kept: s.kept !== null && has(s, s.kept) ? s.kept : null };
  if (onAirId(next) === null) {
    if ((next.onAir === 'a' ? b : a) !== null) next = { ...next, onAir: other(next.onAir) };
    else if (next.takes.length) next = { ...next, b: next.takes[next.takes.length - 1].id, onAir: 'b' };
  }
  return next;
}

export function reduce(s: StudioState, a: StudioAction): StudioState {
  switch (a.type) {
    case 'allow': return { ...s, consent: 'allowed', screen: 'studio' };
    case 'decline': return { ...s, consent: 'declined', screen: 'studio' };
    case 'reopen-consent': return { ...s, screen: 'consent' };
    case 'close-consent': return s.consent === 'unasked' ? s : { ...s, screen: 'studio' };
    case 'add': {
      if (s.takes.length >= STUDIO.maxTakes) return s;
      return { ...s, takes: [...s.takes, a.take], a: onAirId(s), b: a.take.id, onAir: 'b', undo: null };
    }
    case 'slot': return (a.slot === 'a' ? s.a : s.b) === null ? s : { ...s, onAir: a.slot };
    case 'select': {
      if (!has(s, a.id)) return s;
      if (s.a === a.id) return { ...s, onAir: 'a' };
      if (s.b === a.id) return { ...s, onAir: 'b' };
      const slot = other(s.onAir);
      return { ...s, [slot]: a.id, onAir: slot };
    }
    case 'cue': return { ...s, punchCue: a.cue };
    case 'keep': {
      if (!has(s, a.id)) return s;
      return { ...reduce(s, { type: 'select', id: a.id }), kept: a.id, screen: 'final' };
    }
    case 'leave-final': return { ...s, screen: 'studio' };
    case 'delete': {
      const index = s.takes.findIndex((t) => t.id === a.id);
      if (index < 0) return s;
      return repair({ ...s, takes: s.takes.filter((t) => t.id !== a.id), undo: { take: s.takes[index], index, at: a.now } });
    }
    case 'undo': {
      if (!s.undo) return s;
      const takes = [...s.takes];
      takes.splice(Math.min(s.undo.index, takes.length), 0, s.undo.take);
      return repair({ ...s, takes, undo: null });
    }
    case 'tick': return s.undo && a.now - s.undo.at >= STUDIO.undoMs ? { ...s, undo: null } : s;
    case 'delete-all': return { ...s, takes: [], a: null, b: null, onAir: 'b', kept: null, punchCue: null, undo: null };
  }
}

const LIMIT = 'Four takes is the limit. Delete one to record another.';

export function canRecord(s: StudioState, env: StudioEnv): Allowed {
  if (s.consent !== 'allowed') return { ok: false, why: 'Camera not allowed. Open the consent card (i) to change that.' };
  if (!env.hasKey) return { ok: false, why: 'No API key. Add PRESAGE_API_KEY to .env, or play the sample.' };
  if (env.busy) return { ok: false, why: 'A take is running.' };
  if (s.takes.length >= STUDIO.maxTakes) return { ok: false, why: LIMIT };
  return { ok: true };
}

export function canSample(s: StudioState, env: StudioEnv): Allowed {
  if (env.busy) return { ok: false, why: 'A take is running.' };
  if (s.takes.length >= STUDIO.maxTakes) return { ok: false, why: LIMIT };
  return { ok: true };
}

export function canPunch(s: StudioState, env: StudioEnv): Allowed {
  const take = onAirTake(s);
  if (!take) return { ok: false, why: 'Pick a take first.' };
  if (!s.punchCue) return { ok: false, why: 'Pick a cue to punch in on.' };
  return take.source === 'sample' ? canSample(s, env) : canRecord(s, env);
}
```

- [ ] **Step 5: Run them.** `npx vitest run test/studio/studio.test.ts`. Expected: 10/10 PASS. Then `npm run typecheck`, clean.
- [ ] **Step 6: Commit.** `git add src/renderer/studio src/renderer/scene/cues.ts test/studio && git commit -m "studio: takes, A/B slots, undo and limits as a pure reducer"`

---

### Task 5: Key map

**Files:** Create `src/renderer/studio/keys.ts`, `test/studio/keys.test.ts`

**Interfaces:**
- Produces: `KeyInput`, `KeyContext`, `KeyAction`, and `keyAction(k: KeyInput, c: KeyContext): KeyAction`.
- `KeyAction = 'record' | 'stop' | 'play' | 'slot-a' | 'slot-b' | 'punch' | 'close' | 'select-1' | 'select-2' | 'select-3' | 'select-4' | null`.

- [ ] **Step 1: Write the failing test.**

```ts
import { describe, expect, it } from 'vitest';
import { keyAction, type KeyInput } from '../../src/renderer/studio/keys';

const k = (key: string, more: Partial<KeyInput> = {}): KeyInput => ({ key, ctrlKey: false, metaKey: false, altKey: false, repeat: false, target: 'other', ...more });
const studio = { live: false, screen: 'studio' as const };

describe('keys', () => {
  it('maps the studio keys', () => {
    expect(['r', 'R', ' ', 'a', 'B', 'p', '3'].map((x) => keyAction(k(x), studio))).toEqual(['record', 'record', 'play', 'slot-a', 'slot-b', 'punch', 'select-3']);
  });
  it('ignores modifiers and auto-repeat', () => {
    expect(keyAction(k('r', { ctrlKey: true }), studio)).toBeNull();
    expect(keyAction(k('r', { repeat: true }), studio)).toBeNull();
    expect(keyAction(k('Escape', { altKey: true }), { live: true, screen: 'studio' })).toBeNull();
  });
  it('Esc stops in every live phase and nothing else works while live', () => {
    const live = { live: true, screen: 'studio' as const };
    expect(keyAction(k('Escape'), live)).toBe('stop');
    expect(keyAction(k('r'), live)).toBeNull();
    expect(keyAction(k(' '), live)).toBeNull();
  });
  it('Space on a focused button is left to the button', () => {
    expect(keyAction(k(' ', { target: 'button' }), studio)).toBeNull();
    expect(keyAction(k('r', { target: 'button' }), studio)).toBe('record');
  });
  it('Esc closes the consent card and the final cut; letters do nothing there', () => {
    expect(keyAction(k('Escape'), { live: false, screen: 'consent' })).toBe('close');
    expect(keyAction(k('Escape'), { live: false, screen: 'final' })).toBe('close');
    expect(keyAction(k('r'), { live: false, screen: 'final' })).toBeNull();
  });
  it('ignores 5 and above', () => {
    expect(keyAction(k('5'), studio)).toBeNull();
  });
});
```

- [ ] **Step 2: Run it.** `npx vitest run test/studio/keys.test.ts`. Expected: FAIL, the module is missing.

- [ ] **Step 3: Implement it.**

```ts
// Keyboard map. Pure: the controller passes what it knows about the event and the screen.
export interface KeyInput { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; repeat: boolean; target: 'button' | 'field' | 'other' }
export interface KeyContext { live: boolean; screen: 'consent' | 'studio' | 'final' }
export type KeyAction = 'record' | 'stop' | 'play' | 'slot-a' | 'slot-b' | 'punch' | 'close'
  | 'select-1' | 'select-2' | 'select-3' | 'select-4' | null;

export function keyAction(k: KeyInput, c: KeyContext): KeyAction {
  if (k.ctrlKey || k.metaKey || k.altKey || k.repeat) return null;
  if (k.key === 'Escape') return c.live ? 'stop' : c.screen === 'studio' ? null : 'close';
  if (c.live || c.screen !== 'studio' || k.target === 'field') return null;
  switch (k.key.toLowerCase()) {
    case 'r': return 'record';
    case 'a': return 'slot-a';
    case 'b': return 'slot-b';
    case 'p': return 'punch';
    case ' ': return k.target === 'button' ? null : 'play';
    case '1': case '2': case '3': case '4': return `select-${k.key}` as KeyAction;
    default: return null;
  }
}
```

- [ ] **Step 4: Run it.** Expected: 6/6 PASS.
- [ ] **Step 5: Commit.** `git add src/renderer/studio/keys.ts test/studio/keys.test.ts && git commit -m "studio: key map that ignores modifiers and repeats"`

---

### Task 6: Main process: insights per take, forget the key, window size

**Files:** Modify `src/main/takeSession.ts`, `src/main/env.ts`, `src/main/main.ts`, `test/main/takeSession.test.ts`, `test/main/env.test.ts`; update spec §4's IPC table.

**Interfaces:**
- `TakeSession.start()` sends `insights(0)` after `status({ phase: 'opening' })`, and the count restarts at 0 for every take.
- `loadApiKey(envPath, env)` deletes `env.PRESAGE_API_KEY` after reading it.

- [ ] **Step 1: Write the failing tests.**
  - In `test/main/takeSession.test.ts`, change the expectation at line 74 to `[{ ch: 'insights', v: 0 }, { ch: 'insights', v: 1 }]`.
  - Add a test (use the same `flush` and stop helpers as the neighbouring tests):

```ts
it('counts insights per take, from zero each time', async () => {
  const { factory, made } = fakeFactory();
  const k = sink();
  const t = new TakeSession(factory, k.s, 'key');
  await t.start();
  made[0].emit('insight', Buffer.from('x'), 1);
  await t.stop();
  await flush();
  await t.start();
  made[1].emit('insight', Buffer.from('y'), 1);
  expect(k.calls.filter((c) => c.ch === 'insights').map((c) => c.v)).toEqual([0, 1, 0, 1]);
  expect(t.insights).toBe(1);
});
```

  In `test/main/env.test.ts`:

```ts
it('forgets the key from the environment once read', () => {
  const env: NodeJS.ProcessEnv = { PRESAGE_API_KEY: 'k'.repeat(40) };
  expect(loadApiKey('missing.env', env)).toBe('k'.repeat(40));
  expect(env.PRESAGE_API_KEY).toBeUndefined();
});
```

- [ ] **Step 2: Run them.** `npx vitest run test/main`. Expected: the 3 changed or new tests FAIL.

- [ ] **Step 3: Implement it.**
  - In `start()`, after `this.sink.status({ phase: 'opening' })`, add `this.insightCount = 0; this.sink.insights(0);`.
  - In `loadApiKey`: `const fromEnv = env.PRESAGE_API_KEY?.trim(); delete env.PRESAGE_API_KEY; if (fromEnv) return fromEnv;`.
  - In `main.ts`:

  ```ts
  width: 1280, height: 800, useContentSize: true, minWidth: 1024, minHeight: 700, backgroundColor: '#f8f5ea'
  ```

- [ ] **Step 4: Run all tests.** `npm test`. Expected: all green.
- [ ] **Step 5: Update the spec's IPC table** (§4) to match `src/shared/ipc.ts`:
  - add `app:has-key` (invoke → boolean);
  - set the `take:status` payload to `{ phase, errorKind?, detail? }`;
  - make `take:insights` count per take;
  - change previews to "opening and the first 7 s of running".
- [ ] **Step 6: Commit.** `git commit -am "main: insights per take, key removed from env, 1280×800 window with a 1024×700 floor"`

---

### Task 7: Scene pose and the sail

**Files:** Create `src/renderer/scene/pose.ts`, `test/scene/pose.test.ts`

**Interfaces:**
- Produces: `SCENE`, `ScenePose`, `scenePose(sceneS: number | null, wind: number, lit: boolean)`, `SPRING`, `springStep(x, v, target, dtS): [number, number]`, `SAIL`, `sailPath(belly): string`, `sailArea(belly): number`.

- [ ] **Step 1: Write the failing test.**

```ts
import { describe, expect, it } from 'vitest';
import { sailArea, sailPath, SCENE, scenePose, springStep } from '../../src/renderer/scene/pose';

describe('scene pose', () => {
  it('no wind: slack sail, hanging pennant, no streaks, boat at the dock', () => {
    const p = scenePose(null, 0, false);
    expect(p).toMatchObject({ belly: 0, heelDeg: 0, streaks: 0, streakSpeed: 0, boatX: SCENE.dockX, bellDeg: 0 });
    expect(p.pennantDeg).toBe(SCENE.pennantRestDeg);
  });
  it('full wind fills the sail, heels the boat and flies the pennant', () => {
    const p = scenePose(8, 1.2, false);
    expect(p.belly).toBe(1);
    expect(p.heelDeg).toBe(SCENE.heelMaxDeg);
    expect(p.pennantDeg).toBe(SCENE.pennantMaxDeg);
    expect(p.streaks).toBe(SCENE.streaksMax);
  });
  it('the lit lamp freezes the streaks but leaves the sail to the wind', () => {
    const p = scenePose(8, 0.6, true);
    expect(p.streakSpeed).toBe(0);
    expect(p.belly).toBeCloseTo(0.5, 6);
  });
  it('the boat leaves after Sail fills, on scene time only', () => {
    expect(scenePose(5.9, 1.2, false).boatX).toBe(SCENE.dockX);
    expect(scenePose(20, 0, false).boatX).toBeCloseTo(SCENE.endX, 6);
    expect(scenePose(13, 0, false).boatX).toBe(scenePose(13, 1.2, false).boatX);
  });
  it('the bell swings from 12.0 s and dies away', () => {
    expect(scenePose(11.9, 0, false).bellDeg).toBe(0);
    expect(Math.abs(scenePose(12.15, 0, false).bellDeg)).toBeGreaterThan(5);
    expect(Math.abs(scenePose(17, 0, false).bellDeg)).toBeLessThan(0.5);
  });
  it('the water settles over 17–20 s', () => {
    expect(scenePose(16, 0, false).chop).toBe(1);
    expect(scenePose(20, 0, false).chop).toBe(0);
  });
  it('a full sail has more than twice the area of a slack one', () => {
    expect(sailArea(1)).toBeGreaterThan(2 * sailArea(0));
    expect(sailArea(0.5)).toBeGreaterThan(sailArea(0.25));
    expect(sailPath(0)).not.toBe(sailPath(1));
  });
  it('the spring reaches its target without running away', () => {
    let x = 0, v = 0;
    for (let i = 0; i < 60; i++) [x, v] = springStep(x, v, 1, 1 / 30);
    expect(x).toBeGreaterThan(0.95);
    expect(x).toBeLessThan(1.1);
  });
});
```

- [ ] **Step 2: Run it.** Expected: FAIL, the module is missing.

- [ ] **Step 3: Implement it.**

```ts
// What the scene looks like for a scene time and a wind. Pure; the view only applies it.
import { TAKE } from '../take/take';

export const SCENE = {
  windFull: 1.2, departS: 6, dockX: 0.2, endX: 0.74, heelMaxDeg: 6, pennantRestDeg: 80, pennantMaxDeg: 5,
  streaksMax: 9, streakSpeedMax: 0.5, bellS: 12, bellPeriodS: 0.7, bellDecayS: 1.2, bellMaxDeg: 16, settleFromS: 17, settleToS: 20,
} as const;

export interface ScenePose { belly: number; heelDeg: number; pennantDeg: number; streaks: number; streakSpeed: number; boatX: number; bellDeg: number; chop: number }

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };

export function scenePose(sceneS: number | null, wind: number, lit: boolean): ScenePose {
  const w = clamp01(wind / SCENE.windFull);
  const s = sceneS ?? 0;
  const t = s - SCENE.bellS;
  return {
    belly: w,
    heelDeg: SCENE.heelMaxDeg * w,
    pennantDeg: SCENE.pennantRestDeg + (SCENE.pennantMaxDeg - SCENE.pennantRestDeg) * w,
    streaks: Math.round(SCENE.streaksMax * w),
    streakSpeed: lit ? 0 : SCENE.streakSpeedMax * w,
    boatX: sceneS === null ? SCENE.dockX : SCENE.dockX + (SCENE.endX - SCENE.dockX) * smooth((s - SCENE.departS) / (TAKE.durationS - SCENE.departS)),
    bellDeg: sceneS !== null && t >= 0 ? SCENE.bellMaxDeg * Math.sin((2 * Math.PI * t) / SCENE.bellPeriodS) * Math.exp(-t / SCENE.bellDecayS) : 0,
    chop: 1 - smooth((s - SCENE.settleFromS) / (SCENE.settleToS - SCENE.settleFromS)),
  };
}

export const SPRING = { stiffness: 180, damping: 22 } as const;

export function springStep(x: number, v: number, target: number, dtS: number): [number, number] {
  const h = Math.min(Math.max(dtS, 0), 1 / 30);
  const v2 = v + (SPRING.stiffness * (target - x) - SPRING.damping * v) * h;
  return [x + v2 * h, v2];
}

/** Sail in boat space: mast foot at (0,0), mast up the negative y axis. */
export const SAIL = { mastH: 120, foot: 70 } as const;

function sailGeometry(belly: number) {
  const b = clamp01(belly);
  return { clew: [SAIL.foot * (0.35 + 0.65 * b), 0] as const, ctrl: [SAIL.foot * (0.15 + 1.05 * b), -SAIL.mastH * 0.45] as const };
}

export function sailPath(belly: number): string {
  const { clew, ctrl } = sailGeometry(belly);
  return `M0,0 L0,${-SAIL.mastH} Q${ctrl[0].toFixed(2)},${ctrl[1].toFixed(2)} ${clew[0].toFixed(2)},${clew[1]} Z`;
}

export function sailArea(belly: number): number {
  const { clew, ctrl } = sailGeometry(belly);
  const pts: [number, number][] = [[0, 0], [0, -SAIL.mastH]];
  for (let i = 1; i <= 32; i++) {
    const t = i / 32, u = 1 - t;
    pts.push([2 * u * t * ctrl[0] + t * t * clew[0], u * u * -SAIL.mastH + 2 * u * t * ctrl[1] + t * t * clew[1]]);
  }
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}
```

- [ ] **Step 4: Run it.** `npx vitest run test/scene/pose.test.ts`. Expected: 8/8 PASS.
- [ ] **Step 5: Commit.** `git add src/renderer/scene/pose.ts test/scene && git commit -m "scene: pose from scene time and wind, sail geometry, spring"`

---

### Task 8: Audio: A/B voices, bell and water

**Files:** Create `src/renderer/audio/mixer.ts`, `src/renderer/audio/sfx.ts`, `test/audio/sfx.test.ts`

**Interfaces:**
- Produces:
  - `SFX`, `bellDue(prevS: number | null, nowS: number): boolean`, `waterGain(sceneS: number): number`, `class Sfx { constructor(ctx: AudioContext, dest: AudioNode); bell(): void; water(gain: number): void; dispose(): void }`;
  - `MIX = { switchTauS: 0.01 }`, `class AbMixer { constructor(ctx: AudioContext, dest: AudioNode); set(windA: number, windB: number): void; onAir(slot: 'a' | 'b'): void; silence(): void }`.

- [ ] **Step 1: Write the failing test.**

```ts
import { describe, expect, it } from 'vitest';
import { bellDue, SFX, waterGain } from '../../src/renderer/audio/sfx';

describe('sfx schedule', () => {
  it('rings the bell once, when the clock crosses 12.0 s going forward', () => {
    expect(bellDue(11.98, 12.01)).toBe(true);
    expect(bellDue(12.01, 12.04)).toBe(false);
    expect(bellDue(null, 12.01)).toBe(false);
    expect(bellDue(4, 13)).toBe(false); // a seek is not a crossing
  });
  it('raises the water from 17 s to 20 s', () => {
    expect(waterGain(10)).toBe(SFX.waterBase);
    expect(waterGain(20)).toBeCloseTo(SFX.waterMax, 6);
    expect(waterGain(18.5)).toBeGreaterThan(SFX.waterBase);
  });
});
```

- [ ] **Step 2: Run it.** Expected: FAIL, the module is missing.

- [ ] **Step 3: Implement it.**

```ts
// Buoy bell (two-operator FM) and a water bed (filtered pink noise). Final cut only. All synthesised.
import { pinkNoise } from './wind';

export const SFX = { bellS: 12, maxStepS: 0.5, bellHz: 392, bellRatio: 1.41, bellIndex: 3, bellDecayS: 2.6, bellGain: 0.18, waterFromS: 17, waterToS: 20, waterBase: 0.025, waterMax: 0.09, waterHz: 700 } as const;

export function bellDue(prevS: number | null, nowS: number): boolean {
  return prevS !== null && prevS < SFX.bellS && nowS >= SFX.bellS && nowS - prevS <= SFX.maxStepS;
}

export function waterGain(sceneS: number): number {
  const t = Math.min(1, Math.max(0, (sceneS - SFX.waterFromS) / (SFX.waterToS - SFX.waterFromS)));
  return SFX.waterBase + (SFX.waterMax - SFX.waterBase) * t * t * (3 - 2 * t);
}

export class Sfx {
  private readonly waterGainNode: GainNode;
  private readonly noise: AudioBufferSourceNode;
  constructor(private readonly ctx: AudioContext, private readonly dest: AudioNode) {
    const len = Math.floor(ctx.sampleRate * 3);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    buf.copyToChannel(pinkNoise(len, 11), 0);
    this.noise = ctx.createBufferSource();
    this.noise.buffer = buf;
    this.noise.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = SFX.waterHz;
    this.waterGainNode = ctx.createGain();
    this.waterGainNode.gain.value = 0;
    this.noise.connect(lp).connect(this.waterGainNode).connect(dest);
    this.noise.start();
  }
  bell(): void {
    const t = this.ctx.currentTime;
    const car = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const out = this.ctx.createGain();
    car.frequency.value = SFX.bellHz;
    mod.frequency.value = SFX.bellHz * SFX.bellRatio;
    modGain.gain.setValueAtTime(SFX.bellHz * SFX.bellIndex, t);
    modGain.gain.exponentialRampToValueAtTime(1, t + SFX.bellDecayS);
    out.gain.setValueAtTime(SFX.bellGain, t);
    out.gain.exponentialRampToValueAtTime(0.0001, t + SFX.bellDecayS);
    mod.connect(modGain).connect(car.frequency);
    car.connect(out).connect(this.dest);
    car.start(t); mod.start(t);
    car.stop(t + SFX.bellDecayS); mod.stop(t + SFX.bellDecayS);
  }
  water(gain: number): void {
    this.waterGainNode.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.1);
  }
  dispose(): void {
    this.noise.stop();
    this.waterGainNode.disconnect();
  }
}
```

  `mixer.ts`: two `WindVoice` instances, each feeding its own `GainNode` into `dest`. `onAir(slot)` sets the slot's gain to 1 and the other to 0, with `setTargetAtTime(v, now, MIX.switchTauS)` (about 30 ms to settle). `set(windA, windB)` calls `voiceA.set(windA)` and `voiceB.set(windB)`. `silence()` sets both winds to 0.

- [ ] **Step 4: Run it.** `npx vitest run test/audio`. Expected: all PASS. Then `npm run typecheck`, clean.
- [ ] **Step 5: Commit.** `git add src/renderer/audio test/audio && git commit -m "audio: A/B mixer, buoy bell and water bed"`

---

### Task 9: TakeRunner and the sample offset

**Files:**
- Create `src/renderer/take/runner.ts`, `test/take/runner.test.ts`
- Modify `src/renderer/take/sampleFeed.ts`, `test/take/sampleFeed.test.ts`

**Interfaces:**
- Consumes: `BreathEngine`, `calibrate`, `TakeFlow`, `TakeRecorder`, `reasonOf`.
- Produces:
  - `interface RunnerFrame extends FlowView { wind: number; gate: GateReading }`;
  - `class TakeRunner { constructor(take: Take, fromS?: number, toS?: number); readonly trace: ChestSample[]; open(now: number): void; running(now: number): void; sample(s: ChestSample, arrival: number): void; validation(code: number): void; insights(n: number): void; step(now: number): RunnerFrame; get done(): boolean }`;
  - `SampleFeed` gains a third constructor argument `offsetMs = 0`.

- [ ] **Step 1: Write the failing tests.** `test/take/runner.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import sample from '../../assets/sample-take.json';
import { TakeRunner } from '../../src/renderer/take/runner';
import { SampleFeed, type SampleTake } from '../../src/renderer/take/sampleFeed';
import { createTake, REASON, TAKE } from '../../src/renderer/take/take';

function drive(runner: TakeRunner, feed: SampleFeed, limitMs = 40_000) {
  const dt = 1000 / 60;
  runner.open(0);
  feed.start(0);
  let maxWind = 0;
  for (let now = 0; now < limitMs && !runner.done; now += dt) {
    const p = feed.poll(now);
    if (p.running) runner.running(now);
    for (const c of p.validation) runner.validation(c);
    for (const s of p.samples) runner.sample(s, now);
    maxWind = Math.max(maxWind, runner.step(now).wind);
  }
  return maxWind;
}

describe('TakeRunner', () => {
  it('records a full sample take: every frame written, calibration set, wind present', () => {
    const take = createTake(1, 'Take 1', 'sample');
    const runner = new TakeRunner(take);
    const max = drive(runner, new SampleFeed(sample as SampleTake));
    expect(runner.done).toBe(true);
    expect(take.calibration).not.toBeNull();
    expect(max).toBeGreaterThan(0.5);
    expect(Array.from(take.reasons).filter((r) => r === REASON.gap).length).toBeLessThan(TAKE.fps);
  });

  it('gives no wind before the countdown and none after done', () => {
    const runner = new TakeRunner(createTake(1, 'Take 1', 'sample'));
    runner.open(0);
    expect(runner.step(10).wind).toBe(0);
  });

  it('a punch-in window plays only that window, from another stretch of the sample', () => {
    const take = createTake(2, 'insert', 'sample');
    const runner = new TakeRunner(take, 4, 8);
    drive(runner, new SampleFeed(sample as SampleTake, 1500, 14_000), 20_000);
    expect(runner.done).toBe(true);
    expect(take.reasons[0]).toBe(REASON.ok); // outside the window: untouched
    expect(take.wind.slice(0, 4 * TAKE.fps).every((w) => w === 0)).toBe(true);
  });

  it('keeps the last 10 s of chest trace and stores the insight count', () => {
    const take = createTake(1, 'Take 1', 'live');
    const runner = new TakeRunner(take);
    for (let i = 0; i < 900; i++) runner.sample({ tMs: i * 33.3, chest: i }, i * 33.3);
    expect(runner.trace[runner.trace.length - 1].tMs - runner.trace[0].tMs).toBeLessThanOrEqual(10_000);
    runner.insights(2);
    expect(take.insights).toBe(2);
  });
});
```

  Add to `test/take/sampleFeed.test.ts`:

```ts
it('starts later in the recording with an offset, re-based to zero', () => {
  const data = { samples: [{ tMs: 0, chest: 1 }, { tMs: 5000, chest: 2 }, { tMs: 6000, chest: 3 }], validation: [] };
  const f = new SampleFeed(data, 0, 5000);
  f.start(0);
  expect(f.poll(1).samples).toEqual([{ tMs: 0, chest: 2 }]);
  expect(f.poll(1001).samples).toEqual([{ tMs: 1000, chest: 3 }]);
});
```

- [ ] **Step 2: Run them.** `npx vitest run test/take`. Expected: FAIL (no runner; the offset is ignored).

- [ ] **Step 3: Implement it.**
  - In `SampleFeed`, the constructor takes `offsetMs = 0`.
  - `start()` sets `si` to the first sample with `tMs >= offsetMs`, and `vi` the same way.
  - `poll` compares `s.tMs - offsetMs <= t` and pushes `{ tMs: zero + s.tMs - offsetMs, chest }`. Validation is handled the same way.

  `runner.ts`:

```ts
// One take in renderer time: engine + flow + recorder + calibration. Used for live, sample and punch-in.
import type { ChestSample } from '../../shared/ipc';
import { calibrate } from '../breath/calibrator';
import { BreathEngine } from '../breath/engine';
import type { GateReading } from '../breath/gate';
import { TakeFlow, type FlowView } from './flow';
import { TakeRecorder } from './recorder';
import { reasonOf, TAKE, type Take } from './take';

export interface RunnerFrame extends FlowView { wind: number; gate: GateReading }

const TRACE_MS = 10_000;

export class TakeRunner {
  readonly trace: ChestSample[] = [];
  private readonly flow: TakeFlow;
  private readonly engine = new BreathEngine();
  private readonly recorder: TakeRecorder;
  private calStartT: number | null = null;
  private calibrated = false;
  private finished = false;

  constructor(readonly take: Take, fromS = 0, toS: number = TAKE.durationS) {
    this.flow = new TakeFlow(fromS, toS);
    this.recorder = new TakeRecorder(take, fromS, toS);
  }

  get done(): boolean { return this.finished; }
  open(now: number): void { this.flow.open(now); }
  running(now: number): void { this.flow.running(now); }
  validation(code: number): void { this.engine.pushValidation(code); }
  insights(n: number): void { this.take.insights = n; }

  sample(s: ChestSample, arrival: number): void {
    this.engine.pushSample(s, arrival);
    this.trace.push(s);
    let drop = 0;
    while (drop < this.trace.length && this.trace[drop].tMs < s.tMs - TRACE_MS) drop++;
    if (drop) this.trace.splice(0, drop);
  }

  step(now: number): RunnerFrame {
    const v = this.flow.view(now);
    const f = this.engine.step(now);
    if (v.phase === 'calibrating' && this.calStartT === null) this.calStartT = this.engine.lastSampleTMs;
    if (!this.calibrated && (v.phase === 'countdown' || v.phase === 'performing' || v.phase === 'done')) {
      this.calibrated = true;
      const cal = this.calStartT === null ? this.engine.calibration : calibrate(this.engine.slopesSince(this.calStartT), this.calStartT);
      this.engine.setCalibration(cal);
      this.take.calibration = cal;
    }
    if (v.phase === 'performing' && v.sceneS !== null) this.recorder.write(v.sceneS, f.wind, reasonOf(f.gate), f.gate.validation);
    if (v.phase === 'done' && !this.finished) {
      this.recorder.finish();
      this.finished = true;
    }
    const live = v.phase === 'countdown' || v.phase === 'performing';
    return { ...v, wind: live ? f.wind : 0, gate: f.gate };
  }
}
```

- [ ] **Step 4: Run them.** `npm test`. Expected: all green. If the full-sample test sees more than 30 gap frames, the 60 Hz loop is stepping wrongly; fix the loop, never the threshold.
- [ ] **Step 5: Commit.** `git add src/renderer/take test/take && git commit -m "take: TakeRunner for live, sample and punch-in; sample offset"`

---

### Task 10: The screen: view model, views, controller, harness

This task is DOM work. Its gates are the harness states checked by `design-check` (axe, layout, JS errors) and the shots, plus the unit test for `buildView`. Every view writes text with `textContent` and positions elements through the CSSOM. There is no `innerHTML` with data. Static SVG markup from constants is allowed.

**Files:**
- Create:
  - `src/renderer/ui/{dom,viewModel,windowColumn,lamp,cueSheet,transport,overlays,announcer}.ts`
  - `src/renderer/scene/sceneView.ts`
  - `src/renderer/studio/errors.ts`
  - `src/renderer/preview/{harness.ts,preview.html}`
  - `test/ui/viewModel.test.ts`
- Modify: `src/renderer/index.html`, `src/renderer/styles/app.css`, `src/renderer/app.ts`, `scripts/build.mjs`

**Interfaces:**

```ts
// ui/viewModel.ts
export type Mode = 'idle' | 'live' | 'sample-run' | 'playback' | 'final';
export interface LaneView { id: number; key: number; label: string; source: 'live' | 'sample'; slot: 'a' | 'b' | null; onAir: boolean;
  wind: Float32Array; reasons: Uint8Array; upToS: number | null; notes: string[]; kept: boolean }
export interface ViewModel {
  screen: 'consent' | 'studio' | 'final';
  mode: Mode;
  phase: FlowPhase;            // idle when nothing runs
  phaseLeftMs: number;         // calibration and countdown
  camera: { on: boolean; title: 'Camera on' | 'Camera off'; line: string; preview: PreviewFrame | null; hint: string | null };
  lamp: { sign: 'CAMERA OFF' | 'QUIET ON SET'; lit: boolean; why: string };
  playbackTag: boolean;        // PLAYBACK · not a live signal
  sceneS: number | null; wind: number;
  trace: ChestSample[] | null;
  kept: { written: number; lightShare: number; insights: number } | null;
  lanes: LaneView[]; liveLaneOnly: boolean;
  playheadS: number; playing: boolean;
  cue: string | null; punch: { fromS: number; toS: number } | null;
  record: Allowed; sample: Allowed; punchAllowed: Allowed;
  error: { title: string; hint: string; detail: string | null; action: 'retry' | 'sample' | null; discarded: boolean } | null;
  undo: { label: string; leftMs: number } | null;
  finalTitle: string | null;
  announce: string;
}
export function buildView(input: BuildInput): ViewModel;
```

`BuildInput` is `{ studio: StudioState; env: StudioEnv; live: { mode: 'live' | 'sample-run'; frame: RunnerFrame; take: Take; trace: ChestSample[]; preview: PreviewFrame | null; validationHint: string | null; punch: { fromS: number; toS: number } | null } | null; play: { s: number; playing: boolean }; error: ErrorState | null; now: number }`.

- [ ] **Step 1: Error copy and its test.** `studio/errors.ts` exports `ERRORS: Record<TakeErrorKind, { title: string; hint: string; action: 'retry' | 'sample' }>`:

| Kind | Title | Hint | Action |
|---|---|---|---|
| no-key | No API key | Add PRESAGE_API_KEY to .env next to package.json, then restart. The sample take works without one. | sample |
| auth | The API key was rejected | Check the key in .env against your Presage developer account. | sample |
| credits | SmartSpectra credits are used up | The sample take still works. | sample |
| network | Could not reach Presage | The SDK checks the key online before each take. Check the connection, then try again. | retry |
| camera | Camera unavailable | Close other apps using it. In Windows Settings › Privacy & security › Camera, allow desktop apps. | retry |
| start-timeout | The camera did not start within 30 s | Sit so your face and chest are in view, then try again. | retry |
| sdk | The take stopped with an error | Try again. | retry |

  The `buildView` test (`test/ui/viewModel.test.ts`) asserts these cases:
  - **No takes, consent unasked:** `screen` is consent, `lamp.sign` is CAMERA OFF, `camera.on` is false, `camera.line` is "Nothing is reading you."
  - **Live take performing with the gate on `still` at 12.5 s:**
    - `lamp` is `{ sign: 'QUIET ON SET', lit: true, why: 'ON · Movement or talking' }`;
    - `liveLaneOnly` is true;
    - `kept.written` is `Math.floor(12.5 * 30)`;
    - `camera.title` is Camera on, with `camera.line` "Reading your chest";
    - `camera.preview` is null when no preview frame was passed.
  - **Live opening with validation 7:** `camera.line` is "Finding you", `camera.hint` is "Show more of your chest", and the lamp is not lit.
  - **Countdown:** `lamp.lit` is false even when the gate is closed. There is no red in the countdown.
  - **Sample run:**
    - `playbackTag` is true;
    - `camera.on` is false and `camera.title` is Camera off. The sample never claims the camera is on.
  - **Playback of a take whose frame has reason `still`:** `lamp.sign` is CAMERA OFF and `lit` is false. The lane shows the stretch instead.
  - **An error while a take was running:** `error.discarded` is true and `lamp.sign` is CAMERA OFF.
  - **Four takes:** `record.ok` is false.
  - **A pending undo:** `undo.label` is "Take 2 deleted".

  Write the test first, run it, and confirm it fails (module missing).

- [ ] **Step 2: Implement `buildView`** until the test passes. Map the gate reason through `reasonOf`: still → "Movement or talking", validation → the SDK hint text (bench `VALIDATION_TEXT`, moved to `studio/errors.ts` as `VALIDATION_HINT`), no-signal → "Signal lost". The announcer text changes only on phase changes, lamp on/off, take added or deleted, and errors. Run `npx vitest run test/ui`; expected PASS.

- [ ] **Step 3: Shell markup.** Port `design/v2/c/index.src.html` into `src/renderer/index.html`, keeping the CSP meta and the stylesheet links from Task 1. Changes from C:
  - **Window column:**
    - `aside.win` holds `#cam` (glyph, `#cam-title`, `#cam-line`), `canvas#preview` (160×90, mirrored, `aria-hidden`), `#sdk-hint` (machine voice, `textContent`), `figure#trace` (SVG path), `#cam-actions` (Stop button `#stop` with `<kbd>Esc</kbd>`, note "Turns itself off 34 s after SmartSpectra starts reading."), `section#consent`, `section#kept` (facts as a `dl`), `section#numbers` (the edit "What is kept"), and `table#log`.
    - Drop the per-state duplicated `.only` copies; views set text instead.
    - Add an `ⓘ` button `#consent-open` (aria-label "Camera and data: what happens") in the brand row.
    - Use the new shutter glyph: two hinged panels with a latch, not slats with a slash (design lens).
  - **The set:** `#scene-title`, `#timecode` (≥ 32 px, mono), the lamp `#lamp` (`.lamp-sign`, `.lamp-why`; `role="status"` is moved to the announcer), `#scene` (a static layer `svg.scene-bg` and an overlay `svg.scene-fx` from Task 10 step 5), `#tabs` (12 LED card tabs on the scene's left edge, `aria-hidden`; the wind value is in `#wind-val` with `role="meter"`), `#scene-say`, and `#playback-tag` ("PLAYBACK · not a live signal").
  - **Overlays:** `#cal-ring` (12 paper tabs around a circle, label `#cal-say` "Breathe in…" / "…and out"), `#slate` (count-in 3, 2, 1), `#final` (letterbox bars, title card `#final-title`, buttons Replay and Back to takes), `#error-tag` (kraft tag with title, hint, `<details>` holding the detail in mono, action button), `#undo` ("Take 2 deleted." + Undo button).
  - **Cue sheet:** `#cues` (three cue chips as buttons; selecting one sets the punch cue, `aria-pressed`), `#ruler`, `#lanes` (`ol`, one `li` per take: keycap button with the take number, `aria-pressed` when on air, slot letter A/B shown, label, notes line in the product voice, Delete button), `#punch` bracket, `#playhead`.
  - **Transport:** Play/Pause `#play` (Space), Record `#record` (R; when disabled, show `why` in `#record-why` linked with `aria-describedby`), Play the sample `#sample`, Punch-in `#punch-btn` (P, label "Punch-in on Sail fills · 4.0 to 8.0 s"), Keep `#keep` (the only green button), Delete all `#delete-all` (two-step: the first press changes it to "Press again to delete 3 takes" for 3 s).
  - **Announcer:** one visually hidden `#announcer` with `role="status" aria-live="polite"`.

- [ ] **Step 4: CSS.** Extend `styles/app.css` from C's `style.css` with:
  - the fixed 320 px column (Ruling 9);
  - `.liveLaneOnly` hiding other lanes;
  - **the lamp:** a paper box with a gel. Off: maroon gel at about 35% opacity with ink text; on: `--color-onset` with knocked-out `--color-onset-ink` text, plus a short bloom (opacity on a pseudo-element, 160 ms).
  - **the red wash:** `.set::after`, a radial gradient of `--color-onset` at 12% with `mix-blend-mode: multiply`, opacity 0 → 1 in 160 ms when `[data-lit]`.
  - **the scene edge:** a hatch (repeating-linear-gradient) when lit;
  - LED tabs (`transform: rotateX` → only `transform`/`opacity`);
  - the calibration ring, the slate, the letterbox, the kraft error tag;
  - `.sdk-text` with `overflow-wrap: anywhere` and `-webkit-line-clamp: 3`;
  - lit numbers in `#numbers` underlined as well as red;
  - lane gap frames drawn grey (no dashes, which belong to punch-in only);
  - `:focus-visible` inside the ink camera card uses `--color-on-ink`;
  - a reduced-motion block that removes bob, drift, flutter and the bell swing.

  Cap the lanes area (`max-height`, scroll) and give `.scene` a `min-height` of 180 px. Clamp cue chips to the track.

- [ ] **Step 5: Scene view.** `scene/sceneView.ts`, `class SceneView { constructor(root: HTMLElement); update(pose: ScenePose, dtS: number, reduced: boolean): void }`.
  - Port C's scene SVG from `design/v2/c/build.mjs` (the `@scene` block) as two constant strings:
    - static: sky, sun, hills, village, lighthouse, sea bands, dock, with the paper filters and grain;
    - overlay: buoy group `#buoy`, boat group `#boat` holding mast, `#sail` path, `#pennant`, and `#streaks` (9 paper strips).

    Only presentation attributes and classes; no `style=""`.
  - `update`:
    - springs the belly (`springStep`);
    - sets `#sail` `d` from `sailPath(belly)` scaled into the boat's group transform;
    - sets the `#boat` transform from `boatX` and `heelDeg`, `#pennant` rotate, and `#buoy` rotate from `bellDeg`;
    - shows the first `streaks` strips and moves them by `streakSpeed`;
    - sets `#streaks` opacity to 0 over 300 ms when the lamp is lit (class toggle);
    - sets the sea band `transform: translateY` from `chop`.
  - Under `reduced`: no drift, no bob, `bellDeg` 0. The sail and streak count still follow the wind.

- [ ] **Step 6: Views.** Each view takes `(root, vm)` and updates the DOM only when its slice of `vm` changed. Keep a last-written cache per element: a `setText(el, text)` helper in `ui/dom.ts` writes only on change.
  - `windowColumn.ts`: camera title and line, preview canvas (shown only when `camera.preview`), hint, trace SVG path (lo/hi computed once per trace update), kept facts, numbers (Take on air: the first 120 values in rows of 6 with lit values underlined, plus the line "Take 2: 600 wind values and the 1.0 s the light was on. In memory only."), and the log table. The column scrolls when needed.
  - `lamp.ts`: sign, why, and `data-lit` on `#lamp` and `.set`.
  - `cueSheet.ts`: lanes built with `document.createElement`; each lane's wind is an SVG path from `wind[]` up to `upToS`, with lit stretches as hatched rects from `stretches()`. Positions use `el.style.left = …%`. Playhead moves by `transform: translateX`.
  - `transport.ts`: buttons' disabled state plus the why text, the timecode, and the two-step delete-all.
  - `overlays.ts`: calibration ring (tabs fill by `phaseLeftMs`, label flips at 2 s), slate (3, 2, 1 from `phaseLeftMs`), final cut, error tag, undo bar.
  - `announcer.ts`: writes `vm.announce` when it changes, at most once a second.

- [ ] **Step 7: Controller.** Rewrite `src/renderer/app.ts` as the composition root. It keeps the bench's proven wiring (IPC subscriptions, `ensureAudio` on first gesture, Esc handling), plus:
  - `StudioState` via `reduce`;
  - one `TakeRunner` at a time, created for a live take, a sample run or a punch-in. A punch-in runner uses the on-air take's source; the sample uses `new SampleFeed(sample, 1500, 14_000)`. When the runner is done: a live or sample take is added as a new take; a punch-in becomes a new take via `applyPunch(base, insert, fromS, toS, nextId, label)`.
  - Stop, Esc, an error, `stopped` before done, or `startTake()` resolving false: discard the runner, call `stopTake()` for live, and keep nothing (spec §7).
  - Playback: a clock (`performance.now()` based, play/pause/seek by clicking the ruler) drives the on-air take with `windAt`. `AbMixer` plays both slots' winds; `onAir` switches at the playhead.
  - Final cut: plays the kept take from 0 with `Sfx` (bell via `bellDue`, water via `waterGain`).
  - Keys: `keyAction` on `keydown`. `target` is 'button' for `HTMLButtonElement`, 'field' for inputs, else 'other'. Call `preventDefault` on handled keys.
  - The rAF loop runs only while live, sampling, playing or in an overlay transition, and renders at no more than 30 Hz.
  - Insights: `onInsights(n)` → `runner.insights(n)`.
  - Focus:
    - after a delete, focus moves to the next lane's keycap or to Record;
    - after an error, focus moves to the error action;
    - after the final cut opens, focus moves to Replay;
    - after the consent card closes, focus moves to Record or Play the sample.

- [ ] **Step 8: Harness.** `preview/harness.ts` installs a stub `window.qos` that never starts a camera, then builds the `ViewModel` straight from `design/data/takes.json` for `?state=`:
  - `consent`, `consent-reopen`, `framing` (opening, validation 7, a still preview from a 160×90 grey frame), `calibrating` (1.5 s in), `countdown` (2 in), `take` (liveTake 12.5 s, lit "Movement or talking"), `lost` (liveTake at a no-signal frame, or synthetic reason 3);
  - `edit` (Take 1 and Take 2, B on air, playhead 6.0, cue sail), `punch` (punch-in window highlighted), `final`, `sample-run`;
  - `takes-4` (four lanes; Record disabled with why), `undo`;
  - `error-camera`, `error-no-key`, `error-sdk-long` (a 600-character detail), `error-mid-take`.

  `?still=1` freezes the clock. `preview.html` is `index.html` plus `<script src="preview.js">` instead of `renderer.js`. `build.mjs` builds `src/renderer/preview/harness.ts` → `dist/preview.js` and writes `dist/preview.html`. `main.ts` never loads it.

- [ ] **Step 9: Run the gates.**

```bash
npm test && npm run typecheck && npm run build
node scripts/design-check.mjs dist/preview.html --states consent,consent-reopen,framing,calibrating,countdown,take,lost,edit,punch,final,sample-run,takes-4,undo,error-camera,error-no-key,error-sdk-long,error-mid-take --sizes 1280x800,1024x700
```

  Expected: all tests green, typecheck clean, `DESIGN-CHECK: PASS` for all 34 shots. Fix every failure in the code, never in the checker.

- [ ] **Step 10: Look at every shot and read every word.** Shots are in `dist/shots/`. Check:
  - no orphan words in headings or lane labels;
  - the scene title does not wrap to 3 lines at 1024;
  - no dashed line except punch-in;
  - the lamp reads as a lamp;
  - only one green button visible;
  - no camera-on claim in `sample-run`;
  - the wind under a red hatch is flat.

  Fix, re-run Step 9, then commit:

```bash
git add -A src/renderer scripts/build.mjs test/ui
git commit -m "ui: the open window: view model, views, controller and design harness"
```

---

### Task 11: Verify in the real app, and the three lenses again

- [ ] **Step 1: The real Electron app on the sample route.** `npm run build`. Then start Electron with `--remote-debugging-port=9223` (as in Plan 1's CDP checks), drive it over CDP, and record the PID to stop it afterwards:
  1. Decline consent.
  2. Play the sample. Check the calibration ring, the slate, the scene and the wind.
  3. After the take, press A and B during playback.
  4. Choose Sail fills, then Punch-in. Check that the new take is added.
  5. Keep. Check that the final cut plays and the bell fires at 12 s (log `bellDue` hits).
  6. Delete, then Undo.
  7. Capture shots with `QOS_SNAPSHOT` and through CDP.

  Expected: no console errors, and each step's screen matches its harness state. Stop only the PID you started.
- [ ] **Step 2: Frame cost.** During the sample take, record a 10 s performance trace over CDP. Expected: frame work ≤ 8 ms at the 75th percentile, no long task > 50 ms, and layout only on state changes. If the paper filters on the overlay cost more, move them to the static layer (Ruling 3).
- [ ] **Step 3: Three lenses, fresh.** Dispatch three fresh reviewers in parallel (spec, hardening, design), as on 19/12. Give them the harness shots, the real-app shots and the code. Fix the blocking findings in one round, each with a test or a harness state that shows it. Log the rest as deferred.
- [ ] **Step 4: One live take with the owner.** Ask the owner before spending a credit. They sit in front of the camera:
  - record one take, saying one sentence mid-scene;
  - punch in once;
  - keep a take.

  Expected:
  - "Finding you" → ring → slate → scene;
  - the lamp lights with "Movement or talking";
  - CAMERA OFF at the end;
  - the insights count is 0.
- [ ] **Step 5: Commit.** Commit the fixes and the shots in `design/v2/build-shots/`.

### Task 12: Registry row, plan notes, memory

- [ ] **Step 1: Add the registry row.** Add this project's row to `E:/1Hackathon2026/design-playbook/registry.md`, read from the shipped code:
  - ground: paper `#f8f5ea`;
  - accent: harbour green `#1f6b4b`;
  - type: Urbanist / Geist Mono;
  - radii: 24/14/12/pill;
  - hero: the open window, two columns;
  - effect: cut-paper scene;
  - moments: lamp wash, calibration ring, slate;
  - metaphor: the open window;
  - signature: exhale fills the sail.

  Commit in the playbook repo. Do not push; ask the owner.
- [ ] **Step 2: Append "After execution" to this plan,** with the rulings and the deferred minors.
- [ ] **Step 3: Use superpowers:finishing-a-development-branch.**

---

## After execution (2026-12-20)

Tasks 1–11 done on `feat/plan2-design` (`63cb98e..fe206c0` for Task 11). Tests: 158 passed (25 files). design-check PASS, 18 states at 1280×800 and 1024×700. One real-app sample drive: p95 frame 2.08 ms, 0 long tasks. One live take on the real SDK: calibrated from breath, 598 of 600 values, insights 0, camera off after. Registry row added to design-playbook (`8a17979`, `abe7278`, not pushed).

### Rulings

- Task 2: Ruling: the bench (src/renderer/app.ts) also calls recorder.write; updated to reasonOf(f.gate) so it keeps working until Task 10 replaces it — brief listed only make-takes.ts — cost if wrong: none, the file is rewritten in Task 10.
- Task 8: Ruling: AbMixer also has dispose() (stops both voices) — the brief lists set/onAir/silence only, but the controller must release audio nodes when the final cut closes — cost if wrong: one unused method.
- Task 9: Ruling: added a runner test for Review Focus 2 (stopped during calibration/countdown → never done, nothing written). It passed on first run because the runner only writes while performing; it pins the behaviour rather than drives it — cost if wrong: none.
- Task 10: Ruling: scene as six stacked SVG layers (back, buoy, mid, boat, front, streaks) instead of two — the boat sits between sea bands, so it needs its own layer to bob and heel — cost if wrong: a little more DOM, no behaviour change.
- Task 10: Ruling: SceneView.update takes an extra `lit` argument (freezes the streaks while the light is on) — the pose alone cannot say why the wind is zero — cost if wrong: one parameter.
- Task 10: Ruling: the sail is drawn at sqrt(belly) — linear belly read as "no wind" on video at typical 0.1–0.3 winds — cost if wrong: the sail looks fuller than the number; the meter still shows the number.
- Task 10: Ruling: buildView derives the validation hint from frame.gate.validation; no separate validationHint input — one source for the code — cost if wrong: none.
- Task 10: Ruling: in a sample run the lamp can light (same pipeline, labelled PLAYBACK · not a live signal) — spec says the sample runs through the same pipeline — cost if wrong: a viewer may think the camera is on; the camera card and tag say it is off.
- Task 10: Ruling: Record and Play the sample live in the camera card when it is off (as C's edit state), not in the transport, so the transport fits at 1024 — cost if wrong: one more place to look for Record.
- Task 10: Ruling: ViewModel carries extra fields (consent, sceneTag, sceneSay, numbers, log, ab, onAirLabel, kept.total; LaneView.fromS) — the views draw only from the model — cost if wrong: a wider interface.
- Task 10: Ruling: the boat sits at pose boatX × W, starting at the dock (x 200) — checked in the shots — cost if wrong: re-tune one constant.
- Task 10: Ruling: design-check injects axe with CDP evaluate instead of an inline script tag — the app's CSP (script-src 'self') refuses inline scripts, and bypassing CSP would hide our own CSP faults; no check was loosened — cost if wrong: none.
- Task 10: Ruling: a punch-in counts kept frames against its own window ("45 of 120"), and a lost signal says "Looking for your chest again" — both found while reading the shots; tests added — cost if wrong: copy only.
- Task 10: Ruling: the scene tag reads "Take N on air" when paused and "Playing Take N" only while the clock runs; it hides under the scene words and the error tag — found in the shots; test added — cost if wrong: copy only.
- Task 10: Ruling: the unlit lamp is a dark gel (light letters on dark red-brown) rather than a pale pink box — the pale box read as "on" next to the lit red — cost if wrong: re-tune two colours.
- Task 11: Ruling: after a take ends, focus goes to Play (not the new lane's keycap) — Space on a focused keycap means "select", so Space did nothing audible after a take; the plan's focus list is silent on this case — cost if wrong: one focus target.
- Task 11: Ruling: the window column must never scroll either; design-check now fails on .win overflow (a stricter check, nothing loosened); the number window is flex and shrinks to two rows, lanes drop to 44 px at four takes, the reopened consent closes from its title row — found in the real app (Windows draws a classic scrollbar the headless shots hid) — cost if wrong: a smaller number window.
- Task 11: Ruling: harness state 18 `declined-takes` added (camera declined, two takes) — the real-app run reached it and the harness had no state for it — cost if wrong: one more shot pair.
- Task 11: Ruling: drive-sample.mjs writes its CDP trace to the OS temp dir and deletes it, and shoots JPEG — a trace is ~45 MB and PNG shots 18 MB — cost if wrong: lower-fidelity shots in the repo.
- Task 11: Ruling: a stale `stopped` from the previous SDK session no longer discards a new take — LiveLink (renderer) ignores statuses until the take's own `opening`; TakeSession bumps a generation on stop() so a start waiting on teardown gives up; a start that opens after its take was dropped is stopped — tests: liveLink.test.ts (4), takeSession "a stop while a start waits…" — cost if wrong: a take could wait for a status that never comes (still bounded by the 30 s start timeout).
- Task 11: Ruling: the (i) consent card is disabled during a run, and Decline during a live run turns the camera off first — vm.infoAllowed test — cost if wrong: none.
- Task 11: Ruling: starting a run clears a pending undo (reducer `run-start`); Record/Sample refused on the final cut; the final cut ignores select/slot/delete/delete-all/undo — studio tests — cost if wrong: an undo lost when a take starts within 5 s of a delete.
- Task 11: Ruling: Delete all needs a second press 600 ms–3 s after the first (deleteAllStep), and click.detail>1 is ignored — studio test — cost if wrong: a slow user presses three times.
- Task 11: Ruling: held Enter/Space on a focused button no longer re-clicks (capture-phase preventDefault on e.repeat) — no unit test (DOM controller); checked by reading — cost if wrong: a held key repeats Record/Stop.
- Task 11: Ruling: the controller was not split into a class (spec-lens #8); the timing rules it lacked tests for now live in LiveLink and the reducer, both tested — cost if wrong: remaining app.ts glue is covered only by the real-app drive.
- Task 11: Ruling: SDK error text is redacted of the API key (keys ≥ 8 chars) before reaching the renderer — takeSession test — cost if wrong: none.
- Task 11: Ruling: announcer flushes a held message on a timer — announcer.test.ts — cost if wrong: none.
- Task 11: Ruling: copy — consent now states takes stop before 35 s ahead of the SDK's LLM insights and any insight shows only as a count (spec §6); "on air" → "cued"; Live take tag only while performing; punch lane "Take N" + sub "punch a–b s"; sdk hint no longer repeats Try again; "Sample so far"; trace caption drops "Only this is used"; lane notes drop calibration (it has a log column); the preview hides once the scene starts (Ruling 4) — viewModel tests.
- Task 11: Ruling: the lamp keeps "CAMERA OFF" when off (spec §3, video plan); its caption is now "Lights on movement or talk"; on-but-dark is a neutral ink gel, red only when lit — cost if wrong: the design lens wanted QUIET ON SET always.
- Task 11: Ruling: the lit state is the lamp plus a clean 3 px red ring on the scene; the hatched border and the pink wash over the set are gone.
- Task 11: Ruling: green only on the primary action — A/B knob, slot chips and the Kept badge are ink.
- Task 11: Ruling: the wind meter is a bar only (no 0.00–1.20 number: it read as a strength reading); role=meter moved to the bar with a valuetext "scene wind N%".
- Task 11: Ruling: header — scene title nowrap at ≥1101 px, timecode 1.75rem, Wind label stays at 1024; cue times shortened ("6 s", "17–20 s").
- Task 11: Ruling: the number window is sized in whole rows by a ResizeObserver (2–8 rows, hidden under 2), clipped at the content box; consent heading nowrap with a keycap-only Close (aria-label Close); terms and camera line use text-wrap: pretty; the PLAYBACK fine print hides on consent at ≤1100 px so the column fits.
- Task 11: Ruling: the error tag sits bottom-left over the sea (max 26rem); the playback tag hides while an error shows and sits above the final-cut letterbox; scene art is cropped from the top (xMidYMax slice); scene min-height 220 px; the trace draws from the left edge and waits for 1 s of data.

### Deferred

- Task 11: deferred: punch-in adds a take rather than replacing the segment in place (spec §3.4) — counts toward the 4-take limit.
- Task 11: deferred: the opening scene is still in idle (spec §3.1 says it plays silently).
- Task 11: deferred: guardQuit has no upper bound if SDK destroy() hangs.
- Task 11: deferred: AudioContext never suspends when idle.
- Task 11: deferred: dev tooling in dist/ (preview.html, QOS_SNAPSHOT hook, no senderFrame check on IPC).
- Task 11: deferred: frames before the first recorder write of a window are ok, not gap.
- Task 11: deferred: final-cut craft (dim unkept lanes), first take lands in B with A empty, undo pill wraps at 1024, stock calibration ring, pixel silhouette preview, (i) below the wordmark baseline.
- Task 11: deferred: focus after a keycap rebuild and after undo expiry.
- Task 11: minor (deferred): after a take is kept, the transport still reads "Keep Take 1" next to the lane's Kept badge; could read "Final cut" instead.

### Final review

- Final review: fresh reviewer (opus), range 5b82eb5..01a4f34 — merge after fixes; 0 critical, 1 important, 5 minor.
- Final: fixed preview mirrored twice (main + CSS scaleX(-1)) — previewMirror.test.ts RED→GREEN, suite 160/160
- Final: Ruling: re-graded minor 2 (SDK error status sent only after teardown) to Important — during teardown the screen shows a live, lit take, and a take ending in that window is kept with a dead tail, breaking Review Focus 5 — cost if wrong: one small reorder.
- Final: fixed SDK error reported after teardown — "reports an SDK error at once, before the slow teardown finishes" RED→GREEN, suite 160/160
- Final: minor (deferred): a second Record during teardown after R, Esc can return false silently (takeSession `|| this.starting` guard).
- Final: minor (deferred): focus can land on a hidden button when kick() is a no-op mid-loop (R during playback).
- Final: minor (deferred): err-action "Try again" can start a take behind the reopened consent card (canRecord ignores screen 'consent').
- Final: minor (deferred): at four takes focusLaneOrRecord falls back to the disabled Sample button; focus drops to body.
- Final: minor (deferred): after a take is kept the transport still reads "Keep Take N" beside the Kept badge.
- Final: Ruling: declined-to-judge items (1024 fit with every overlay at once, real teardown time, "video stays here" SDK claim, silent discard at the 34 s cap, useContentSize floor, insight timing) — design-check and the live take cover the first; the others rest on the measured SDK behaviour already in memory; none changes what a user gets in a normal take — cost if wrong: one of them shows in the video run, where it would be caught.
