# Entité v0.9 — firmware side of the shared protocol (for APP)

Dec 3 2026, branch `bot/v09-case-fw`. **The rules are APP's**: `docs/v09-protocol.md` + `js/v09/engine.js` on `v09-case` (pushed `74b15e2` (v0.9.2 live; engine logic same as `675fea7`)).
The hub runs a 1:1 C++ port of that engine (`firmware/libraries/EntiteV09/src/EntiteV09Engine.h`, namespace `v09e`); parity is proven
by `firmware/tools/test_parity_v09.sh` (0 diffs, 600 seeds, no overrides). This file only covers what the firmware adds around the engine.

## 1. Switches and versions
- `ENTITE_V09` (EntiteLink.h, default 1): v0.9 on all 4 boards; `0` = old 12-step game (still compiles).
- `LINK_VER = 3`: v2 boards are ignored. **Flash all 4 boards together.**
- Engine constants match pushed `74b15e2` (v0.9.2), no overrides: `CLOCK_S = 720` (Pascal 15:45, narration included: the clock never pauses for voices), `J8_MISS_SHAKE = false`. 0.9.2 adds `wiggleUntil` (600 ms) and `view.hatch.wiggleA/wiggleB` so a hatch wiggle is not shown as flipping every idle frame.
- Add-ons are **out of scope v0.9 (Pascal Dec 3 4:47 PM)**: no RC522/NFC, PN532, MCP23017, hall, lever lights, vibration motor. Flags `ENTITE_ADDON_I2C / RC522 / HALL / VIBRO / LEVER_LIGHTS` all stay 0; setting one to 1 stops the build. No `CRYSTAL` hardware code. Engine `flags.crystal / lights / vibe` default false (kept only so the parity test can match APP).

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
| CYD 2 gestures (§4) | `TAP` / `HINT` / `HOLD_START` / `HOLD_END` / `STROKE{x0,y0,x1,y1}` |
| voice queue empty (I2S idle) | `VOICE_DONE` with no id (clears the engine queue). Per-id is also accepted. |

## 3. Engine effects -> hardware
`say` -> mp3 from LittleFS over I2S (§5). `tone {k}` -> square-wave sequence on the hub amp. `stopVoice` -> flush queue. `penalty` -> TM1637 flash. `hatch {h, open}` -> `SV_OPEN`; `hatch {h, shake}` -> `SV_SHAKE` only if that trap is closed, `SV_WIGGLE_OPEN` (±6° around OPEN, ends open) if it is open. Ignored: `vibe` (no motor), `pulse`, `blink` (the view carries it), `keysBack` (the key switches do not spring back).
`view()` every tick -> LED bars, TM1637 (mm:ss of time left), `Eye9` to CYD 1 (50 ms), `Cyd2v9` to CYD 2 (100 ms).

## 4. Touch model (CYD 2): gestures (aligned with APP 0.9.2)
The spec's J8 is "two long strokes", so CYD 2 recognises gestures locally (`v09::Gesture`, flicker-proof: a press ends after 200 ms without readings) and sends `TOUCH9 {kind, seq, x, y, x1, y1}` in logical 320×240 landscape after `CAL3`. The hub forwards APP's event names:
- `TAP` (≤ 600 ms, ≤ 24 px; `scr=2`) — idle ▶ starts the briefing; a tap in the hint rect (256,0 64×64) is a hint; otherwise `down` (J9 digits).
- `HINT` — hint if the game allows one.
- `HOLD_START` / `HOLD_END` — J10 pupil (only useful when the hub flags `DF_PUPIL`).
- `STROKE {x0,y0,x1,y1}` — J8; the engine classifies with its thresholds (vertical ≥ 140 px, horizontal ≥ 180 px, off-axis ≤ 0.35).
CYD 1 pupil tap: `TAP {scr:1,x,y}`. All hit tests stay in the engine. Each packet is sent 3 times with the same `seq`; the hub drops repeats. The trace is drawn locally on CYD 2. `view.needMove` is true during the J8 trace and the J10 hold; the firmware does not stream MOVE.

## 5. Voices (no DFPlayer)
The v0.8 hub has no DFPlayer and no free pin: it plays mp3 from its own flash over I2S. Engine voice ids are used as file names: `/v/<id>.mp3`. A line with variables plays `/v/<id>-<v1>[-<v2>].mp3` with the values in sorted key order (e.g. `say j2.h3 {j:3, p:5}` -> `/v/j2.h3-3-5.mp3`); if that file is missing the base `/v/<id>.mp3` plays; if that is missing too, it is skipped and logged. `VOICE_DONE` with no id is sent when the I2S queue is empty. The engine also accepts `VOICE_DONE {id}` (removes that id, or the oldest if it is not queued).

## 6. Link structs (EntiteLink.h)
`Eye9` (hub -> CYD 1): state (calm, watch, angry, second eye, dying, escaped), shape, flags, level, gaze, J1 letter, J6 columns, J8 cross period/phase, J3 sonar dots. `Cyd2v9` (hub -> CYD 2): view, phase, flags (`DF_PUPIL` 64 = pupil target live, `DF_SEAL` 128), **eyeState** (same 6 moods as `Eye9.state`, already packed — no new field), letters, marks, digits, typed code (`*` per J9 key), dots, 7×7 maze (walls = ~cells & 15), hints and time for the end screen. `Touch9` as §4. `S3bCmd` adds `SV_WIGGLE_OPEN = 6`.

CYD 1 and CYD 2 onboard RGB (C23, E32R28T: R=IO22 G=IO16 B=IO17, active LOW) follow those 6 moods (`rgbOfEyeState` / `cydMoodLed`). Colours from `da-v09/composants-v08-habillage.json` keys **C23.jeux** and **C23.habillage**:

| mood | EyeState | RGB (R,G,B digital) | source |
|---|---|---|---|
| calm | E_CALM | 0,0,0 off | C23.jeux « éteint au calme » |
| watching | E_WATCH | 0,0,1 blue | C23.jeux « bleu aux aguets » |
| second eye | E_SECOND | 0,0,1 blue | same watching mood after J6 (C23.jeux aguets) |
| angry | E_ANGRY | 1,0,0 red | C23.jeux « rouge en colère » |
| dying / win | E_DYING | 0,1,1 teal (G+B, no PWM) | C23.jeux « sarcelle à la victoire » |
| escaped / lost | E_ESCAPED | 1,0,0 red | lost-eye iris is already red (extension of C23.jeux colère) |

C23.habillage (« seulement le bleu clignote si le hub manque ») is the **top priority**: if no hub packet for 3 s, the LED blinks blue (500 ms) and the mood colour is ignored. IO22 is used only as the red channel; IO4 stays HIGH (amp off).

## 7. Diffs left with APP (0.9.2 / 74b15e2)
Parity against the pushed engine is 0 diffs (600 seeds). Remaining notes, not engine disagreements:
1. The CYD 2 sends one gesture packet (§4) instead of a 20 Hz MOVE stream. `view.needMove` is ported but unused on the radio. APP's own sim also classifies gestures locally.
2. The hub sends `VOICE_DONE` with no id when its I2S queue is empty (supported). It does not send one event per finished id.
3. Screen rotation 3 is in both protocols; it still needs a bench check (`FLIP` + `CAL3`).
4. Add-ons are out of scope v0.9 (Pascal Dec 3 4:47 PM). Flags stay 0. No `CRYSTAL` hardware; J10 wins on hold + TRANSMIT.
