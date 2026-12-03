# Entité v0.9 — firmware report (EEM-19)

Dec 3 2026, firmware bot. Branch `bot/v09-case-fw` on passcool17/entite-mallette, based on `7f993a8` (APP's `v083-voices`).
Pascal go: Dec 3 15:06 ("ok go"). **Nothing was flashed. No part was moved. Nothing was bought.**
Protocol for APP: `docs/v09-firmware-protocol.md`.

## Part 1 — what was built

| piece | file | state |
|---|---|---|
| Rules of the 10 games, run generator, gestures, touch map, layouts (pure C++) | `firmware/libraries/EntiteV09/src/EntiteV09.h` | host-tested |
| Hub game (flow, clock, hints, penalties, voices, LEDs, TM1637, eye + CYD 2 state, servos) | `firmware/entite_hub/game09.h` | compiled + host flow test |
| Link v3 (EYE9 / CYD2_V9 / TOUCH9), switch `ENTITE_V09`, add-on flags off | `firmware/libraries/EntiteLink/src/EntiteLink.h` | compiled |
| CYD 1 eye: 6 states + shapes (letter, sonar, columns, cross, twin), 200×160 off-screen canvas, pupil tap | `firmware/entite_cyd1/eye09.h` | compiled only |
| CYD 2: 13 views, gestures (tap / hold / stroke / "?"), cyan trace, J9 red blink | `firmware/entite_cyd2/screen09.h` | compiled only |
| Shared CYD: 3-point touch calibration `CAL3` (detects swapped / inverted axes), `FLIP` (rotation 1 / 3, saved) | `firmware/libraries/EntiteCyd/src/EntiteCyd.h` | compiled only |
| 2nd S3 | unchanged (servo / inputs API is enough) | compiled |
| Old 12-step game | still builds with `ENTITE_V09=0` | compiled |

Kept from the spec: clock 10:00, hints 0 / −15 / −30 s, "?" icon 48 px top-right of CYD 2, end screen = time + one bulb per hint, fragments violet / blue / green / red after J2 / J4 / J6 / J8, trap A after J5, trap B after J7, fake call 8 s (TRANSMIT = −8 s), TRANSMIT before J10 = −8 s, screens without sentences, mono voices, no stereo puzzle, no Liar.
Glow port (bot/v08-bars-glow `c850775`, GLOW-PORTING.md): **not ported**, the spec does not ask for it.

### Touch (CYD 2 XPT2046) — checked against the board header
CLK 25, MOSI 32, MISO 39, CS 33, IRQ 36 (`EntiteCyd.h`, same as the ESP32-2432S028R schematic). Touch uses its own SPI (VSPI), the TFT uses HSPI 12/13/14/15/2, backlight 21. Neither IO22 nor IO27 is used. Landscape = `setRotation(1)` on both TFT and touch; the old 2-point CAL cannot see swapped axes, so `CAL3` (3 points, affine solve) was added and tested on 5 axis cases (normal, inverted X, inverted Y, swapped, swapped + inverted). Note: the brief's "J8/J9/J10" are the spec's GAME numbers (Cross Key, True Numbers, Transmission), not touch connectors.

### Sizes (arduino-cli, core esp32 3.3.12, `tools/build_all.sh`, 0 errors)
See `firmware/sizes.txt`. v0.9: hub 1,088,071 B (34 % of 3 MB), 2nd S3 900,546 B (28 %), CYD 1 953,847 B (72 % of 1.25 MB), CYD 2 946,732 B (72 %); static RAM 14 % on all four (the CYD 1 canvas, 64 KB, is allocated at boot, not counted here). Legacy build (`ENTITE_V09=0`): hub 1,123,431 B, CYD 1 944,311 B, CYD 2 943,544 B, 0 errors.

### Tests (host, no board)
- `tools/test_v09.sh`: 500 seeds × 10 games + 200 noisy strokes + 100 flickering holds + taps / hint icon + touch map 5 cases + eye states — **OK, 0 failures**.
- `tools/test_game09.sh` (new): compiles the REAL `entite_hub/game09.h` against stubs and plays 400 full runs (200 clean, 200 with one mistake and a hint in each game) + a lose-on-time run. Checks phase order, penalties, servo commands, fragments, views, no double solve, frozen clock — **OK, 0 failures**. A mutation (J5 opens trap B instead of A) is caught (400 failures), so the test bites.
- `tools/test_puzzles.sh` (legacy): OK.
- `tools/test_game.sh` (legacy JS = C++ parity of the 12-step game): **FAILS before and after this work** (`dump_run.mjs` crashes on `p.req` null): the web `js/game.js` on `v083-voices` has moved past the v0.6.2 firmware. Not caused by this branch, not fixed here.
- **No JS = C++ parity for v0.9**: APP's `v09-case` branch did not exist (checked local + remote). My `makeRun` is a proposal.

### Works / weak / untested
Works (host evidence): rules of J1–J10, run generation, full game flow on the hub, gesture recognition with simulated resistive flicker, 3-point calibration math, both builds.
Weak:
- J8 "key too early: the trap shakes": both traps are already OPEN at J8; a shake drives the servo to the CLOSED angle, so the firmware gives −5 s + red flash + voice and does **not** shake. Needs Pascal's call.
- Voice lines without text in the spec (`v9_calib`, `v9_arm_cue`, `v9_j8_early`, `v9_j8_apart`, `v9_j10_hold`, `v9_j10_lost`, `v9_eye_tap`, `v9_j3_round2`, `v9_j7_wrong`, `v9_j8_core`, `v9_j10_hold_cue`): ids only, no mp3. Missing voices are counted and skipped, so the game still runs silent.
- A joystick press during the end line is ignored (press again after the line, or wait 60 s).
- CYD 2 redraws a view region on change (no off-screen buffer: 320×240 is 150 KB); some flicker on fast changes is likely.
- J6 noise columns use `esp_random` on the eye every frame (visual only).
Untested (needs the boards, after a separate flash go): frame rate and heap of the CYD 1 canvas (serial prints fps + heap every 30 s), touch feel and stroke thresholds on the real resistive panels, lid / base orientation (`FLIP`), colours on the ILI9341, LED brightness, servo timing, voice levels, ESP-NOW load (hub now sends 20 Hz eye + 10 Hz CYD 2).

## Part 2 — review of the spec's hardware add-ons (NOT approved, nothing done)

These reverse the Nov 27 decisions (no RC522, no MCP23017). Verdicts only. Firmware works without any of them; `ENTITE_ADDON_*` = 0 and setting one to 1 stops the build on purpose.

| add-on | verdict | main risks |
|---|---|---|
| I2C on CYD 2 IO22 / IO27 | **Feasible** | IO22 and IO27 are free (CN1: IO22, IO27, 3.3 V, GND; IO22 is also on P3 next to IO35 and IO21). Not strapping pins (strapping: 0, 2, 5, 12, 15). No conflict with touch (25/32/33/36/39), TFT (2/12/13/14/15), LED (4/16/17), speaker (26), LDR (34), SD (5/18/19/23). **Never use IO21 on P3: it is the backlight.** No on-board pull-ups on IO22 / IO27: need 4.7 kΩ to **3.3 V** (most modules carry their own). Keep the bus short (< 30 cm), 100 kHz. |
| PN532 NFC (I2C) | **Feasible, medium risk** | If the module is fed 5 V, its pull-ups may go to 5 V → 5 V on ESP32 pins (not 5 V tolerant): feed it 3.3 V or check / move the pull-ups. ~100–150 mA peaks while reading: the CYD's 3.3 V regulator (AMS1117 class) also feeds the ESP32 + backlight, so brown-out risk; better a separate 3.3 V regulator from the 5 V rail. PN532 on I2C with ESP32 is known to need the IRQ line or polling with care (clock stretching): IO35 (input-only, P3) can be IRQ. Reading through 3 mm PLA with a 25 mm NTAG215: plausible (~2–3 cm range in free air), must be tested. Address 0x24, no clash with MCP23017 (0x20). |
| MCP23017 | **Feasible** | Runs at 3.3 V on the same bus. Outputs can drive a logic-level MOSFET gate directly. Uses no extra GPIO (interrupt output not needed for slow outputs). |
| A3144 hall + 4×1 mm magnets | **Feasible with care** | A3144 needs **4.5 V minimum**: at 3.3 V it is out of spec (may work, may not). Either feed it 5 V and pull the open-collector output up to **3.3 V only** (the spec's plan; needs a 5 V wire, CN1 has only 3.3 V), or use a 3.3 V part: **TI DRV5032** (1.65–5.5 V, push-pull) or **Allegro A3213** (2.4–5.5 V, omnipolar = no pole worry). Range (N35-class magnet, on-axis estimate; A3144 operate point up to 35 mT worst case): one 4×1 mm disc ≈ 37 mT at 3 mm, 20 mT at 4 mm → **reliable ≤ 3 mm**; a stack of 2 (4×2 mm) ≈ 58 mT at 3 mm, 33 mT at 4 mm → **reliable ≤ ~4 mm**. A3144 is unipolar: the south face must face the branded side. Estimates, not measured: test on a coupon. |
| Lever lights (12 V LEDs) via MCP23017 + MOSFET | **Feasible if the MOSFETs are logic-level** | The listed "5 MOSFET modules" are often IRF520 boards, which do **not** switch properly from a 3.3 V gate: check the listing; use AO3400 / IRLZ44N / D4184-type modules instead. Common ground between the 12 V and logic sides. LED current unknown (spec says "a few tens of mA"): measure. |
| Vibration motor (10 mm, ~0.1 A at 3 V) | **Feasible** | Needs a transistor (logic MOSFET or NPN with ~1 kΩ base) + **flyback diode** (1N4148 / 1N5819) across the motor + a series resistor (~18–22 Ω from 5 V) or PWM to keep ~3 V. Start current higher than run current. Mount away from the speakers; vibration noise may cover voice lines. |
| UV / cyan LED under the crystal | Feasible | One output through a transistor, LED on 5 V with ~100–150 Ω (about 20 mA; a UV LED drops ~3.2 V, too close to 3.3 V to run straight from a pin). Eye safety: no direct view of a 395 nm LED. |

### Current budget (estimates, NOT measured)
5 V rail (Mini560, 3 A continuous): 40 LEDs capped at `LED_MAX` 90/255 ≈ 0.85 A full white, 2 × MAX98357A up to ~0.6 A each on loud peaks, 2 × S3 ~0.25 A each with radio, 2 × CYD ~0.2 A each, TM1637 + misc ~0.05 A → **~2.6–2.8 A worst case today** (all white + both amps loud). Servos are on the LM2596 rail from the battery (stall ~0.7 A each).
Add-ons on 5 V: PN532 ~0.15 A, vibration ~0.15 A start, A3144 ×4 ~0.02 A, MCP23017 ~0.01 A, UV LED ~0.02 A → **+~0.35 A**; lever LEDs are on 12 V (~+0.05 A).
Battery side (3S ~11.1 V, 3 A limit): today ~1.4 A for the 5 V rail at 90 % efficiency + up to ~0.75 A servo stall ≈ 2.2 A peak; with add-ons ≈ **2.4 A peak: under the 3 A limit**. The tight spot is the **5 V Mini560: ~3.1 A in the absolute worst case** (white LEDs + loud voice + NFC read + motor). Mitigation already in firmware: LEDs capped to 30 % while a servo moves; with add-ons, also skip NFC reads / motor during full-white frames. Must be measured with a USB / clamp meter before any purchase decision.

## Open questions
For Pascal: (1) J8 early key with open traps: drop the shake (current) or shake around the open angle? (2) Add-ons: approve or keep Nov 27 decisions? (3) Lid and base screen orientation (FLIP) once mounted. (4) Clock 10:00 after first tests.
For APP: see `docs/v09-firmware-protocol.md` §6 (generator / draw order, eye states, calib confirm, J3 / J7 penalties, hint 3 contents, fake-call timing). When your `v09-case` logic is frozen, the C++ will be aligned and a JS = C++ parity test added.

## Addendum (after push): APP's `v09-case` now exists

At push time `origin/v09-case` was found at `65bf319` (APP commits dated Dec 3 15:31–15:32 EST): `js/v09/engine.js`,
`js/v09/protocol.json`, `docs/v09-protocol.md`, `case09.html`. It was not there when this work started. **APP's engine is the
source of truth**; this branch must be aligned in a follow-up pass. Differences seen in APP's `docs/v09-protocol.md` (engine.js not read yet):

| topic | APP (`v09-case`) | this branch |
|---|---|---|
| seed -> puzzles | mulberry32 with one salt per game (0x9101…0x910a) | one mulberry32 stream, my draw order |
| CAL | E5 press after ARM | any knob press |
| J5 code order | counts in line order B1→B5; ports B1 black, B2 blue, B3 green, B4 red, B5 yellow | port order (same idea, check colours) |
| J6 | wins the moment the rings read ROGUE (no E5); targets on knobs 1, 3, 4 | E5 to validate |
| J7 | a missing J2 line must be restored first; wrong pull = re-plug that jack, continue from the same step | wrong cut = replug all, restart |
| J8 | periods 4.0 / 3.2 / 2.5 s; 2nd key inside the window counts; miss = −5 s and hatches shake | 4.0 / 3.0 / 2.2 s; 1st key inside the window; no shake (traps open) |
| hit boxes | J9 digit x 2+64·i, y 70, 60×100; J10 pupil (160,132) r 40; hint x 264–316, y 4–56; CYD 1 pupil r 50 | 14+60·i, 52×90; (160,128) r 44; x ≥ 260, y < 60; r 80 |
| touch link | CYD 2 streams DOWN / MOVE / UP; the engine does all hit tests | CYD 2 sends recognised gestures |
| voices | 61 ids, tracks 201…261, gated by `VOICE_DONE` / DFPlayer BUSY | `v9_*` mp3 ids on LittleFS (the hub plays I2S mp3, there is no DFPlayer in the v0.8 plan: APP should confirm) |
| add-ons | `flags.crystal / lights / vibe`, off | `ENTITE_ADDON_*` = 0 |

Plan for the alignment pass (needs a go): port `generate(seed)` with the salts + a JS = C++ parity test, take APP's
constants / rects / rules for J5–J10, and choose one touch model (raw stream vs gestures) together with APP.
