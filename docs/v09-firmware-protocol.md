# Entité v0.9 — firmware game state and ESP-NOW protocol (for APP)

Branch `bot/v09-case-fw` (firmware bot), Dec 3 2026. Source of truth for the rules: the spec
`docs/v09-proposition-pascal-go-2026-12-03.md` (Pascal go Dec 3 15:06, "ok go"). **This is a PROPOSAL, now superseded where it differs from APP's `v09-case` (`65bf319`, `docs/v09-protocol.md`, `js/v09/engine.js`)**: see `docs/v09-firmware-report.md` addendum. APP's
`v09-case` branch (logic + simulator) did not exist when this was written, so nothing here is checked against APP's JS yet.
When APP freezes its logic, the C++ in `firmware/libraries/EntiteV09/src/EntiteV09.h` must be aligned and a JS = C++
parity test added (like `tools/test_game.sh` for v0.6).

No stereo puzzle (Pascal, Dec 2). No Liar trial. Every voice is mono (both speakers).

## 1. Switch and versions

- `ENTITE_V09` (EntiteLink.h, default 1): the 4 boards run v0.9. `0` = old 12-step game (still compiles, `tools/build_all.sh` checks both).
- `LINK_VER = 3`: boards with v2 are ignored (header `ver` check). **Flash all 4 boards together.**
- Add-on flags `ENTITE_ADDON_I2C / HALL / VIBRO / LEVER_LIGHTS` = 0. Setting one to 1 stops the build (`#error`): no add-on code, not approved.

## 2. Phases (`v09::Phase`, sent in `Cyd2v9.phase`)

| value | phase | clock | what ends it |
|---|---|---|---|
| 0 | IDLE | — | — |
| 1 | BRIEF | stopped (10:00) | voice `v9_brief` ends -> ARM, or ARM lever up (skips) |
| 2 | ARM | stopped | ARM lever up (must go down first if it was up at boot) |
| 3 | CALIB | runs | any knob press: all knobs = A (KY-040 are relative, no absolute position) |
| 11..20 | J1..J10 | runs | game solved, then its "after" line, then the next intro |
| 30 | TWIST | runs | after J6: `v9_twist` -> J7 |
| 31 | FAKECALL | runs | after J7: `v9_fakecall`, then 8 s without TRANSMIT -> J8. TRANSMIT pulled: −8 s, `v9_fakecall_pulled` -> J8 |
| 40 | WIN | frozen | joystick press or 60 s -> new run |
| 41 | LOSE | 0:00 | same |
| 50 | BENCH | — | serial TEST / TESTALL |

Order: BRIEF -> ARM -> CALIB -> J1 J2 J3 J4 J5 J6 -> TWIST -> J7 -> FAKECALL -> J8 J9 J10 -> WIN. Clock 10:00 (`TIME_S`, "to tune after first tests").
TRANSMIT lever before J10 (CALIB, games, TWIST): −8 s + `v9_tx_early`. While a solved game's "after" line plays, that game takes no input (no double solve).

Penalties: wrong answer −5 s (`PEN_S`). J3 wrong note = round restarts, no time. J4 map flash −5 s (max 2). J7 replay −5 s. Hints: level 1 free, 2 = −15 s, 3 = −30 s (`HINT_COST`), each level once per game.

Fragments (CYD 2, 4 s, big coloured digit): after J2 violet, J4 blue, J6 green, J8 red. Trap A opens after J5 (key I), trap B after J7 (key II). J5 wrong code: keypad locked 3 s + trap A shakes.

## 3. Messages (EntiteLink.h)

All structs are packed. Legacy v2 types (PING 1, PONG 2, S3B_IN 10, S3B_CMD 11, EYE 20, CYD2_STATE 30, TOUCH 40, BENCH 50, LOG 60) are unchanged; the 2nd S3 still uses S3B_IN / S3B_CMD only.

### EYE9 = 21, hub -> CYD 1, every 50 ms (`Eye9`, 26 bytes)
`state` (v09::EyeState: 0 calm, 1 watch, 2 angry, 3 second eye, 4 dying, 5 escaped), `shape` (v09::EyeShape: 0 eye, 1 letter, 2 sonar, 3 columns, 4 cross, 5 twin), `flags` (1 heartbeat, 2 blink, 4 tremble, 8 twin, 16 approach, 32 arrow, 64 fused, 128 ping), `level` (voice level 0..255), `gazeX/gazeY` (−100..100; J4 = toward the hatch), `letter` + `letterCol` (J1), `col[5]` 0..8 + `colTarget[5]` (0xFF = noise column, J6), `crossPeriodMs` + `crossPhaseMs` (J8; phase 0 = full cross; 0xFFFF = not spinning), `sonarDots/sonarTotal` (J3).

Eye state by phase (`v09::eyeStateFor`): calm (brief, arm, calib, J1–J3), watch (J4–J6), angry (error flash, twist, fake call), second eye (J7–J10), dying (win), escaped (lose). APP: please confirm or send yours.

### CYD2_V9 = 31, hub -> CYD 2, every 100 ms (`Cyd2v9`, 93 bytes)
`view`: 0 blank, 1 ARM (lever arrow), 2 CALIB (letters + "A" under each), 3 LETTERS (J1, J6, J10 step 1; `marks[i]` 1 = green), 4 RINGS (J2; `marks[b]` = colour+1 of a filled ring), 5 DOTS (J3 notes 4 per round, J8 turns 3), 6 MAZE (J4; 7×7, `walls` bits N1 E2 S4 W8, `fog` 1 = only the 3×3 around the player), 7 CODE (J5 typed digits, lock X), 8 EYE2 (J7, twist, fake call, J10 hold target), 9 TRACE (J8 step 1; `marks[0]` vertical done, `marks[1]` horizontal done), 10 DIGITS (J9; `digit[s]`/`digitCol[s]`, 0xFF = gone, yellow = the fake), 11 FRAG (`digit[0]`, `digitCol[0]`), 12 END (time used + one bulb per hint), 13 LOSE.
`flags`: 1 hint icon, 2 keypad locked, 4 error, 8 ok, 16 holding (J10), 32 clear trace. `timeLeft` is never drawn (spec: no clock on screens).
Screens show letters, digits and symbols only, no sentences (spec).

### TOUCH9 = 41, CYD 1 or CYD 2 -> hub (`Touch9`, 10 bytes)
`kind` 1 tap, 2 hold start, 3 hold end, 4 stroke, 5 hint ("?" icon), `vertical` (strokes), `seq`, `x/y` (screen px, landscape 320×240), `len` (stroke length). Each event is sent 3 times with the same `seq`; the hub drops repeats per source.
Gesture rules (`v09::Gesture`, shared and tested): a press ends after 200 ms with no reading (resistive flicker); tap ≤ 400 ms and ≤ 24 px; hold = 350 ms inside the target circle (J10 pupil centre 160,128, r 44 + 12 margin); vertical stroke h ≥ 144 px and w ≤ h/3; horizontal w ≥ 192 px and h ≤ w/3; hint icon hit box x ≥ 260, y < 60.
CYD 1 sends only taps near the eye centre (optional pupil tap: hub blinks + `v9_eye_tap`, at most every 20 s).

## 4. Per-game state the hub keeps (EntiteV09.h)

`Run makeRun(seed)` (mulberry32, same generator as the web games; **the draw order is mine, not APP's**): word1 OCEAN + shuffled letter order; J2 port per bar (white LED count = port number); J3 two rounds of 4 notes (C D E G A, no note twice in a row); J4 7×7 maze, start/hatch; J5 4 of 5 colours blink 1–9 times, code in port order; J6 ROGUE with holes at positions 2 and 5 (R_GU_); J7 ping order; J8 periods 4000/3000/2200 ms (×1.5 with hint 3), window ±300 ms, both keys < 1 s apart, keys back upright between turns; four fragment digits; J9 fake yellow digit + slot shuffle + bar colour order, code = fragments in bar-colour order, one bar off every 6 s (bar 4 first); J10 EUGOR.

## 5. Voice ids (LittleFS `/v/<id>.mp3`, ≤ 31 chars). PROPOSAL, English first

`v9_brief`, `v9_arm_cue`, `v9_arm`, `v9_calib`, `v9_j1_intro` … `v9_j10_intro`, `v9_j1_after` … `v9_j10_after`, `v9_jN_h1`, `v9_jN_h2`, `v9_jN_h3` (N = 1..10), `v9_j3_round2`, `v9_j7_wrong`, `v9_j8_core`, `v9_j8_early`, `v9_j8_apart`, `v9_j10_hold_cue`, `v9_j10_hold`, `v9_j10_lost`, `v9_twist`, `v9_fakecall`, `v9_fakecall_pulled`, `v9_tx_early`, `v9_eye_tap`, `v9_lose`. Hints that spell letters / digits reuse `lettre_x` / `chiffre_n`. Lines without text in the spec (calib, arm cue, j8_early/apart, j10_hold/lost, eye_tap) need text from APP / Pascal. Missing files are counted (serial VOIX) and the game goes on.

## 6. Questions for APP (blocking parity)

1. Your `makeRun` draw order and generator for v0.9 (so C++ = JS for the same seed), or adopt mine.
2. Eye state per phase (table §3) and the 6 looks.
3. J8 "key too early: the trap shakes": both traps are OPEN at J8 (keys taken). The firmware does NOT shake (a shake drives the servo to the closed angle). OK to drop, or shake around the open angle?
4. CALIB step: is "any knob press" the confirm, and is there a voice for it?
5. J3 wrong note: round restart only (no −5 s)? J7 wrong cable: restart with replug (no −5 s)?
6. Hint 3 contents for J2, J4, J6, J7 (I used: J4 = whole map 2 s, others voice only).
7. Fake-call timing: 8 s counted from the END of the call line.
