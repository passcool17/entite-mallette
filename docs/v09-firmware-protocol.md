# Entité v0.9 — firmware side of the shared protocol (for APP)

Dec 3 2026, branch `bot/v09-case-fw`. **The rules are APP's**: `docs/v09-protocol.md` + `js/v09/engine.js` on `v09-case` (pushed `65bf319`).
The hub runs a 1:1 C++ port of that engine (`firmware/libraries/EntiteV09/src/EntiteV09Engine.h`, namespace `v09e`); parity is proven
by `firmware/tools/test_parity_v09.sh` (0 diffs, 600 seeds). This file only covers what the firmware adds around the engine.

## 1. Switches and versions
- `ENTITE_V09` (EntiteLink.h, default 1): v0.9 on all 4 boards; `0` = old 12-step game (still compiles).
- `LINK_VER = 3`: v2 boards are ignored. **Flash all 4 boards together.**
- Engine constants that differ from pushed `65bf319`: `CLOCK_S = 720` (Pascal 15:45, narration included: the clock never pauses for voices), `J8_MISS_SHAKE = false` (APP's next `J8_EARLY_FEEDBACK: 'none'`).
- Add-on flags all 0, setting one to 1 stops the build: `ENTITE_ADDON_I2C` (no valid pin plan on the E32R28T), `ENTITE_ADDON_RC522` (pins IO27/18/19/23 reserved, no code), `ENTITE_ADDON_HALL / VIBRO / LEVER_LIGHTS`. Engine `flags.crystal / lights / vibe` = false.

## 2. Hardware -> engine events (`entite_hub/game09.h`)
| hardware | engine event |
|---|---|
| joystick press while idle / CYD 2 ▶ tap | `START` |
| ARM lever rising edge (must be seen down first) | `ARM_ON` |
| TRANSMIT lever up / down | `TX_ON` / `TX_OFF` |
| KY-040 E1..E5 turn / press | `ENC_TURN {i,d}` / `ENC_PRESS {i}` (E5 = calibration confirm) |
| jack sense change per port (2nd S3) | `JACK_OUT` / `JACK_IN {port, jack}` (skipped while a port reads unknown) |
| key switches I / II | `KEY {i, on}` |
| keypad digit / # | `KEYPAD {k}` |
| joystick direction / press | `JOY {dir}` / `JOY_PRESS` |
| CYD 1 pupil tap | `TOUCH1_TAP {x,y}` |
| CYD 2 gestures (§4) | `TOUCH2_DOWN / MOVE / UP` built from the gesture |
| voice queue empty (I2S idle) | `VOICE_DONE` (once per pending line) |

## 3. Engine effects -> hardware
`say` -> mp3 from LittleFS over I2S (§5). `tone {k}` -> square-wave sequence on the hub amp. `stopVoice` -> flush queue. `penalty` -> TM1637 flash. `hatch {h, open}` -> `SV_OPEN`; `hatch {h, shake}` -> `SV_SHAKE` only if that trap is closed, `SV_WIGGLE_OPEN` (±6° around OPEN, ends open) if it is open. Ignored: `vibe` (no motor), `pulse`, `blink` (the view carries it), `keysBack` (the key switches do not spring back).
`view()` every tick -> LED bars, TM1637 (mm:ss of time left), `Eye9` to CYD 1 (50 ms), `Cyd2v9` to CYD 2 (100 ms).

## 4. Touch model (CYD 2): gestures, and why
The spec's J8 is "two long strokes" (vertical then horizontal), so CYD 2 recognises gestures locally (`v09::Gesture`, flicker-proof: a press ends after 200 ms without readings) and sends `TOUCH9 {kind, seq, x, y, x1, y1}` in logical 320×240 landscape after `CAL3`:
- `TAP` (≤ 600 ms, ≤ 24 px) / `HINT` (tap inside APP's hint rect) -> hub sends `TOUCH2_DOWN` + `TOUCH2_UP` at x,y.
- `HOLD_START` the moment the finger lands inside the pupil circle (only when the hub flags `DF_PUPIL`), `HOLD_END` on lift -> `TOUCH2_DOWN` / `TOUCH2_UP`.
- `STROKE` (start x,y and end x1,y1) -> `TOUCH2_DOWN` at the start, `MOVE` to the end, `TOUCH2_UP`: APP's engine classifies it with its own thresholds (vertical ≥ 140 px, horizontal ≥ 180 px, off-axis ≤ 0.35).
All hit tests stay in the engine. Each event is sent 3 times with the same `seq`; the hub drops repeats.
Diff with APP's proposal (TAP + RELEASE + throttled MOVE): the result in the engine is the same events; the radio carries one packet per gesture instead of a 20 Hz stream. The trace is drawn locally on CYD 2.

## 5. Voices (no DFPlayer)
The v0.8 hub has no DFPlayer and no free pin: it plays mp3 from its own flash over I2S. Engine voice ids are used as file names: `/v/<id>.mp3`. A line with variables plays `/v/<id>-<v1>[-<v2>].mp3` with the values in sorted key order (e.g. `say j2.h3 {j:3, p:5}` -> `/v/j2.h3-3-5.mp3`); if that file is missing the base `/v/<id>.mp3` plays; if that is missing too, it is skipped and logged. `VOICE_DONE` is sent when the queue is empty.

## 6. Link structs (EntiteLink.h)
`Eye9` (hub -> CYD 1): state (calm, watch, angry, second eye, dying, escaped), shape, flags, level, gaze, J1 letter, J6 columns, J8 cross period/phase, J3 sonar dots. `Cyd2v9` (hub -> CYD 2): view, phase, flags (`DF_PUPIL` 64 = pupil target live, `DF_SEAL` 128), letters, marks, digits, typed code (`*` per J9 key), dots, 7×7 maze (walls = ~cells & 15), hints and time for the end screen. `Touch9` as §4. `S3bCmd` adds `SV_WIGGLE_OPEN = 6`.

## 7. Diffs open with APP
1. **KEY / KEYPAD routing in 65bf319**: a `KEY` event reaches the J5/J9 digit handler and a `KEYPAD` event reaches the J8 key handler. The parity driver filters these from random runs; the hub never sends them crossed.
2. 65bf319: `CLOCK_S` 600 and J8 miss = `hatch shake` on both traps. Fixed in APP's unpushed 0.9.1 (720, `'none'`).
3. Touch: gestures (§4) vs TAP/RELEASE/MOVE stream.
4. Voices: file naming with variables (§5); `VOICE_DONE` without id (0.9.1 wants `{id}`: will be ported).
5. `keysBack` ignored (no spring-back on real keys).
6. 0.9.1 (unpushed) new lines and hint rect 256,0 64×64: port + parity rerun when the SHA lands.
