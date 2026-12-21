---
title: "Quiet on Set: a foley room where your breath is the wind"
published: true
tags: devchallenge, presagechallenge, electron, typescript
cover_image: https://raw.githubusercontent.com/duongnq2798/quiet-on-set/main/design/v2/build-shots/live-take.png
---

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09)*

## What I Built

In film, a *foley artist* performs sounds instead of recording them: footsteps on gravel, a creaking door, the wind. **Quiet on Set** lets you perform the wind with your breath.

You sit in front of a laptop camera and breathe out slowly. The Presage SmartSpectra SDK reads your chest rising and falling, and every exhale fills the sail of a paper boat and blows through the speakers. The microphone is never used. The camera alone does it.

Then you work like a small recording studio:

- **Take.** One 20-second performance of a paper-boat scene with three cues: *Sail fills* at 6 s, *Buoy bell* at 12 s, *Water settles* from 17 to 20 s. Up to four takes, each kept as a lane of wind under the cue sheet.
- **On-air light.** The honesty rule. Talking, shifting in the chair or leaving the frame moves the chest far more than breathing does, so the light comes on and no wind is written until it goes off. Only real breath becomes wind.
- **A/B.** Put two takes in slots A and B and switch between them while the scene plays.
- **Punch-in.** Re-record one cue only. The camera reads you again for that cue's window, 2 s either side, and the result becomes a new take.
- **Final cut.** Keep one take. It plays back with the cue sounds, and its take log says how it was made.

It is a desktop app built with Electron and TypeScript, in the **Game / Interactive** category.

## Demo

{% embed https://youtu.be/u0yxt2cXl2s %}

The video is live SmartSpectra signal, not the bundled sample. It shows the consent screen, framing and calibration, two takes, A/B switching, a punch-in over the buoy bell, deleting a take, and the final cut. The two shots where the on-air light comes on (lens covered, then talking) come from an earlier session and are labelled as such.

## Code

{% github duongnq2798/quiet-on-set %}

Copy, paste, run:

```sh
git clone https://github.com/duongnq2798/quiet-on-set.git
cd quiet-on-set
npm install
npm start
```

With no API key the app still opens: choose *No, play the sample* and the whole studio runs on a real chest trace recorded with the SDK, labelled **PLAYBACK · not a live signal** the whole time. To use your camera, add a key with one line (same in every terminal):

```sh
node -e "require('fs').writeFileSync('.env', 'PRESAGE_API_KEY=YOUR_KEY\n')"
npm start
```

Tested on Windows 10 x64 with Node 24.12 and SDK 3.5.0. 160 unit tests cover the signal, the gate, calibration, wind, takes, the studio reducer and the SDK session lifecycle.

## How It Responds to Human Signals

![One take: finding you, 4 s of calibration, a 3 s count-in and the 20 s scene; then the take becomes a lane you can compare, punch in and keep](https://raw.githubusercontent.com/duongnq2798/quiet-on-set/main/docs/diagrams/take.png)

**The one signal.** The app asks the SDK for a single metric, the upper chest trace (`CHEST_BREATHING`), at about 30 samples a second. Before building anything I ran a 4-minute signal spike on this laptop. The median delay from a sample's timestamp to the app receiving it was 10 ms, and the trace followed the right direction in 28 of 33 half-breaths. It never produced the lower (abdominal) trace with a laptop camera, so the app does not use it.

![Five steps: you breathe out, the SDK sees your chest move, the app cleans the trace, the on-air light checks it is really breath, and the wind fills the sail](https://raw.githubusercontent.com/duongnq2798/quiet-on-set/main/docs/diagrams/breath-to-wind.png)

**From chest to wind.**

1. **Calibration (4 s).** You breathe normally. The app learns which way your trace moves when you exhale and how big your breaths are. If it can't tell, it falls back to a default and the take log says so.
2. **Signal.** A slow baseline is removed, the trace is lightly smoothed, and its slope becomes breath speed.
3. **Wind.** Only the exhale direction makes wind. The slope is divided by your breath size and clipped to 0–1.2. Wind rises quickly and falls slowly, so it feels like air, not a meter.

**The on-air light, and why it exists.** The spike measured what breaks this. A shoulder roll moved the chest up to 2.6× a breath, and reading aloud moved it 6.5× more than quiet breathing. One sentence would blow a gale. So the light comes on, and no wind is written, when:

- the SDK's validation status is not OK (framing, lighting, too much motion);
- no sample has arrived for 300 ms (signal lost);
- the slope jumps past three times your breath size twice in a row (movement or talking).

After the light goes off, wind waits 1.5 s more, because the jolt of sitting back is not breath. Every lit stretch and its reason goes into the take log, and the lane shows it hatched. That is what makes it a game you can practise: a clean take is one where you stayed still and breathed.

**Limits.** Tested by one person on one laptop, in a lit room. The SDK only starts reading once it sees your shoulders and upper chest, so a screen tilted back can sit at "chest not visible". Movement and speech still beat breath: the gate stops them becoming wind, but a restless take keeps little wind.

## Prize Categories

**Best Game or Interactive Experience.** The breath signal is the only controller. Each exhale changes the scene on screen as it happens (the wind meter, the sail, the sound), the on-air light reacts to movement and talking within a fraction of a second, and the studio loop (takes, A/B, punch-in, final cut) turns it into something you play and replay to get better.

What makes it fun is the stillness. The game asks you to do almost nothing, and that turns out to be hard: you hold your shoulders, breathe out slowly at 6 s to fill the sail, and catch yourself before you laugh. The lane shows every take honestly, so you can see the moment you moved, punch in over just that cue, and beat it.

## Consent and Data Handling

![The camera feeds the SDK inside the Electron main process; the sandboxed page gets only the chest trace and a small framing preview; only the SDK talks to Presage](https://raw.githubusercontent.com/duongnq2798/quiet-on-set/main/docs/diagrams/architecture.png)

**When the app asks.** The first screen asks before the camera ever opens, and the same terms can be reopened from the (i) button. *No, play the sample* never touches the camera.

**When the camera is on.** Only during a take. Record turns it on. It turns itself off 34 s after the SDK starts reading, or 30 s after Record if the SDK never starts. Stop or `Esc` turns it off at once. The on-air lamp reads **CAMERA OFF** whenever it is off.

| What | Where it goes | Kept? |
|---|---|---|
| Camera video | Read by the SmartSpectra SDK on this computer. The app never records video and never opens the microphone. | No |
| Framing preview | 160-pixel mirrored frames, shown only while the SDK is opening and for the first 7 s of reading. Drawn to the screen only. | No |
| Chest trace | Arrives in the app's main process and becomes wind. | Only the result: 600 wind values per take, where the light was on, and the take log. |
| Takes | In memory only. Nothing is written to disk, local storage or a server. *Delete all takes* or closing the app deletes them. | Until you close the app |
| API key | Read from `.env` by the main process, then removed from the process environment. The page only learns *whether* a key exists, and SDK error text is scrubbed of the key before it is shown. | — |

**Shared with whom.** The page itself has no network access (`connect-src 'none'`). Only the SDK talks to Presage, at `cont-api.physiology.presagetech.com:443`, to check the key and meter credits. Telemetry is switched off (`enableTelemetry: false`). In my network watch the SDK also opened short connections to CloudFront servers on port 80 in the first minute. I could not find out what they are for, so the consent screen says so.

**Optional AI service.** SDK 3.5.0 can send a rolling window of derived measurements to Presage for an automatic "LLM insight". Turning telemetry off does not stop it, and there is no option to disable it. I measured when it fires: the first came about 41 s after the SDK started reading, and three separate sessions of about 37 s produced none. So every take is its own SDK session, stopped before 35 s of reading, and only the chest trace is requested. If an insight arrives anyway, the app counts it and shows the count in the take log; its text is never read or displayed. Across every take I recorded, the count was 0.

**Not a medical device.** Quiet on Set does not measure, estimate or judge health. It uses the shape of your chest movement as a performance control, the way a mixing desk uses a fader.

---

Built solo for this challenge, with help from Claude Code. Fonts: Urbanist and Geist Mono (SIL Open Font License). Every sound is synthesised in Web Audio and the paper-boat scene is drawn in code, so there are no third-party audio or image assets. MIT licensed.
