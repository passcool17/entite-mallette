# v0.8 sandbox — round 2 (Pascal GO Dec 2 10:00: "améliorer ou remplacer cela")

## Replaced
| Slot | Was | Now | Why |
|---|---|---|---|
| 5 | Tuning Fork (ear only: find the detent where the wobble stops) | **Word Lock** (IDEES #10 "Wordle Dials", L5 C4 E4 D4 — best-scored unused idea) | Pure deduction, no ear, no pan. 8 look-alike words on CYD 2, 3 tries, bars 1–5 give green / yellow / dark per letter. Thinking matters: the solver proves a perfect player ALWAYS wins in 3, NEVER guaranteed in 2, and 2–5 of the 8 first picks keep the guarantee (the others lose it). Adapted: E1 picks a whole word from the list (dialling 5 letters on 5 encoders is slow and the list is what makes it logic). |
| 6 | Blackout Maze (memorise 3 s, then grope in the dark; the trail made it easy) | **Bar Flip** (IDEES #19, L4 C4 E3 D3 — the only other pure-logic unused idea; #6/#7/#8 are ear puzzles, #5/#16 are pan) | Lights-Out on bars 1–4, 3 colours (red → green → blue). Touch jack N = bar N and its neighbours move one colour. Order never matters, only touch counts → exactly 1 answer among 81 (matrix invertible mod 3, det −1). Bar 5 counts the touches left (optimum + 2); at 0 the bars reset (−10 s), so blind trial is punished. Aha: bar 1 only feels jacks 1–2, bar 4 only jacks 3–4. No memory, no trail. |

Old files `ep-tuning.js` / `ep-maze.js` are kept (not deleted), just not wired.

## Improved
- **Jack Logic**: time = 60 + 15 s per rule (4 rules 120 s, 5 → 135 s, 6 → 150 s).
- **Final Handshake**: 5 moves (keys, cable, E5, **joystick**, TRANSMIT) → 120 orders; 4–5 clues, every clue needed, never 3; at most 1 "not first/not last" clue, at most 2 "right before". Clues shortened ("The cable comes right before E5").
- **Two Voices, One Liar** (Électronique, branch bot/v08-bars-glow 9c0edfd): bars 1 and 5 have no game role; the sim glows bar 1 teal while the LEFT channel speaks, bar 5 for the RIGHT, both for the mono narrator; bars 2–4 stay dark. The glow follows the sound, never the truth.
- **Landscape**: `fitLandscape()` (sandbox.js) tries rule box right/left × 3 compaction levels (spacing/text only, buttons stay ≥ 44 px) and keeps the first layout with 0 scroll. Debug answer moved into the header.

## Main game (v08 branch, local)
- Seed 16 "Simon wrong-jack": **test bug, not a game bug.** Round 2 of seed 16 is the reversed round (series 3-3-4 → answer 4-3-3). fullrun's "wrong jack" was `(seq[0]+1) % 5` = jack 4 = the right first jack of the reversed round, so the game correctly accepted it. Fix in tests/fullrun.mjs: the wrong jack is `(firstWant+1) % 5` with `firstWant = reversed ? seq[len-1] : seq[0]`.

## Proofs
- `node tests/v08-solvers.mjs 10000` → PASS, all 12 (exactly 1 valid input per seed / per round).
- Layout audit (measure.mjs): 12 épreuves × seeds 1, 3 × debug off/on → 915x412: 0/48 scroll; 412x915: 0 scroll, 0 x-overflow; console clean.
- Live play (play-all.mjs): 12 × seeds 1, 3 × both sizes, all Defused after a wrong move, 0 tap targets < 44 px, console clean.
- Main game fullrun `--qa`, seeds 0–38 in 8 chunks of ≤5 (logs /workspace/qa/entite-mallette/v0.8/fullrun-0-38/): FULLRUN PASS in all 8, 3019 checks PASS, 0 FAIL (seed 16 included).
