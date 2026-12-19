# Concept A: The stage

## Metaphor

The window is a soundstage at blue hour. The picture is the set monitor, it fills the room. Above it hangs one real stage light, QUIET ON SET, and the whole room obeys it: when it lights, its orange spills onto the top of the window and the monitor edge, the wind in the picture dies and the take's lane turns orange under the playhead. Everything else (cue lane, takes, controls) sits on a slim deck under the monitor and only grows when it is needed (consent card, edit).

| Data state | Drawing state |
|---|---|
| no take yet | boat moored at the pier, rope on the bollard, sail flat, water still |
| framing | monitor dims to standby, mirrored preview opens in the corner, light dark |
| exhale (wind up) | sail bellies by the wind value, mist streaks lengthen and run across the water, boat moves by the integral of the wind |
| gated | light lit with the reason, streaks fade out, lane stretch orange, room spill |
| edit A/B | the same frame redrawn with the other take's wind at the playhead |

Pictures are data: the boat's distance is the running sum of the take's wind (`x = pier + 150 × Σ wind/30`), so a take with less breath leaves the boat nearer the pier. The sail's belly, streak length/opacity and the wind meter all read `wind[frame]`. No number is typed by hand.

## Signature interaction

The breath itself makes the wind (the take state shows it running from `liveTake`), and the A/B flip at the playhead: a physical two-position switch on the deck. Flipping it redraws the monitor frame with the other take at the same time code. Keyboard: `X` flips, arrows move within the radio group, Space plays or pauses, Esc stops the camera.

## Palette (dealt: graphite-safety-orange)

| Token | Hex | Use |
|---|---|---|
| bg | #18191b | room |
| surface | #222427 | deck, cards |
| surface-2 | #2b2e32 | controls |
| ink | #eff0f1 | text |
| muted | #a4a8ae | secondary text (7.3:1 on bg) |
| line | #33363b | hairlines |
| line-strong | #6b7078 | control borders, 3:1+ |
| accent | #ff4a1f | ONLY the QUIET ON SET light, gated stretches, camera-on dot |

Derived scene tones (blue hour, low chroma, hue 212–220; no violet, no teal, moss or gold):

| Token | Hex | Why |
|---|---|---|
| sky-top | #141a24 | night side of blue hour, close to the room so the monitor feels lit from inside |
| sky-low | #34404f | horizon haze |
| hills | #1e2531 / #262e3b | two silhouette depths |
| water | #253140 | harbour |
| water-deep | #121820 | foreground |
| mist (wind) | #bcc8d6 | the wind's one colour: streaks on the water and every wind lane on the deck. Near-neutral cool grey, reads as air |
| paper | #efe9de | the boat and sail, warm so it is the warmest thing after the light |
| paper-shade | #cfc6b6 / #a99f8e | folds |
| pier | #2d2924 / #3b352e | warm dark wood |

## Type

- Sora (display, the product speaks): the light lettering, state headlines. 600, tracking -0.01em; the light 600 at +0.16em caps.
- Figtree (UI and body): 14 px minimum body, 16 px lead.
- Martian Mono (machine): time codes, seconds, IDs, the SDK's hints, the take log. tabular-nums.

Scale (px): caption 12 mono · small 14 · body 15 · lead 17 · title 20 · h2 28 · display 40 (consent headline) · timecode 26 mono.

## Layout at 1280×800 (and 1024×700)

Frame: 16 px gutter, top rig 64 px (wordmark left, stage light centre, camera state right), monitor flexes, deck below.

1. consent: monitor (≈560 px tall) shows the moored boat; the headline "This scene has no wind yet" on the sky at left; the consent card (420 px) stands on the right of the monitor. Deck: cue ruler + empty take lane ("No takes yet. Takes live in memory only.") + Play the sample. At 1024×700 the card narrows to 400 and the headline drops to 32 px.
2. framing: monitor dims (standby), mirrored preview 248×186 top right, centre text "Opening camera…" and the SDK hint chip. Deck: flow stepper (Framing · Calibrate 4 s · Countdown 3 s · Scene 20 s) + Stop (Esc).
3. take: monitor full, timecode 12.50, light lit "Too much movement", wind meter falling. Deck (≈170 px): cue ruler, live lane to the playhead with orange stretches, Stop (Esc).
4. edit: monitor shorter (≈400 px), deck grows (≈300 px): cue ruler, Take 1 and Take 2 lanes, playhead at 6.0, punch-in window 4–8 s over Sail fills; right column: A/B switch, Keep / Delete / Delete all, take log. At 1024 the right column is 300 px and lanes take the rest.

Nothing scrolls; the monitor is the flexible element (`flex: 1; min-height: 0`), the scene SVG uses `xMidYMid slice` with all key art in the central band so any aspect keeps the boat, pier and buoy.

## Motion

- Live (no `?still=1`): the scene replays the state's take over 20 s on a rAF clock (consent: idle water bob only, no wind). Boat, sail, streaks, light, meter, playhead and lane all read the same frame index.
- Light: on/off is a 160 ms opacity crossfade of the glow and spill (no flashing).
- A/B switch knob: 240 ms out-expo transform; monitor crossfade 160 ms.
- Water bob: 4 s sine on transform only.
- `prefers-reduced-motion: reduce`: the scene holds its still frame, the clock still runs for the playhead number only if the user presses Play; all transitions become 120 ms opacity.
- `?still=1`: fixed frames: consent t=0, framing t=0, take t=12.5 s, edit t=6.0 s.
