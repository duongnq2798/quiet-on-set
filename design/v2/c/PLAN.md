# Concept C: The open window

The screen is built for the second reader, the person whose chest is being read. The camera is a window: shut, it sees nothing; open, it reads your chest and the wind comes through it into the harbour. What came through is shown for what it is (600 numbers of wind and where the light was on), and it goes with one press.

## Hallmark picks (app scope)

- **Deal** · seed `quiet-set-desktop-game-7d71·5fa842a7·2026-12-19`, genre playful, shared log `E:\1Hackathon2026\design-playbook\hallmark\log.json`.
  - r0: Hum (pear 96), Arcade (aubergine and lilac ground, ember signal), Ribbon (teal). r1: Paste-up (fluoro yellow 112), Bloom (terracotta 36), Werkstatt (ultramarine 264). r2: Squeeze (peach 56 on forest), Piste (cobalt), Sticker (hot pink 2).
  - Every card collides with a sibling or the last three projects (old gold 83, moss 126, teal 188, A's red-orange 34, B's sky 242) or the violet rule, so the ±30° accent rule cannot be met by any dealt card as dealt.
  - **Taken: Hum, dealt 1/3 r0**, for its material: cut paper, torn edges, card-stock controls, top-left light. A paper boat is made of exactly this. Light ground, round radius (the brief asks for both).
  - **Swap, on the record:** Hum's pear accent (hue 96, inside old gold's family) becomes a harbour bottle green at hue 157 (31° from moss, 31° from teal, nowhere near red, violet, sky or red-orange). Hum's blue link colour and coral are dropped: red is reserved, and blue sits on B's sky. Pear survives only as the buoy and the low sun in the scene.
- **Draw** · cb6616 (Map / Diagram, Counter, slab, mast), logged for the record. App scope drops shape, hero, nav and footer (`flow.md` § App screens), so none of it is built.
- **Screen** · one window, two columns: the window column (camera, consent, what is kept) and the set (the scene, the light, the cue sheet). States: consent, framing, take, edit; plus empty (no takes yet) and the sample route described in the consent card.
- **Signature** · your breath is the wind: the sail bellies, streaks run on the water and the lane fills, all from the take's real numbers; and in edit, the A/B switch flips the take under the playhead and the sail answers at once.

## Metaphor: the open window

| Data state | The window | The set |
|---|---|---|
| camera off, no consent | shutters shut, latched | boat at the dock, sail slack, "This scene has no wind yet" |
| camera opening, framing | shutters swung open, the mirrored preview with the SDK's framing hint | scene held at 0.0 s, the take's four steps in the lane area |
| camera on, take running | open, the chest trace flowing under the preview | sail and streaks follow the wind, lane draws up to the playhead |
| gate closed (talking, moving) | open, preview edged in red | QUIET ON SET lit red with the SDK's reason, wind fades, the lane's stretch turns red and hatched |
| camera off, takes kept | shutters shut again | the takes as lanes; what is kept listed as literal numbers in the window column |

Score: each state has a variant (yes), drawn from real data (yes: wind, gated, chest), in every state including the main action (yes), and it kills features (no camera thumbnail strip, no "session history", no saving: there is nothing to save).

## Palette (OKLCH, hex approximate)

| Role | Token | Value |
|---|---|---|
| Paper (ground) | `--color-paper` | oklch(97% 0.012 95) ≈ #f8f5ea |
| Well (window column) | `--color-paper-2` | oklch(94.5% 0.018 95) ≈ #f1ecdc |
| Deep well, rules | `--color-paper-3` | oklch(91% 0.022 95) ≈ #e8e1cd |
| Card stock | `--color-card` | oklch(98.8% 0.007 95) ≈ #fcfbf5 |
| Ink | `--color-ink` | oklch(20% 0.014 255) ≈ #161a20 |
| Muted | `--color-muted` | oklch(45% 0.014 255) ≈ #545a62 |
| Accent (primary action, A/B choice, focus) | `--color-accent` | oklch(46% 0.105 157) ≈ #1f6b4b |
| QUIET ON SET and gated stretches only | `--color-onset` | oklch(52% 0.19 27) ≈ #c03a2b |
| Wind (lane fill, streaks) | `--color-wind` | oklch(40% 0.05 230) ≈ #34505f |
| Sea bands | `--sea-1..4` | oklch(84 to 56% 0.03 to 0.05 225) |
| Dock | `--color-kraft` | oklch(63% 0.085 62) ≈ #a97a48 |
| Buoy, low sun | `--color-pear` | oklch(88% 0.13 96) |

Red is only on the light and on gated stretches, always with a label and a hatch, never as the only signal. Green is only on the primary action, the chosen take and the focus ring.

## Type: three voices

- **Product** · Chillax 600 (Fontshare), the set and the window speak: state titles, the scene title, buttons.
- **Person** · Chillax 500, 15 to 16 px: consent and everything the second reader must understand.
- **Machine** · Geist Mono 400/500, tabular: times, wind values, counts, the SDK's own words ("Show more of your chest", "Too much movement"), the 600 numbers.

Nothing under 12 px; body 14 px or more; state titles 22 to 26 px; the light 18 px.

## Layout at 1280×800 (holds at 1024×700)

Two columns, 24 px gutters: window column `clamp(300px, 30vw, 384px)` and the set `1fr`. Nothing scrolls; the scene row is the elastic one (it takes whatever height is left, its SVG slices to fill).

- **Window column (all states)**: wordmark; the camera block (shutter glyph, "Camera off/on" at 24 px, one line on what that means); then the state's content; then the state's action at the foot.
  - consent: the consent card (five points, each with a bold lead-in), Allow camera for takes (primary), No, play the sample (secondary, with the PLAYBACK label it will carry).
  - framing: the mirrored preview (open window, framing guide), "Opening camera…", the SDK's hint "Show more of your chest" in the machine voice; Stop with Esc.
  - take: smaller preview, the chest trace (real `liveTake.chest` up to 12.5 s), what is kept so far (375 of 600 numbers, light on 28 % so far, video none, insights 0); Stop with Esc.
  - edit: camera off; "What is kept": Take 2 as the first of its 600 numbers in mono, the take log (calibration, light on, insights 0); Delete all takes.
- **The set**: header row (scene title, mono timecode, QUIET ON SET light); the scene; the cue sheet (ruler with the three cues, lanes, transport).
  - consent: scene at 0.0 s, "This scene has no wind yet" set on the sky; empty lane: "No takes yet".
  - framing: scene held at 0.0 s; the four steps (framing, calibrate 4 s, count in 3 s, scene 20 s) with framing current.
  - take: playhead 12.5 s, Take 3 lane drawn to the playhead with its red, hatched stretches (from `gated`), the light lit with "Too much movement", wind meter falling.
  - edit: Take 1 and Take 2 lanes, playhead at Sail fills 6.0 s, A/B on B (Take 2), punch-in bracket 4 to 8 s on Sail fills, Keep take 2 (primary), Delete per take.
- **1024×700**: column 300 px, consent body 14 px, the scene shrinks in height first; the cue sheet keeps its row heights.

## Motion

- Live (no `?still=1`): the scene runs on the take's clock at 30 fps from `takes.json`. Sail belly, streak count, streak drift and the pennant follow `wind[i]`; the light follows `gated[i]` and `gateReason[i]`; the boat leaves the dock on scene time; the buoy bell swings at 12.0 s. Consent: water bob only, sail slack. Framing: held. Take: loops the live take from 10.5 s. Edit: plays the chosen take from 4.0 s, A/B swaps at the playhead, Space plays and pauses.
- UI: 120 ms colour and press, 220 ms hover; card-stock press (edge 5 px to 1 px); spring only on the primary.
- `prefers-reduced-motion`: no water bob, no streak drift, no pennant flutter; the clock still runs and the sail shape and the light still change (they are information), transitions become crossfades.
- `?still=1`: one frame, no timers.

## Restraint

Accepted: the scene, the window, the cue sheet, the literal numbers. Dropped: sound UI (pink noise is real but a speaker toggle adds nothing to the video), a breathing coach (health vocabulary), a stats panel (no score), a session list (nothing is saved), gulls (decoration).

## Build note

`index.html` is generated: edit `index.src.html`, then run `node design/v2/c/build.mjs` (it inlines the seeded cut-paper scene and writes `data.js` from `design/data/takes.json`, unchanged). The sail and streaks use a square-root display curve on the wind (quiet breathing sits around 0.1 to 0.4); the meter and lanes show the raw values.

Outcome: sloplint 0 FAIL, 0 WARN, 1 WAIVED (80), 1 DISMISSED (F4). Finish review (fresh context): fix; 9 findings, all acted on (light drawn as a framed sign with no press edge, reason at 16 px, camera-off glyph slashed, disabled Record removed from the transport, bigger wind meter, short punch-in range at 1024, calibration shown as "Estimated", step headings kept on one line, the chest box captioned).
