# v0.8 sandbox — batch 2 (Run A 4–6)

Same rule as batch 1: pure generator + EXHAUSTIVE solver over every possible player input; a seed is rerolled
unless exactly 1 input is valid. `node tests/v08-solvers.mjs 10000` → PASS (seeds 0–9999, all 12 épreuves).
Side cues: whole LEFT or whole RIGHT channel only (Web Audio pan −1 / +1), never a partial level.
"Human-style play" below = I solved seeds 1–3 by hand from the text the player sees, and a scripted player
did one wrong move + the right answer on the live page. I could NOT listen (headless, muted): every ear-only
judgement is marked untested.

## 12 · Jack Logic (`ep=jacklogic`, 120 s)
**(a) Makes sense?** Yes. Logical: 4–6 rules about 5 coloured cables in 5 jacks (next to, not next to, left of,
at an end, not at an end, between, not in jack N). Aha: "blue is left of yellow and yellow sits between red and
blue, so it goes blue → yellow → red". Exciting: the bars take each cable's colour as you plug.
**(b) Solver:** all 120 arrangements; kept only if exactly 1 obeys every rule (v0.7 allowed 2) and every rule is
needed (removing any one leaves ≥ 2); at most one "not in jack N".
**(c) Sandbox:** tap a cable port, then a jack (swap if taken); tap a jack to unplug; checked when all 5 are in.
**Cable-anchor fix:** cables are drawn from the MEASURED centre of each port to the MEASURED centre of its jack,
inside one box, and redrawn on every resize → separate wires at 412×915 and 915×412 (no shared point).
Main game too (`js/app.js`, landscape branch of `cablePath`): every cable used to pass through the same hinge
point; now each cable gets its own lane. Checked at 915×412 and 1024×657 (`qa/…/v0.8/cables/after-*`).
**(d) Human-style:** seed 1 (4 rules) took me ~1 min: P B Y R G. Seed 3 has 6 rules, ~2 min. Not a guess, fair.
Weak: 120 s may be short for 6-rule seeds; "somewhere between" needs a careful read.

## 4 · Tuning Fork (`ep=tuning`, 90 s)
**(a) Makes sense?** Mostly. Logical: the left speaker holds a note, the right speaker plays yours (E4); where they
are close you hear a wobble that slows as you get closer. Aha: "silence (a steady note) is the answer".
Exciting: ear-driven. **Weak: it is ear skill, not reasoning** (the sense gate scored it C4 because of the aha).
**(b) Solver:** all 20 detents (294 Hz + 7 Hz steps); exactly 1 gives zero beats; every other detent beats ≥ 7 per
second; the start is ≥ 5 detents away.
**(d) Human-style:** UNTESTED by ear. Risk: far from the answer it sounds like two notes, not a wobble; the wobble
only appears within 2–3 detents. On headphones the wobble is binaural (softer). No visual help on purpose.

## 15 · Blackout Maze (`ep=maze`, 120 s)
**(a) Makes sense?** Yes, borderline (memory + inference). Logical: 3 s look, then dark; bumps reveal walls.
Aha: "that click on my left means the corridor turns right". Exciting: dark, the clock runs, a peek costs 5 s.
**(b) Solver:** every simple route from the start through open passages is enumerated: exactly 1 reaches the
exit (perfect maze, 24 passages for 25 cells), route ≥ 12 moves (12–22). Joystick shows all 4 arrows (all matter).
**(d) Human-style:** the 3 s look is enough to remember the first 4–5 moves, then you feel your way; a peek fixes it.
Seed 1 (14 moves) felt fair. Side bumps click L-only / R-only; up/down bumps are high/low on both (strict rule).
Weak: a visited-cell trail stays lit (it helps; remove it if too easy).
