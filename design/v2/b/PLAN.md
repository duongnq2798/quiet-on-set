# Concept B: The Foley desk

## Metaphor

The window is a Foley artist's desk. A Foley cue sheet lists every sound against picture time and has a notes column; this screen is that sheet made live. The **cue sheet** (cue row, ruler, one lane per take) runs under a small **picture monitor**, and the **notes column** runs down the left edge for the whole height: it holds the consent, the framing guide, the live signal and the take log, each written as a note against the take.

| Data state | Desk state |
|---|---|
| no take yet | cue sheet printed, lanes empty (dashed), monitor shows the boat moored, sail hanging |
| framing | a new lane "Take 3 · waiting" opens on the sheet (dashed), the notes column shows the mirrored preview and the SDK hint |
| exhale | the lane's envelope is written up to the playhead in sky blue; the sail fills, the pennant streams, streaks run on the water, the boat moves by the running sum of the wind |
| light on (gated) | the stretch on the lane turns red and hatched, QUIET ON SET lights with the SDK's reason, the wind meter drops |
| two takes | lanes stacked under the cues; A/B latching keys pick the lane that drives the picture |
| punch-in | a bracket drawn on the lane around its cue (4–8 s on Sail fills) |

Pictures are data: every envelope, red stretch, boat position, sail belly, streak and log note is computed from `design/data/takes.json` at load. No number is typed by hand except the brief's facts (cue times, 34 s, 4 s, 3 s).

## Signature interaction

The breath makes the wind, and the **A/B flip at the playhead**: two latching hardware keys (keycaps `A` and `B`, like a TX-6 key row; one sits down with a sky-blue LED) under the lanes. Pressing `A` or `B` on the keyboard (or clicking) latches that key, moves the bright lane, and the picture takes the other take's wind at the same frame, crossfaded over 160 ms like an audio crossfade. A splice tick stays on the lanes at the flip point for 2 s. Different from concept A's slide switch on `X`: these are two keys, the keyboard letters are the controls.

## Palette (dealt: blue-black-cornflower)

| Token | Hex | Use, contrast |
|---|---|---|
| bg | #0a0d14 | the desk |
| surface | #131824 | panels |
| surface-2 | #1a2030 | lane beds, keys |
| surface-3 | #222a3b | keycaps, cue tags |
| ink | #e9edf3 | text, 15.1:1 on surface |
| ink-2 | #a3aec0 | secondary text, 7.9:1 on surface |
| ink-3 | #8d99ad | tertiary text, 5.0:1 on surface-3 (lowest) |
| line | #232b3b | decorative hairlines (~1.3:1) |
| line-strong | #707e97 | control borders and focus outlines, 3.96:1 on surface-2 |
| accent | #5ab9fc | the wind and the active take, 8.3:1 on surface; on-accent text #06121f 8.8:1 |
| quiet (derived red) | #ff5f57 | ONLY QUIET ON SET and gated stretches. Hue 3°, as far from the sky blue as the wheel allows, 5.9:1 on surface; text on the lit lens #1a0707 6.5:1 |

Scene (the picture on the monitor, a flat travel-poster morning, so it reads apart from concept A's blue-hour night and concept C's cut paper): sky #b9d5ec → #e1edf6, far shore #9ab7d5 / #7c9fc4, sea #3a74b0 → #1b4884, stone #8eabca, navy detail #1d3c66, paper #fbfcfe / #dfe6ef / #b4c2d4, wind streaks #d4efff (an accent tint, the only bright cool on the water) and the pennant in the accent itself. No violet, teal, moss, gold.

Radius: rounded (16 px panels, 12 px monitor picture) because it is a consumer game; inner controls crisper (6 px keys and buttons, 4 px cue tags) because a desk's controls are machined parts and crisp corners read as keys, not as web pills.

## Type

- Outfit: product voice (titles, light lettering) and UI. Titles 500, tracking -0.01em; the light 600 caps +0.14em.
- DM Mono: the machine voice: times, frames, values, IDs, and the SDK's own words ("Show more of your chest", "Too much movement"). `tabular-nums`.

Scale (px): 12 mono labels (ruler, tags) · 14 body · 16 lead, buttons · 20 panel titles · 26 time counter (mono) · 34 monitor line ("This scene has no wind yet"). Nothing below 12.

## Layout at 1280×800

Top bar 52 px: wordmark and slate (left), QUIET ON SET light (centre), camera state (right, every state). Below: grid `notes 372px | picture 1fr` with 16 px gutters. Right side: monitor (flex) over the desk (cue sheet, content height). The notes column spans the full height.

1. consent: notes = consent card (title, five noted terms, Allow / No, play the sample). Monitor ≈ 470 px tall, moored boat, "This scene has no wind yet". Desk: ruler, cues, one dashed empty lane, transport (Record, sample, counter, A/B keys disabled with reason).
2. framing: notes = "Opening camera…", mirrored preview, SDK hint in mono, the four steps, Stop note. Desk: Take 1, Take 2 thin, Take 3 dashed "waiting". Transport: Stop · Esc.
3. take: notes = steps done, chest trace (real chest samples up to 12.5 s with the lit stretches red), wind meter, the reason note, Stop · Esc. Monitor shows frame 375. Desk: Take 3 lane drawn to the playhead with red stretches, light lit "Too much movement".
4. edit: notes = take log as cue sheet notes (Take 1 / Take 2 rows: calibration, light-on share, peak, insights 0; notes computed from the data), punch-in, Keep / Delete / Delete all. Desk grows: Take 1 and Take 2 lanes 84 px each, punch-in bracket 4–8 s on Sail fills, playhead at 6.0, B latched.

## At 1024×700

Notes 316 px, lane heads 116 px, monitor flexes down (≥ 220 px), lane heights 64 px in edit, consent copy at 14 px with 12 px mono labels. Scene uses `xMidYMid slice` with the boat path, buoy and light inside the central band so every crop keeps them.

## Motion

- Live (no `?still=1`): one rAF clock in scene seconds; monitor, lanes, playhead, light, meter and trace read the same frame (`floor(t × 30)`). consent and framing: no wind, the boat bobs 1.2 px on a 2.9 s sine. take: from 12.5 s to 20 s, then loops the whole take. edit: loops from 6.0 s.
- QUIET ON SET: 160 ms fade of lens colour and glow, no blinking.
- A/B key: 90 ms press (translateY 2 px), LED and lane brightness 160 ms; wind crossfade 160 ms.
- Splice tick: fades out over 2 s.
- `prefers-reduced-motion: reduce`: the clock does not run (the still frame of each state), keys still latch and swap the frame instantly, transitions become 120 ms opacity only.
- `?still=1`: fixed frames: consent 0 s, framing 0 s, take 12.5 s, edit 6.0 s.

## Rejected

- A waveform-style mirrored envelope: wind is one-sided, a mirror would invent symmetry.
- A REC dot in red: red is reserved; recording is shown by the camera-on pill and the lane being written.
- Scrubbing the playhead by drag as the signature: that was Covered's.
