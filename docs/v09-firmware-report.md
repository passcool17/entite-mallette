# Entité v0.9 — firmware report (EEM-19), alignment pass

Dec 3 2026 (America/Toronto), firmware bot. Branch `bot/v09-case-fw` on passcool17/entite-mallette.
Pascal go: Dec 3 15:06 ("ok go"); clock rule Dec 3 15:45 (12:00, narration included). **Nothing was flashed. No part was moved. Nothing was bought.**
Protocol (link structs, touch, voices): `docs/v09-firmware-protocol.md`.

## 1. What changed in this pass: the firmware now runs APP's engine

APP's `js/v09/engine.js` (branch `v09-case`, pushed `65bf319`) is the reference. It is ported 1:1 to C++:

| piece | file | state |
|---|---|---|
| Engine port: `generate(seed)` (mulberry32, per-game salts j1 0x9101 … j9 0x910a, APP's draw order, reroll ≤ 500), `send(event)` / `tick(now)` / effects / `view()` | `firmware/libraries/EntiteV09/src/EntiteV09Engine.h` | **parity-tested against the JS** |
| Board helpers (colours, notes, eye looks, gestures, CAL3 touch map, APP hit boxes) | `firmware/libraries/EntiteV09/src/EntiteV09.h` | host-tested |
| Hub glue: hardware -> engine events, engine effects -> voices / tones / servos / LEDs / TM1637, view -> Eye9 / Cyd2v9 | `firmware/entite_hub/game09.h` | compiled + full-game sim |
| CYD 2 screens + gestures, CYD 1 eye | `firmware/entite_cyd2/screen09.h`, `firmware/entite_cyd1/eye09.h` | compiled only |
| 2nd S3: new servo action `SV_WIGGLE_OPEN` (±6° around OPEN, ends open) | `firmware/entite_s3b/entite_s3b.ino` | compiled only, **not used by default** |

Rules now taken from APP (were different in my first pass): seed method and draw order; calibration confirmed by **E5**; J5 code in line order B1→B5 (ports B1 black/violet bar, B2 blue, B3 green, B4 red, B5 yellow); **J6 solves on the ROGUE read** (no E5); J7 and J8 rules and timings (J8 periods 4.0 / 3.2 / 2.5 s); APP's hit boxes (J9 digits x = 2+64·i, y 70, 60×100; J10 pupil (160,132) r 40; CYD 1 pupil (160,120) r 50; hint icon 264,4 52×52).

**Clock: 12:00 (`CLOCK_S = 720`), narration included** — the clock never pauses for a voice (Pascal 15:45). Same value in firmware, full-game sim and parity test.

**J8 key too early / keys apart: no shake** (`J8_MISS_SHAKE = false`, EntiteV09Engine.h), mirroring APP's default `'none'`: −5 s, ko tone, angry eye flash. Both trap doors are already OPEN at J8, and a normal `shake` swings the servo to CLOSED. If Pascal ever turns it on, the hub sends `SV_WIGGLE_OPEN` (wiggle around the open angle only); it never drives an open trap toward closed. Note: pushed `65bf319` still emits `hatch shake` on both trap doors; APP's next version (not pushed yet) has `J8_EARLY_FEEDBACK: 'none' | 'wiggle'`, which matches this.

## 2. Parity: web engine vs firmware

`firmware/tools/test_parity_v09.sh [APP repo] [seeds]` extracts the **pushed** `origin/v09-case` (so APP's unpushed edits never leak in), runs the JS engine through `tools/parity_v09/driver.mjs`, replays the same event script in C++ (`tools/parity_v09/replay.cpp`) and compares byte for byte: every effect, a state digest and a view digest after every event and every 1 s tick.

Result against `65bf319` (with CLOCK_S forced to 720 on the JS side, J8 shake on both sides since 65bf319 shakes):
**PARITY OK — 2,404 puzzles, 2,400 runs (600 seeds: 600 perfect runs incl. slow-voice and add-on-flag variants, 600 random 400-event runs, 1,200 trap runs incl. a 12:00 loss), 2,972,101 output lines identical, 0 diffs.**

APP's frozen vectors `js/v09/parity-vectors.json` (seeds 0, 1, 3, 42) are in APP's worktree but **not pushed yet**. Checked against the on-disk file (`APP_REF=WORKTREE`): **4/4 seeds match** the C++ puzzles (J1, J2, J3, J4 maze + start/exit, J5, fragments + fake, J9, J7). The script checks them automatically once they are pushed.

APP's unpushed worktree (version `0.9.1-dev`) already changes the engine: `VOICE_DONE {id}` queue, new voice lines (`armCue`, `calib`, `j3.round2`, `j7.wrong`, `j8.core`, `j8.early/apart`, `j10.holdCue/hold/lost`, `eyeTap`), touch events `TAP / MOVE / RELEASE`, hint rect 256,0 64×64. Puzzles are unchanged (vectors match), but the **event runs will diverge** until I port that version. Plan: port it when APP DMs the pushed SHA; the parity script shows the exact diffs.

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
| SPI 4P (shared with microSD, SD CS IO5) | IO27 CS, IO18 SCK, IO19 MISO, IO23 MOSI | unused | **reserved** for a possible RC522 (`ENTITE_ADDON_RC522 = 0`, no code) |
| Expand | 3.3 V, IO35 (input only), GND | unused | unused |

Effect of the old mapping: the red status LED never lit and the onboard amp was switched on while "red" was on. Only the blue "no hub" blink is used, so the game was not affected. The v0.8 firmware (`main`) has the same `LED_R = 4`; it was never flashed (commit messages say "non flashé"), so there is no real-board evidence either way. Touch, TFT and backlight pins were already right for the E32R28T.

**The earlier verdict "I2C on CYD 2 IO22 / IO27: feasible" is WRONG for this board and is withdrawn**: IO22 is the red RGB LED, and IO27 is the SPI 4P CS (now reserved for the RC522). The "CN1 = IO22, IO27, 3.3 V, GND" naming was the Sunton board's. `ENTITE_ADDON_I2C` stays 0 and now says "no valid pin plan"; a PN532 / MCP23017 / hall-on-GPIO plan would need new pins.

## 5. Builds (arduino-cli, core esp32 3.3.12, `tools/build_all.sh`, 0 errors)

| board | v0.9 flash | RAM (static) | legacy (`ENTITE_V09=0`) |
|---|---|---|---|
| hub S3 | 1,101,095 B (35 % of 3 MB) | 15 % | 1,123,431 B |
| 2nd S3 | 900,658 B (28 %) | 14 % | 900,658 B |
| CYD 1 | 953,587 B (72 % of 1.25 MB) | 14 % (+64 KB eye canvas at boot) | 944,335 B |
| CYD 2 | 946,384 B (72 %) | 14 % | 943,568 B |

## 6. Host tests (no board)

- `tools/test_parity_v09.sh`: above, **0 diffs**.
- `tools/test_v09.sh` (rewritten): puzzle invariants over 5,003 seeds (J1/J7 shuffled, J2 counts 1..5, J4 perfect maze path ≥ 14, J5 code, 5 distinct fragment digits, one J9 fake…), 200 noisy strokes (checked against APP's stroke thresholds 140 / 180 / 0.35), 100 flickering pupil holds (exactly one start at landing + one end), tap / hint, APP rects, CAL3 touch map 5 axis cases, eye looks — **OK, 50,755 checks, 0 failures**.
- `tools/test_game09.sh` (rewritten): compiles the real `entite_hub/game09.h` + engine against stubs and plays 300 full games through the hardware paths (150 clean, 150 with mistakes / hints / map flash, 50 with the J8 shake on → only `SV_WIGGLE_OPEN`; checked: no SV_SHAKE / SV_CLOSE on a J8 miss), voices 0.3–2.5 s, checks the clock runs during narration, plus one loss at 12:00 — **OK, 15,903 checks, 0 failures**.

## 7. Works / weak / untested

Works (host evidence only): puzzles and rules identical to APP's pushed engine (0 diffs, 600 seeds + 4 frozen vectors), full game flow through the hub glue, 12:00 clock with narration, J8 no-shake default, gestures under simulated resistive flicker, CAL3 math, all 4 boards compile (v0.9 and legacy).

Weak:
- APP's next engine version (unpushed) changes voices, `VOICE_DONE {id}` and the touch events: one more port + parity run is needed when it lands.
- Voice files: lines with variables play `/v/<id>-<v1>[-<v2>].mp3` (e.g. `j2.h3-3-5`), else the base id. Voix has to produce those files; missing files are skipped (logged), the game goes on silent. 11 lines still have no text.
- `VOICE_DONE` is sent when the hub's voice queue is empty (not per id). Fine for 65bf319; APP's next version wants `VOICE_DONE {id}`.
- `keysBack` is ignored: the physical key switches don't spring back; the player turns them back.
- Rotation 3 = "USB left" is from sources that disagree: bench check.
- CYD 2 redraws regions (no full off-screen buffer): some flicker likely on fast changes.

Untested (needs the boards, after a separate flash go): eye frame rate and heap, touch feel and stroke thresholds on the real resistive panels, screen facing, colours, LED brightness, servo timing (incl. wiggle), voice levels, ESP-NOW load (20 Hz eye + 10 Hz CYD 2), the RGB LED / amp-enable fix.

## 8. Hardware add-ons (NOT approved, nothing done, all flags 0)

| add-on | verdict now | main risks |
|---|---|---|
| I2C on CYD 2 IO22 / IO27 | **Not valid** on the E32R28T (§4) | needs a new pin plan |
| RC522 crystal reader (Pascal 15:55, study only) | see `docs/v09-rc522-study.md` | CYD 2 SPI 4P + software SPI; IO27/18/19/23 reserved; microSD must stay empty; 3.3 V only modules; range through 3 mm untested |
| PN532 NFC (I2C) | feasible electrically, **no pins** on the CYD as planned | 5 V pull-ups, ~100–150 mA peaks on the CYD 3.3 V regulator |
| MCP23017 | feasible electrically, **no pins** as planned | same bus plan problem |
| A3144 hall + 4×1 mm magnets | feasible with care | needs ≥ 4.5 V (or a 3.3 V part: DRV5032 / A3213); reliable ≤ ~3 mm with one magnet, ≤ ~4 mm with two (estimates) |
| Lever lights (12 V) via MOSFET | feasible if logic-level MOSFETs | IRF520 boards do not switch from 3.3 V |
| Vibration motor | feasible | transistor + flyback diode; noise over the voices |

**Risk kept: the 5 V Mini560 converter, worst case ~3.1 A > 3 A** (all LEDs white + both amps loud + NFC read + motor). Today without add-ons ~2.6–2.8 A. Estimates, not measured: measure before any add-on decision. Firmware already caps LEDs to 30 % while a servo moves.

## 9. Open

- Pascal (via Chef): add-ons (Q2); J8 shake stays off until he decides.
- APP: push 0.9.1 + parity vectors (then I port and rerun parity); the diffs listed in the protocol doc §7.
- Voix: voice files with variable suffixes; 11 lines without text.
- Bench (after a flash go): rotation / FLIP, RGB red on IO22, amp stays off.
