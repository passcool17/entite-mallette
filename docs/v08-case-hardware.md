# v0.8 on the real case: hardware use, notes for Électronique

Branch `v08-case` (web sim only). **No firmware edit, no flash.** Nothing here moves a component of the approved case plan.
This lists what the 12 v0.8 trials ask of each part, so the firmware can mirror it later.

## Per trial

| # | Trial | Parts used | Firmware impact (for later) |
|---|---|---|---|
| 1 | Code Breaker | keypad 4×4 (digits, `#` submit, `*` clear), CYD 2 log | none new: keypad + CYD 2 text |
| 2 | Two Voices, One Liar | **hatches A/B = the two doors** (tap = SG90 opens that hatch), CYD 1 eye, SPK-L / SPK-R, bars 1 and 5 glow with the voice (Élec glow `bot/v08-bars-glow`); bars 2–4 dark; joystick press = replay | SG90 A/B open on the player's choice (a "tap" on the real case = push on the hatch lid: needs a **lid touch/push sense**, e.g. a microswitch or hall sensor per hatch, or use joystick L/R + press as the fallback). Wrong hatch: red flash only, the hatch stays shut |
| 3 | Next in Line | bars 1–4 show the pattern, bar 5 live from E1 (count 0–8) + E2 (colour), press E1/E2 = lock | WS2812 bar 5 driven live by the encoders |
| 4 | Jack Logic | 5 banana cables, 5 jacks, bars light the cable colour; black cable = violet bar | jack sense per socket (which cable is in which jack) |
| 5 | Word Lock | E1 picks a word (CYD 2), press E1 = try; bars 1–5 = letter feedback (green / yellow / dark); word list in the banner | CYD 2 word + list (the sim puts the list in the objective banner; on the real case the list needs CYD 2 pages or the OLED) |
| 6 | Bar Flip | jacks used as **touch pads** (no cable needed), bars change colour red → green → blue | jack "touch" = the real case needs a touch/press sense on each jack collar, or a short plug-and-pull of any cable. **Décision Élec**: which one |
| 7 | Safecracker | E1 E2 E3 = 3 dials 1–20 (the KY-040's 20 detents, Pascal: "Safecracker de 1 à 20"), press = listen, L/R clicks; all 3 open → **hatch B swings open (reward)** | SG90 B open on win; L-only / R-only click clips |
| 8 | Eye-Obeying Simon | bars flash with notes, CYD 1 eye turns GREEN (same order) or RED (backwards), jacks as touch pads | CYD 1 eye tint green / red; same jack touch sense as Bar Flip |
| 9 | Trust the Gaze | CYD 1 eye looks left/right, L/R voices, keypad 4 digits + `#`, joystick press = replay | eye look direction; L-only / R-only voice clips |
| 10 | Clock Lock | bars show green lights to count, TM1637 last digit, **keys I + II together (≤ 1 s)** | key switch timing (both within 1 s) |
| 11 | Last-Second Cut | 5 cables already in, bars drain 8 → 0, pull one cable in the last 2 lights | jack sense (cable removed) + bar drain timing |
| 12 | Final Handshake | **keys I + II**, pull the black cable from jack 5, press E5, joystick press, **real TRANSMIT** (cover then lever) | TRANSMIT counts only at step 12; before that it is the v0.7 trap (−8 s, Pascal: "Garde le piège TRANSMIT") |

ARM (blue cover, then lever) starts the one shared clock (8:00), as in v0.7.5.

## Open points for Électronique (no action taken)
1. **Hatch tap (Liar)**: the sim taps the hatch lid. The real case needs a way to "choose" a hatch: lid push sense, or joystick left/right + press (already wired). Pick one.
2. **Jack touch (Bar Flip, Simon)**: the sim taps the jack. Real case: touch sense on the jack collar, or "plug any cable in, pull out" = one touch. Pick one.
3. **CYD 1 colour cue (Simon)**: eye tint green / red.
4. **Long texts**: the sim puts long clues in the objective banner (Pascal: "Longs textes dans la bannière, ok"). The case has no banner: the CYD 2 needs pages (joystick up/down) or the OLED. To decide later.
5. Glow (bars 1/5 with the voice) still waits for Pascal's OK outside Liar.

## Glow (bars 1 and 5 with the voice)

Pascal has approved the speaker glow on bars 1 and 5 also outside Liar (intro, puzzles that do not use the bars, and between puzzles). The firmware lives on Élec’s branch `bot/v08-bars-glow` (c850775). This web sim already glows bars 1 and 5 during Liar. The extra glow moments are not wired here yet. **No firmware edit in this repo.**
