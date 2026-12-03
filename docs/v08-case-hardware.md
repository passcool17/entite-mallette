# v0.8 on the real case: hardware use, notes for Électronique

Branch `v08-case` (web sim only). **No firmware edit, no flash.** Nothing here moves a component of the approved case plan.
This lists what the 11 v0.8 trials (default order) ask of each part, so the firmware can mirror it later.

Liar (Two Voices, One Liar) was trial 2. Pascal, 2 Dec 19:55: « Retire le Menteur ». The puzzle code stays in the repo (`js/v08/ep-liar.js`, views, strings) but it is **out of the default order**. `?ep=liar` still works for debug.

## Per trial (default order, 11 trials)

| # | Trial | Parts used | Firmware impact (for later) |
|---|---|---|---|
| 1 | Code Breaker | keypad 4×4 (digits, `#` submit, `*` clear), CYD 2 log | none new: keypad + CYD 2 text |
| 2 | Next in Line | bars 1–4 show the pattern, bar 5 live from E1 (count 0–8) + E2 (colour), press E1/E2 = lock | WS2812 bar 5 driven live by the encoders |
| 3 | Jack Logic | 5 banana cables, 5 jacks, bars light the cable colour; black cable = violet bar | jack sense per socket (which cable is in which jack) |
| 4 | Word Lock | E1 picks a word (CYD 2), press E1 = try; bars 1–5 = letter feedback (green / yellow / dark); word list in the banner | CYD 2 word + list (the sim puts the list in the objective banner; on the real case the list needs CYD 2 pages or the OLED) |
| 5 | Bar Flip | jacks used as **touch pads** (no cable needed), bars change colour red → green → blue | jack "touch" = the real case needs a touch/press sense on each jack collar, or a short plug-and-pull of any cable. **Décision Élec**: which one |
| 6 | Safecracker | E1 E2 E3 = 3 dials 1–20 (the KY-040's 20 detents, Pascal: "Safecracker de 1 à 20"), press = listen, L/R clicks; all 3 open → **hatch B swings open (reward)** | SG90 B open on win; L-only / R-only click clips (tones, not voice) |
| 7 | Eye-Obeying Simon | bars flash with notes, CYD 1 eye turns GREEN (same order) or RED (backwards), jacks as touch pads | CYD 1 eye tint green / red; same jack touch sense as Bar Flip |
| 8 | Trust the Gaze | CYD 1 eye looks left/right (visual cue), both number sequences spoken in mono and listed in the banner (labeled left / right), keypad 4 digits + `#`, joystick press = replay | eye look direction; **no L/R voice pan** (Pascal: « mets le Regard … en mono ») |
| 9 | Clock Lock | bars show green lights to count, TM1637 last digit, **keys I + II together (≤ 1 s)** | key switch timing (both within 1 s) |
| 10 | Last-Second Cut | 5 cables already in, bars drain 8 → 0, clues spoken in mono (also numbered in the banner), pull one cable in the last 2 lights | jack sense (cable removed) + bar drain timing; **no L/R voice pan** (Pascal: « mets … la Dernière coupe en mono ») |
| 11 | Final Handshake | **keys I + II**, pull the black cable from jack 5, press E5, joystick press, **real TRANSMIT** (cover then lever) | TRANSMIT counts only at the last trial; before that it is the v0.7 trap (−8 s, Pascal: "Garde le piège TRANSMIT") |

ARM (blue cover, then lever) starts the one shared clock (8:00), as in v0.7.5.

## Hatches A / B (do not move hardware)

Liar was the trial that used hatches A and B as the two doors (tap = choose). With Liar out of the order, **no trial asks the player to pick a hatch**. Safecracker still opens **hatch B as a reward** on a win. The hatches stay where they are; nothing is moved. The earlier “hatch tap / lid sense” question for Liar is on hold unless Liar comes back.

## Open points for Électronique (no action taken)

1. **Jack touch (Bar Flip, Simon)**: the sim taps the jack. Real case: touch sense on the jack collar, or "plug any cable in, pull out" = one touch. Pick one.
2. **CYD 1 colour cue (Simon)**: eye tint green / red.
3. **Long texts**: the sim puts long clues in the objective banner (Pascal: "Longs textes dans la bannière, ok"). The case has no banner: the CYD 2 needs pages (joystick up/down) or the OLED. To decide later.
4. **Hatch tap (Liar)**: on hold (Liar is out of the order). Hardware stays.

## Glow (bars 1 and 5 with the voice)

Bars 1 and 5 glowing with the speaking side was wired in this web sim **for Liar only**. Liar is now out of the default order, so **that glow no longer plays in a normal run**.

Pascal has approved the same glow also outside Liar (intro, puzzles that do not use the bars, and between puzzles). The firmware lives on Élec’s branch `bot/v08-bars-glow` (c850775). The extra glow moments are not wired in this web sim yet. Gaze and Last Cut stay mono (no side pan, no side glow). **No firmware edit in this repo.**
