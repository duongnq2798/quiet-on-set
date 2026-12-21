# Quiet on Set

**A foley room where your breath is the wind.**

In film, a *foley artist* makes sounds by performing them: footsteps on gravel, a door, the wind. Quiet on Set lets you perform the wind with your breath. You sit in front of the laptop camera and breathe out slowly. The camera watches your chest rise and fall, and every exhale fills the sail of a paper boat and blows through the speakers. The microphone is never used: the camera alone does it, through the Presage SmartSpectra SDK.

Then you work like a small recording studio. You record a few takes, compare two of them, re-record one moment, and keep the best one.

An entry for the [DEV Presage SmartSpectra SDK Challenge](https://dev.to/challenges/presage-2026-12-09), in the Game / Interactive category. It is a desktop app built with Electron and TypeScript.

![A real take on the SmartSpectra SDK: the lane shows four exhales filling the sail, then hatched stretches where the light came on](design/v2/build-shots/live-take.png)

*A real take from 20 December 2026. The lane under the cues is the wind that was kept. Hatched stretches are where the on-air light came on: the camera lost framing, the signal dropped, or the performer moved or talked. No wind is written while the light is on.*

## The idea in seven words

These are the studio words the app uses. Each one is a real thing on the screen.

| Word | What it means here |
|---|---|
| **Scene** | A 20-second paper-boat shot. It needs wind at the right moments. |
| **Cue** | A marked moment in the scene: *Sail fills* at 6 s, *Buoy bell* at 12 s, *Water settles* from 17 to 20 s. |
| **Take** | One performance of the whole scene with your breath. You can keep up to four. Each one is saved as a lane of wind under the cue sheet. |
| **On-air light** | The app's honesty rule. Talking, shifting in the chair or leaving the frame moves your chest far more than breathing does. When that happens the light comes on, and no wind is written until it goes off. Only real breath becomes wind. |
| **A/B** | Put two takes in slots A and B and switch between them while the scene plays, to hear which is better. |
| **Punch-in** | Re-record one cue only. The camera reads you again for that cue's window, 2 s either side, and the result is saved as a new take. |
| **Final cut** | The take you keep. It plays back with the cue sounds, and its log says how it was made. |

## How a take works

![A take: finding you, 4 s of calibration, a 3 s count-in and the 20 s scene with its three cues; then the camera turns off and the take becomes a lane you can compare, punch in and keep](docs/diagrams/take.png)

1. **Record** (or press `R`). The camera turns on and the SDK looks for your face and chest. A small mirrored preview and the SDK's own hint ("Move closer", "Center your face") help you frame yourself. This search is not charged.
2. **Calibration, 4 s.** Breathe normally. The app learns which way your chest trace moves when you exhale, and how big your breaths are. If it can't tell, it falls back to a default, and the take log says so.
3. **Count-in, 3 s**, then the slate.
4. **The scene, 20 s.** Exhale to fill the sail and hit the cues.
5. **The camera turns off.** The take becomes a lane of wind under the cues. Play it back (`Space`), put it in slot A or B to compare, punch in over one cue window (`P`), or keep it for the final cut. Press `Esc` at any time to stop: the camera turns off and nothing of that take is kept.

## How breath becomes wind

![Five steps: you breathe out, the SDK sees your chest move, the app cleans the trace, the on-air light checks it is really breath, and the wind fills the sail; when the light is on, no wind is written](docs/diagrams/breath-to-wind.png)

In more detail: the SDK sends the upper chest trace (`CHEST_BREATHING`) at about 30 samples a second. No other metric is requested.

- **Signal.** The app removes a slow baseline from the trace, smooths it lightly, and takes its slope.
- **Wind.** Only the exhale direction makes wind. The slope is divided by your calibrated breath size and clipped to 0–1.2, with a small floor so stillness reads as zero. Wind rises quickly and falls more slowly.
- **The on-air light (the gate).** Shoulders and speech move the chest far more than breathing does. The spike measured shoulder rolls at up to 2.6× a breath, and speech at 6.5× quiet breathing (`spike/RESULTS.md`). So the light comes on, and no wind is written, when:
  - the SDK's validation code is not OK (framing, lighting, too much motion);
  - no sample has arrived for 300 ms (signal lost);
  - the slope jumps past three times your calibrated breath size (with a fixed minimum) twice in a row (movement or talking).

  After a hold, wind stays off for another 1.5 s so the jolt of sitting back is not read as breath. Every lit stretch, and the reason for it, is written into the take's notes.

## What runs where

![The camera feeds the SmartSpectra SDK inside the Electron main process; the sandboxed page gets only the chest trace and a small framing preview, and turns the trace into wind, sound and in-memory takes; only the SDK talks to Presage, to check the key and meter credits](docs/diagrams/architecture.png)

The app has two halves, and the wall between them is on purpose.

- **The main process** (`src/main/`) holds the API key and runs the SmartSpectra SDK. Each take is its own SDK session, and it stops itself after 34 s of reading. It passes on only the chest trace, the SDK's framing hints, and a small preview for the first 7 s.
- **The page** (`src/renderer/`) is sandboxed and has no network access. It turns the trace into wind, draws the scene, plays the sound and keeps the takes in memory.
- **Only the SDK talks to Presage**, to check the key and meter credits. The SDK can also send automatic "LLM insights"; the app ends every take before the first one is due, and only counts any that arrive.

The diagrams are HTML files in `docs/diagrams/`. `npm run diagrams` turns them back into the PNGs above.

## Run it

You need [Node.js](https://nodejs.org) 24 and [Git](https://git-scm.com). Tested on Windows 10 x64 (Intel i5, integrated camera) with Node 24.12. The SmartSpectra Node SDK 3.5.0 also ships builds for macOS on Apple Silicon and Linux x64/ARM64, but this app has not been tried there.

### 1. Install and open the app

Copy the whole block into a terminal (PowerShell, Command Prompt, Terminal on macOS, or bash) and press Enter:

```sh
git clone https://github.com/duongnq2798/quiet-on-set.git
cd quiet-on-set
npm install
npm start
```

`npm install` downloads the SDK's native files for every platform, about 350 MB, so it takes a few minutes. When the app opens without a key, choose *No, play the sample* on the first screen: you can try the whole studio with a real recorded breath (see below).

### 2. Use your own camera

This needs a SmartSpectra API key. Get one at [physiology.presagetech.com](https://physiology.presagetech.com). Then, in the same terminal, inside the `quiet-on-set` folder, run this with `YOUR_KEY` replaced by your key:

```sh
node -e "require('fs').writeFileSync('.env', 'PRESAGE_API_KEY=YOUR_KEY\n')"
npm start
```

The first line writes the key into a file named `.env` in the project folder. It is the same in every terminal. `.env` is git-ignored, so the key never ends up in a commit.

**Electron does not start?** Run `node node_modules/electron/install.js`, then `npm start` again.

**No key or no camera?** On the first screen, choose *No, play the sample*. The sample is a real chest trace recorded with the SDK on 19 December 2026. It runs through exactly the same pipeline as a live take and is labelled **PLAYBACK · not a live signal** the whole time. You can also play it later from the camera card.

**Windows camera access.** If the app reports no camera, turn on *Settings → Privacy → Camera → Allow desktop apps to access your camera*.

**Cost.** A live take runs the SDK for at most 34 s. On the plan used to build this, 1 credit covers 30 s of measurement, so a take costs about one credit. Calibration and the count-in are part of that time. The SDK charges nothing while it is still looking for your face.

### Keys

| Key | Action |
|---|---|
| `R` | Record a take |
| `Esc` | Stop: the camera turns off and nothing of that take is kept |
| `Space` | Play or pause |
| `A` / `B` | Choose which slot plays |
| `1`–`4` | Select a take |
| `P` | Punch in over the selected cue |

Keys with Ctrl, Alt or Cmd, and auto-repeat from a held key, do nothing.

## Consent and data handling

The first screen asks before the camera ever opens. The same terms can be reopened from the (i) button. Everything below is what the code does, not a policy wish.

| What | Where it goes | Kept? |
|---|---|---|
| Camera video | Read by the SmartSpectra SDK on this computer. Presage's SDK privacy policy says camera images and video are processed on the device and not sent to Presage. The app never records video and never opens the microphone. | No |
| Camera preview | 160-pixel frames shown while the SDK is opening and for the first 7 s of reading, so you can frame yourself. Drawn to the screen only. | No |
| Chest trace | Arrives from the SDK in the app's main process and becomes wind. | Only the result is kept: 600 wind values per take, where the light was on, and the take log. |
| Takes | In memory only. Nothing is written to disk, local storage or a server. Closing the app deletes them, and so does *Delete all takes*. | Until you close the app |
| API key | Read from `.env` by the main process, then removed from the process environment. The renderer only learns *whether* a key exists. SDK error text is scrubbed of the key before it is shown. | — |

**When the camera is on.** Record turns it on. It turns itself off 34 s after the SDK starts reading, or 30 s after Record if the SDK never starts. Stop or `Esc` turns it off at once. The on-air lamp reads **CAMERA OFF** whenever it is off.

**Network.** The SDK keeps a connection to Presage's API (`cont-api.physiology.presagetech.com:443`) to check the key and meter credits. Telemetry is switched off (`enableTelemetry: false`). In our network watch, the SDK also opened short connections to CloudFront servers on port 80 during the first minute. We could not find out what they are for, so the consent screen says so.

**LLM insights.** SDK 3.5.0 can send a rolling window of derived measurements to Presage to produce an automatic "vitals check-in". Turning telemetry off does not stop it, and there is no option to disable it. We measured when it fires: the first one came about 41 s after the SDK started reading, and three separate sessions of about 37 s produced none. So every take is its own SDK session, stopped before 35 s of reading, and only the chest trace is requested. If an insight ever arrives anyway, the app counts it and shows the count in the take log. Its text is never read or displayed. Across all our takes the count has been 0.

**Not a medical device.** The app does not measure, estimate or judge health. It uses the shape of your chest movement as a performance control, the way a mixing desk uses a fader.

## Limits

- Tested by one person on one laptop, in a lit room, with SDK 3.5.0.
- Only the upper chest trace is used. With a laptop camera framing head and chest, the SDK never produced the lower (abdominal) trace.
- The SDK only starts reading once it can see your shoulders and upper chest. If the screen is tilted back, it can sit at "chest not visible" indefinitely. Tilt the screen toward you.
- Movement and speech still beat breath. The gate stops them from becoming wind, but a take with a lot of movement keeps little wind.
- A punch-in is saved as a new take built from the base take plus the new cue window. It does not overwrite the base take, and it counts toward the four-take limit.

## Tests

```sh
npm test          # 160 unit tests (vitest): signal, gate, calibration, wind, takes, studio reducer, SDK session lifecycle, view model
npm run typecheck
```

`scripts/design-check.mjs` renders 18 screen states of the built preview harness (`dist/preview.html`) at 1280×800 and 1024×700. For each one it checks for overflow, clipped text and elements outside the window, runs axe-core (WCAG AA) and saves a screenshot. `scripts/drive-sample.mjs` drives the real Electron app through a sample take over the Chrome DevTools protocol and records frame timings. The last run had a p95 frame time of 2.08 ms and no long tasks.

## Repository

| Path | What |
|---|---|
| `src/main/` | Electron main process: SDK session per take (`takeSession.ts`), key loading, camera preview downscale |
| `src/preload/` | The narrow `window.qos` bridge (context isolation and sandbox on) |
| `src/renderer/breath/` | Signal, calibration, gate and wind mapping |
| `src/renderer/take/` | Take runner, recorder, punch-in, sample feed |
| `src/renderer/studio/` | Takes, A/B slots, final cut, undo: a pure reducer |
| `src/renderer/scene/`, `audio/`, `ui/` | Cut-paper scene, wind and cue sounds (Web Audio), views |
| `assets/sample-take.json` | The bundled sample: a real SDK chest trace, numbers only |
| `spike/` | The signal spike that decided the design (`RESULTS.md`, in Vietnamese) |
| `docs/diagrams/` | The three README diagrams as HTML, and their PNGs (`npm run diagrams`) |
| `docs/superpowers/` | Design spec and implementation plans, including every decision made while building |
| `design/` | Design brief, the three concepts, the scorecard and screenshots of the real app |

The app's Content Security Policy allows no inline scripts or styles and no network access from the page (`connect-src 'none'`).

## License

MIT, see [LICENSE](LICENSE). The fonts Urbanist and Geist Mono are under the SIL Open Font License 1.1, and their licence files ship with the build.
