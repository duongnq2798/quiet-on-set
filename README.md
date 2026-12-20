# Quiet on Set

**A foley room where your breath is the wind.** Sit in front of the laptop camera and breathe out quietly. The Presage SmartSpectra SDK reads your chest, and the app turns each exhale into wind for a 20-second paper-boat scene. Record up to four takes, compare two of them A/B, punch in over one cue, and keep the one you like.

An entry for the [DEV Presage SmartSpectra SDK Challenge](https://dev.to/challenges/presage-2026-12-09), in the Game / Interactive category. It is a desktop app built with Electron and TypeScript.

![A real take on the SmartSpectra SDK: the lane shows four exhales filling the sail, then hatched stretches where the light came on](design/v2/build-shots/live-take.png)

*A real take from 20 December 2026. The lane under the cues is the wind that was kept. Hatched stretches are where the on-air light came on: the camera lost framing, the signal dropped, or the performer moved or talked. No wind is written while the light is on.*

## How a take works

1. **Record** (or press `R`). The camera turns on and the SDK looks for your face and chest. A small mirrored preview and the SDK's own hint ("Move closer", "Center your face") help you frame yourself.
2. **Calibration, 4 s.** Breathe normally. The app learns which way your chest trace moves when you exhale, and how big your breaths are. If it can't tell, it falls back to a default, and the take log says so.
3. **Count-in, 3 s**, then the slate.
4. **The scene, 20 s.** Exhale to fill the sail. Three cues are marked on the cue sheet: *Sail fills* at 6 s, *Buoy bell* at 12 s, *Water settles* from 17 to 20 s.
5. **The camera turns off.** The take becomes a lane of wind under the cues. Play it back (`Space`), put it in slot A or B to compare, punch in over one cue window (`P`), or keep it for the final cut.

## How breath becomes wind

The SDK sends the upper chest trace (`CHEST_BREATHING`) at about 30 samples a second. No other metric is requested.

- **Signal.** The app removes a slow baseline from the trace, smooths it lightly, and takes its slope.
- **Wind.** Only the exhale direction makes wind. The slope is divided by your calibrated breath size and clipped to 0–1.2, with a small floor so stillness reads as zero. Wind rises quickly and falls more slowly.
- **The on-air light (the gate).** Shoulders and speech move the chest far more than breathing does. The spike measured shoulder rolls at up to 2.6× a breath, and speech at 6.5× quiet breathing (`spike/RESULTS.md`). So the light comes on, and no wind is written, when:
  - the SDK's validation code is not OK (framing, lighting, too much motion);
  - no sample has arrived for 300 ms (signal lost);
  - the slope jumps past three times your calibrated breath size (with a fixed minimum) twice in a row (movement or talking).

  After a hold, wind stays off for another 1.5 s so the jolt of sitting back is not read as breath. Every lit stretch, and the reason for it, is written into the take's notes.

## Run it

Tested on Windows 10 x64 (Intel i5, integrated camera) with Node 24.12. The SmartSpectra Node SDK 3.5.0 also ships builds for macOS on Apple Silicon and Linux x64/ARM64, but this app has not been tried there.

```sh
git clone <this repo>
cd <the cloned folder>
npm install
```

`npm install` downloads the SDK's native binaries for every platform, about 350 MB. If Electron fails to start afterwards, run `node node_modules/electron/install.js`.

Then add your SmartSpectra API key. Get one at [physiology.presagetech.com](https://physiology.presagetech.com). Put it in a file named `.env` in the project folder:

```
PRESAGE_API_KEY=your-key-here
```

`.env` is git-ignored. Then:

```sh
npm start
```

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
| `docs/superpowers/` | Design spec and implementation plans, including every decision made while building |
| `design/` | Design brief, the three concepts, the scorecard and screenshots of the real app |

The app's Content Security Policy allows no inline scripts or styles and no network access from the page (`connect-src 'none'`).

## License

MIT, see [LICENSE](LICENSE). The fonts Urbanist and Geist Mono are under the SIL Open Font License 1.1, and their licence files ship with the build.
