# Entité v0.9 — firmware report (EEM-19), alignment pass

Dec 3 2026 (America/Toronto), firmware bot. Branch `bot/v09-case-fw` on passcool17/entite-mallette.
Pascal go: Dec 3 15:06 ("ok go"); clock rule Dec 3 15:45 (12:00, narration included); **add-ons out of scope Dec 3 16:47**; **habiller ET utiliser the v0.8 parts Dec 3 16:58** (CYD 1+2 onboard RGB follow the eye's 6 moods, C23 colours, blue blink if the hub is missing stays first). **Nothing was flashed. No part was moved. Nothing was bought.**
Protocol (link structs, touch, voices): `docs/v09-firmware-protocol.md`.

## 1. What changed in this pass: the firmware now runs APP's engine

APP's `js/v09/engine.js` (branch `v09-case`, pushed **`74b15e2`**, v0.9.2 live; engine + parity vectors identical to `675fea7`) is the reference. It is ported 1:1 to C++:

| piece | file | state |
|---|---|---|
| Engine port: `generate(seed)` (mulberry32, per-game salts j1 0x9101 … j9 0x910a, APP's draw order, reroll ≤ 500), `send(event)` / `tick(now)` / effects / `view()` | `firmware/libraries/EntiteV09/src/EntiteV09Engine.h` | **parity-tested against the JS** |
| Board helpers (colours, notes, eye looks, gestures, CAL3 touch map, APP hit boxes) | `firmware/libraries/EntiteV09/src/EntiteV09.h` | host-tested |
| Hub glue: hardware -> engine events, engine effects -> voices / tones / servos / LEDs / TM1637, view -> Eye9 / Cyd2v9 | `firmware/entite_hub/game09.h` | compiled + full-game sim |
| CYD 2 screens + gestures, CYD 1 eye | `firmware/entite_cyd2/screen09.h`, `firmware/entite_cyd1/eye09.h` | compiled only |
| 2nd S3: new servo action `SV_WIGGLE_OPEN` (±6° around OPEN, ends open) | `firmware/entite_s3b/entite_s3b.ino` | compiled only, **not used by default** |

Rules now taken from APP (were different in my first pass): seed method and draw order; calibration confirmed by **E5**; J5 code in line order B1→B5 (ports B1 black/violet bar, B2 blue, B3 green, B4 red, B5 yellow); **J6 solves on the ROGUE read** (no E5); J7 and J8 rules and timings (J8 periods 4.0 / 3.2 / 2.5 s); APP's hit boxes (J9 digits x = 2+64·i, y 70, 60×100; J10 pupil (160,132) r 40; CYD 1 pupil (160,120) r 50; hint icon 256,0 64×64).

**Clock: 12:00 (`CLOCK_S = 720`), narration included** — the clock never pauses for a voice (Pascal 15:45). Same value in firmware, full-game sim and parity test.

**J8 key too early / keys apart: no shake** (`J8_MISS_SHAKE = false`, EntiteV09Engine.h), mirroring APP's default `'none'`: −5 s, ko tone, angry eye flash. Both trap doors are already OPEN at J8, and a normal `shake` swings the servo to CLOSED. If Pascal ever turns it on, the hub sends `SV_WIGGLE_OPEN` (wiggle around the open angle only); it never drives an open trap toward closed. 0.9.2: `J8_MISS_SHAKE = false` (same constant on both sides). If true, both sides set `wiggleUntil` for 600 ms and emit `hatch act=wiggle`; `view.hatch.wiggleA/wiggleB` stay true only during that window (stops the idle-frame flicker). `J8_REARM_MS = 150`; any key edge counts (latching switches, no `keysBack`).

## 2. Parity: web engine vs firmware

`firmware/tools/test_parity_v09.sh [APP repo] [seeds]` extracts the **pushed** `origin/v09-case` (so APP's unpushed edits never leak in), runs the JS engine through `tools/parity_v09/driver.mjs`, replays the same event script in C++ (`tools/parity_v09/replay.cpp`) and compares byte for byte: every effect (including `say` file paths), a state digest and a view digest after every event and every 1 s tick. **No CLOCK / shake overrides** — both sides use the engine constants as pushed.

Result against **`74b15e2` (v0.9.2 live)**:
**PARITY OK — 2,404 puzzles, 2,400 runs (600 seeds: 600/600 perfect wins, including 1.5 s voices and add-on-flag variants; 600 random 400-event runs; 1,200 trap runs including a 12:00 loss), 2,876,729 output lines identical, 0 diffs.** Clock 720 s, `J8_MISS_SHAKE` false. Engine 0.9.2.

Frozen vectors `js/v09/parity-vectors.json` (now pushed, seeds 0, 1, 3, 42): **VECTORS OK, 4/4 match** the C++ puzzles.

`74b15e2` vs `675fea7` is text/view only (engine.js and vectors unchanged). Five English voice lines were rewritten so the story fits the planned v0.8 parts (no crystal socket): `brief`, `j8.intro`, `j10.intro`, `j10.hold`, `win`. Firmware does not embed those texts — it plays `/v/<id>.mp3` by id — so no firmware string port was needed. Voix must re-record those five files from APP's `strings/v09-en.json`.

## 3. Screen facing (decided from the plans, not asked)

Default rotation **3 = USB on the left (west)** for both CYDs (`CYD_ROT_DEFAULT`, `EntiteCyd.h`). Sources:
- `layout_v08.py` lines 2–3: case axes (base hinge y = 0, lid hinge y = 169, interior views).
- `layout_v08.py` line 273 and the `JOY_TUB` note at line 669: the joystick tub sits east of CYD 2 with only ~2 mm; USB has to come out on the other side.
- `print-v08/README.md` line 7: 3.5 mm from the joystick tub to the CYD 2 frame.
- `firmware/README.md` line 50: CYDs are fed 5 V on P1 inside the case; USB is for flashing only.
- `PORTAGE-CYD.md`: nothing on orientation.
Weak: sources disagree on which rotation number is "USB left" (rntlab CYD thread: rotation 1 = USB right; one LovyanGFX source says the opposite). Bench check after a flash go: if the image is upside down, serial `FLIP` (saved) then `CAL3`.

## 4. Board pinout: the CYDs are ELEGOO E32R28T, not Sunton (correction)

Source: E32R28T spec V1.0 §4.2 (`/workspace/impression3d/cyd-elegoo/sources/E32R28T_Specification_V1.0.pdf` p. 9–10), RC522 study `docs/v09-rc522-study.md` (entite-mallette-case).

| signal | E32R28T | `EntiteCyd.h` before | now |
|---|---|---|---|
| TFT CS / DC / SCK / MOSI / MISO, BL | 15 / 2 / 14 / 13 / 12, BL 21 (high = on), RST = EN | same | same ✔ |
| Touch CLK / MOSI / MISO / CS / IRQ | 25 / 32 / 39 / 33 / 36 | same | same ✔ |
| RGB LED red / green / blue (common anode, low = on) | **22** / 16 / 17 | **4** / 16 / 17 (Sunton layout) | **22** / 16 / 17 |
| Audio amp enable (low = on) | **IO4** | driven as "red LED" → low = amp on | held **HIGH** (amp off; we don't use the CYD speaker) |
| SPI 4P (shared with microSD, SD CS IO5) | IO27 CS, IO18 SCK, IO19 MISO, IO23 MOSI | unused | unused — add-ons out of scope v0.9 (Pascal Dec 3 4:47 PM) |
| Expand | 3.3 V, IO35 (input only), GND | unused | unused |

Effect of the old mapping: the red status LED never lit and the onboard amp was switched on while "red" was on. Only the blue "no hub" blink is used, so the game was not affected. The v0.8 firmware (`main`) has the same `LED_R = 4`; it was never flashed (commit messages say "non flashé"), so there is no real-board evidence either way. Touch, TFT and backlight pins were already right for the E32R28T.

**The earlier verdict "I2C on CYD 2 IO22 / IO27: feasible" is WRONG for this board and is withdrawn**: IO22 is the red RGB LED. The "CN1 = IO22, IO27, 3.3 V, GND" naming was the Sunton board's. `ENTITE_ADDON_I2C` and `ENTITE_ADDON_RC522` stay 0. Add-ons are **out of scope v0.9** (Pascal Dec 3 4:47 PM).

## 5. Builds (arduino-cli, core esp32 3.3.12, `tools/build_all.sh`, 0 errors)

| board | v0.9 flash | RAM (static) | legacy (`ENTITE_V09=0`) |
|---|---|---|---|
| hub S3 | 1,101,347 B (35 % of 3 MB) | 15 % | 1,123,431 B |
| 2nd S3 | 900,658 B (28 %) | 14 % | 900,658 B |
| CYD 1 | 953,659 B (72 % of 1.25 MB) | 14 % (+64 KB eye canvas at boot) | 944,335 B |
| CYD 2 | 946,472 B (72 %) | 14 % | 943,568 B |

## 6. Host tests (no board)

- `tools/test_parity_v09.sh`: above, **0 diffs**.
- `tools/test_v09.sh`: puzzle invariants over 5,003 seeds (J1/J7 shuffled, J2 counts 1..5, J4 perfect maze path ≥ 14, J5 code, 5 distinct fragment digits, one J9 fake…), 200 noisy strokes (checked against APP's stroke thresholds 140 / 180 / 0.35), 100 flickering pupil holds (exactly one start at landing + one end), tap / hint, APP rects, CAL3 touch map 5 axis cases, eye looks, **C23 mood→RGB mapping + hub-missing blue-blink priority** — **OK, 50,779 checks, 0 failures**.
- `tools/test_game09.sh` (rewritten): compiles the real `entite_hub/game09.h` + engine against stubs and plays 300 full games through the hardware paths (150 clean, 150 with mistakes / hints / map flash, 50 with the J8 shake on → only `SV_WIGGLE_OPEN`; checked: no SV_SHAKE / SV_CLOSE on a J8 miss), latching J8 edges + 150 ms rearm, new 0.9.1 voice lines, voices 0.3–2.5 s, clock runs during narration, plus one loss at 12:00 — **OK, 16,428 checks, 0 failures**.

## 6b. CYD onboard RGB (C23) — Pascal go Dec 3 16:58

Both CYDs (ELEGOO E32R28T, R=IO22 G=IO16 B=IO17, common anode, active LOW) follow the eye's 6 moods. Colours from `/workspace/apps/entite-mallette-case/da-v09/composants-v08-habillage.json`, keys **C23.jeux** ("éteint au calme, bleu aux aguets, rouge en colère, sarcelle à la victoire") and **C23.habillage** ("seulement le bleu clignote si le hub manque."). `rgb()` is digital, no PWM: sarcelle = G+B. IO22 is the red channel only; IO4 stays HIGH (amp off). No new parts.

CYD 2 already receives `Cyd2v9.eyeState` (same 6 values as `Eye9.state`). That field is reused; no new protocol field. `cydMoodLed` ticks every frame (not every 1 s) so a 500 ms blink is visible.

| mood | EyeState | RGB (R,G,B) | source |
|---|---|---|---|
| calm | E_CALM | 0,0,0 off | C23.jeux « éteint au calme » |
| watching | E_WATCH | 0,0,1 blue | C23.jeux « bleu aux aguets » |
| second eye | E_SECOND | 0,0,1 blue | same watching mood after J6 |
| angry | E_ANGRY | 1,0,0 red | C23.jeux « rouge en colère » |
| dying / win | E_DYING | 0,1,1 teal (G+B) | C23.jeux « sarcelle à la victoire » |
| escaped / lost | E_ESCAPED | 1,0,0 red | lost-eye iris is already red (extension of C23.jeux colère) |

C23.habillage is the **top priority**: if no hub packet for 3 s, the LED blinks blue (500 ms on/off) and the mood colour is ignored. Host-tested in `test_v09.cpp` (all 6 moods, both blink halves, hub-present path).

## 7. Works / weak / untested

Works (host evidence only): puzzles and rules identical to APP's pushed 0.9.2 engine `74b15e2` (0 diffs, 600 seeds + 4 frozen vectors, no overrides), C23 mood→RGB mapping + hub-missing blink priority (host tests), full game flow through the hub glue, 12:00 clock with narration, J8 latching edges / no-shake default, gestures under simulated resistive flicker, CAL3 math, all 4 boards compile (v0.9 and legacy).

### Voice files vs the 9 MB FAT partition
APP's `docs/v09-voice-files.md`: **72 base + 47 var = 119 files**, paths `/v/<id>.mp3` and `/v/<id>-<v1>[-<v2>].mp3` (sorted keys, fallback to the base id). The hub player (`playSay` / `say()` in `hw.h`) already uses that naming; `VoiceItem.id[32]` is enough (longest name `j10.holdCue`, 11 chars).
Duration estimates (`docs/v09-voice-time.md` + the same length for each var file of a line): about **7.7 minutes** of audio in total (~463 s; a few trap lines have no estimate). At typical mono speech bitrates, with ~15 % LittleFS overhead, that is about **2.1 MB at 32 kbps, 3.2 MB at 48, 4.3 MB at 64, 5.3 MB at 80**. All of those fit in the hub's **9 MB FAT** (`app3M_fat9M_16MB`). Even 128 kbps (~8.5 MB with overhead) would still go in, with little spare. Recorded lengths may differ; leave headroom. The files are not in the firmware repo yet (Voix).

Weak:
- Voice files are not on the board yet; missing files are skipped (logged) and the game goes on silent.
- `view.needMove` is ported (J8 trace / J10 hold) but the CYD 2 still sends one gesture packet, not a 20 Hz MOVE stream. Same events reach the engine.
- Rotation 3 = "USB left" is from sources that disagree: bench check.
- CYD 2 redraws regions (no full off-screen buffer): some flicker likely on fast changes.

Untested (needs the boards; Pascal flashes himself): eye frame rate and heap, touch feel and stroke thresholds on the real resistive panels, screen facing, colours, LED brightness and the C23 mood / hub-missing blink on the real RGB, servo timing (incl. wiggle), voice levels, ESP-NOW load (20 Hz eye + 10 Hz CYD 2), the RGB LED / amp-enable pin fix.

## 8. Hardware add-ons — out of scope v0.9 (Pascal Dec 3 4:47 PM)

Pascal, 16:47 America/Toronto: keep the v0.8 component setup, use it best for v0.9. **No add-ons:** no RC522/NFC, no PN532, no MCP23017, no hall, no lever lights, no vibration motor. The Nov 27 decisions stand. The RC522 study is stopped.

| add-on | v0.9 status |
|---|---|
| I2C on CYD 2 IO22 / IO27 (PN532, MCP23017) | **Out of scope v0.9 (Pascal Dec 3 4:47 PM).** Also not valid on the E32R28T (IO22 = red LED). `ENTITE_ADDON_I2C = 0`. |
| RC522 / any NFC crystal reader | **Out of scope v0.9 (Pascal Dec 3 4:47 PM).** `ENTITE_ADDON_RC522 = 0`. No RC522 or `CRYSTAL` hardware code. Official SPI 4P (IO27/18/19/23) stays unused. |
| A3144 hall + magnets | **Out of scope v0.9 (Pascal Dec 3 4:47 PM).** `ENTITE_ADDON_HALL = 0`. |
| Lever lights (12 V) | **Out of scope v0.9 (Pascal Dec 3 4:47 PM).** `ENTITE_ADDON_LEVER_LIGHTS = 0`. |
| Vibration motor | **Out of scope v0.9 (Pascal Dec 3 4:47 PM).** `ENTITE_ADDON_VIBRO = 0`. |

Setting any flag to 1 still stops the build. The C++ engine keeps APP's optional `flags.crystal / lights / vibe` (default false) so the parity test can exercise those branches; the hub never raises a `CRYSTAL` event and J10 wins on the hold + TRANSMIT alone.

**5 V Mini560 risk, without add-ons:** worst case today is about **2.6–2.8 A** (all LEDs white + both amps loud), under the 3 A rating. The earlier 3.1 A figure included NFC + motor, which are out of scope. Still an estimate, not a measurement. Firmware already caps LEDs to 30 % while a servo moves.

### Suggestions only — get more from the v0.8 parts already in the case
No new parts.
- **CYD onboard RGB (IO22 / 16 / 17):** **done** this pass (Pascal 16:58). Both boards follow the 6 moods (C23.jeux / C23.habillage); blue blink if the hub is missing stays first. See §6b. Untested on the real LEDs.
- **CYD 1 eye:** already has the 6 looks, shapes and an optional pupil tap. A pupil tap already plays a taunt; nothing else is missing for v0.9.
- **CYD 2 touch:** already drives J8 strokes, J9 digits, J10 hold, the hint icon and the start ▶. That is the full spec.
- **Hub LED bars, TM1637, I2S voices, keypad, knobs, jacks, keys, ARM / TRANSMIT, joystick, two servos:** already used by the 10 games. The two S3 boards have no free pin (24/24).
- **CYD onboard speaker / DAC (IO4 / IO26):** leave off (IO4 held high). Voices stay on the hub I2S speakers.

## 9. Open

- J8 shake stays off until Pascal decides (`J8_MISS_SHAKE = false`).
- Voix: record the 119 files (`docs/v09-voice-files.md` in APP's repo). The 11 formerly missing texts are in 0.9.1 / 0.9.2.
- Bench (after a flash go): rotation / FLIP, RGB red on IO22, amp stays off, touch feel.
