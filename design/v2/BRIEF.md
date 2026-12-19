# Quiet on Set: app screen brief

This round designs the **app's own screen**, not a landing page. The entry is judged from an 80-second video of this screen and a DEV post, so the screen is the hero. The owner chose this on 19/12/2026.

## What it is

Quiet on Set is a small desktop game (Electron, Windows x64) for the DEV Presage SmartSpectra SDK Challenge, round two, category **Best Game or Interactive Experience**. It is open source; the licence is not chosen yet.

The player is the Foley artist for a 20-second animated scene: **a paper boat leaves the harbour**. The scene has no wind until the player makes it. They breathe out, silently, and the wind rises; the SmartSpectra SDK reads their chest moving through the webcam. They record two takes against a cue sheet, flip between them with an A/B switch, re-record one moment (punch-in) and keep the take they like.

How it works:
- The camera is off until the player presses Record. Each take is one SmartSpectra session that stops itself 34 s after it starts running.
- Framing (until the SDK sees a face and chest), then a 4 s calibration (breathe in, then out), a 3 s countdown, then the 20 s scene.
- Breathing out raises the wind: the sound (synthesised pink noise through a filter), the sail and the streaks on the water.
- Talking or moving lights the **QUIET ON SET** light with the reason; the wind fades and that stretch turns red on the take's lane. The scene keeps playing.
- Afterwards each take is a lane of its wind envelope under the cues. A/B swaps takes at the playhead. Punch-in re-records 2 s either side of one cue.
- No key, or no consent: the bundled **sample take** (a real recording) runs through the same pipeline, labelled `PLAYBACK · not a live signal`.

## The scene and cue sheet (fixed)

- 20.0 s at 30 frames per second.
- Cues: **Sail fills** at 6.0 s · **Buoy bell** at 12.0 s · **Water settles** from 17.0 to 20.0 s.
- The final cut plays the kept take with the buoy bell and water sounds.

## Rules the app really enforces (each tested)

1. **The camera is on only during a take.** Record turns it on; Stop or Esc turns it off at once; every take stops itself 34 s after the SDK starts running (opening is capped at 30 s). Tested with a fake SDK (`takeSession.test.ts`).
2. **Noise never makes wind.** Wind only comes from an exhale. If the SDK reports a framing problem, the samples stop for 300 ms, or the chest moves faster than any breath (talking, moving), the gate closes, the wind fades and the light says why. It reopens 1.5 s after the problem clears. Tested on real recordings (`acceptance.test.ts`).
3. **No breath content leaves the app's screen.** The SDK's automatic LLM insights are never displayed or forwarded; the app shows only how many arrived (so far always 0). It requests the chest trace only.
4. **Nothing is saved.** A take is 600 numbers of wind plus where the light was on, in memory only. Delete one, delete all, or close the app and they are gone. No video, no audio, no microphone.
5. **Not a medical device.** No breathing rate, no score, no health words.

## Who it is for

- **Primary: the DEV judge or reader** who watches the video or runs the app once. In seconds they must see that a real body signal drives the scene, when the camera is on, and how to stop it.
- **Second reader: the person in front of the camera.** Their chest is being read. They live with the camera, the consent and what is kept, and the screen must answer those questions without a manual.

## Main action

"**Record a take**". Secondary: "**Play the sample take**".

## Screens every concept must show (one `index.html`, switched by `?state=`)

The app window is 1280×800 and must still work at 1024×700. Nothing scrolls: it is an app screen, not a page.

1. `consent`: the scene plays silent (boat at the dock, still sail), the line "This scene has no wind yet", and the consent card (copy below) with **Allow camera for takes** and **No, play the sample**. Camera state: off.
2. `framing`: Record was pressed. "Opening camera…", the small mirrored preview, and the framing hint from the SDK, for example "Show more of your chest" (the commonest one in testing). Camera state: on.
3. `take`: performing at scene time 12.5 s, using `liveTake` from the data (quiet breathing, then talking): the playhead just past **Buoy bell**, the take's lane drawn up to the playhead with its red stretches (8.0–9.5 s and 11.0–13.4 s are lit), **QUIET ON SET** lit with the SDK's reason "Too much movement" (the other reason the app shows is "Hold still, don't talk"), the wind fading, Stop (Esc) visible. Camera state: on.
4. `edit`: Take 1 and Take 2 as lanes under the cues, the playhead at **Sail fills** (6.0 s), A/B on Take 2, a punch-in window 4–8 s marked on the Sail fills cue, Keep / Delete / Delete all, and a small take log (calibration, share of the take with the light on, insights 0). Camera state: off.

Each state shows the camera state at all times (off / on). `?still=1` means no animation (for screenshots); without it the scene may animate.

## Real data (use as-is)

`design/data/takes.json` (built by `node scripts/build-design-data.mjs` from real SmartSpectra recordings made on 19/12/2026 by the developer, who agreed to publish them; numbers only):
- `takes[0]` Take 1 and `takes[1]` Take 2: `wind[600]` (0 to 1.2), `gated[600]` (1 = light on), `gateReason[600]`, `chest` ([scene s, value] pairs), `calibration`, `gatedShare`, `windPeak`.
- `liveTake`: quiet breathing that turns into talking; the light is on for 45% of it.
- `cues`, `fps`, `durationS`, `flow`.

Load it with `fetch('../../data/takes.json')`. A copy inlined in a `<script type="application/json">` is fine too.

## Real evidence (for any proof line; never invent more)

- 83 automated tests pass (Vitest), including acceptance tests on real recordings.
- Measured on recorded quiet breathing: the light is on 3.5% of the time. Reading aloud: on 72.6% of the time. Keyed exhales: 15 of 18 make wind, with 1.99× the wind of the inhales. Shoulder rolls: 4 of 5 caught. After uncovering the camera: no wind in the first 1.5 s, all 3 times.
- Chest-only probe: 61 s running, 1822 chest samples, 0 insights.
- The chest trace arrives about 30 times a second, about 10 ms after it is measured.

## Consent card copy (from the spec; may be tightened, not changed in meaning)

- The camera turns on only when you press Record, for about 30–40 seconds, then turns itself off. Stop and Esc turn it off at once.
- SmartSpectra processes the video on this computer. The app records no video, no audio, and does not use the microphone.
- The app keeps only the wind envelope (a list of numbers) in memory. You can delete any take; closing the app deletes them all.
- While recording, the SDK connects to Presage's server to check the API key. Telemetry is off. Each take stops before 35 seconds to avoid the SDK's LLM insight feature; in our tests short takes sent none, and the take log shows the count if one arrives.
- Not a medical device. The app does not measure or judge health.

## Honesty rules (hard)

- No invented users, players, ratings, testimonials, logos or stats. Only the numbers above.
- Example data reads as example data. The sample take is always labelled `PLAYBACK · not a live signal`.
- No breathing rate, no score, no "calm", "healthy" or other health words. Breath is a controller.
- No violet, lavender or periwinkle.
- The camera state is visible in every state. Red is reserved for QUIET ON SET and gated stretches.
- All copy in English, sentence case.

## Kind

- Taste-skill kind: page type `software`, site-kind `gaming`, kind `gaming` (used only for its palette and type dealers here; the website page plan, sections and finish gate do not apply to an app screen).
- Radius: round (a consumer game).
- Language: English.
- Engine: Electron renderer. The final build bundles its fonts (the CSP is `default-src 'self'`); a concept may link Google Fonts.
