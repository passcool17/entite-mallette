# v0.8 sandbox — batch 1 (Run A 1–3)

Rule for every épreuve: pure generator + EXHAUSTIVE solver (every possible player input is tried; the seed is
rerolled unless exactly 1 input is valid). Test: `node tests/v08-solvers.mjs 10000` (in `npm run qa` with 2000).
Side cues are strict: WHOLE left amp or WHOLE right amp (Web Audio pan −1 / +1 only), never a partial level.

## 11 · Code Breaker (`ep=codebreaker`)
**(a) Makes sense?** Yes. Logical: it is Mastermind with 3 logged tries, a known rule. Aha: "472 has one right in
place and 154 too… so 4 is the shared one". Exciting: you type the code ONCE; a wrong code locks the keypad 3 s and costs 10 s.
**(b) Solver:** inputs 000–999 (1000). Valid = 3 different digits AND every logged try gives the same ●/○.
Generator keeps a seed only if exactly 1 code fits, it is the secret, and every one of the 3 lines is needed
(any 2 lines leave ≥ 2 codes). At most one "nothing right" line.
**(d) Human-style play:** seed 1 (154 ●○ / 472 ●○ / 538 ○ → 457) took me about a minute of real thinking.
Seed 2 is easier (two ●● lines). Seed 3 (349 ● / 609 ●○ / 462 ●○ → 269) is the hard end: 90 s may feel tight
for a first-timer. Not boring, not a guess. Weak: the ● / ○ legend is text on the base; on the real box CYD2 must show it.

## 2 · Two Voices, One Liar (`ep=liar`)
**(a) Makes sense?** Yes. Logical: exactly one voice lies, one door is safe. Aha: "if the left voice told the truth,
the right one would be honest too — impossible, so left lies". Exciting: voices come from two sides of the case.
**Sense fix made:** the line "door X is safe, and the other voice tells the truth" was removed: with one liar it can
only be said by the liar, so it was a giveaway once spotted (it was in ~55 % of puzzles).
**(b) Solver:** inputs = door A / door B. Worlds = liar {L, R} × safe {A, B}; a world fits when each line's truth
equals its speaker's honesty. Kept only if exactly 1 world fits (one liar AND one door), at least one line is about
the other voice, and neither line alone fixes the door (both voices needed). 8 line pairings, ~25 % each liar/door combo.
**(d) Human-style play:** seed 1 (L "Door B is safe." / R "Either the other voice is lying, or door B is safe." → A)
needs one "suppose…" step, ~30–40 s. Good. Weak: always "one plain line + one line about the other voice"; after
5+ plays the pattern is learnable. Stereo: each voice gets a whole-channel chirp (L or R) + speaker pulse + its bubble;
the browser voice itself (speechSynthesis) cannot be panned, so on hardware the clip must go to one amp only.

## 13 · Next in Line (`ep=nextinline`)
**(a) Makes sense?** Yes. Logical: bars 1–4 show a count and a colour; two separate patterns. Aha: "the count goes
−3, +2, −3… so +2". Exciting: bar 5 lights live as you turn E1 / E2, then you commit with a press.
**(b) Solver:** inputs = count 0–8 × 5 colours (45). Valid = some count rule of the family (step ±1..3,
pairs ±1..3, zigzag x≠y in −3..3) fits bars 1–4 and predicts it, AND some colour cycle (1–3 different colours)
fits and predicts it. Kept only if exactly 1 input is valid. Rule types are drawn evenly (step / pairs / zigzag).
**(d) Human-style play:** seeds 1–4 each took 10–30 s. Seed 3 (5, 2, 4, 1 → 3; red/green → red) is the best one.
Weak: the colour half is easy (always an alternating 2- or 3-cycle). Could be a touch "too easy" as an opener.

## Batch-1 fixes (Dec 2)
- Liar: 2 more line kinds ("Either the other voice is lying, or door X is a trap." / "The other voice is lying, and
  door X is a trap."), 6 kinds now, both lines can talk about the other voice → harder to learn the pattern.
- Next in Line: 3-colour cycles now twice as likely as 2-colour cycles.
- Code Breaker (and all puzzles) in landscape: rule text above the controls, actions under the lid → no scroll at
  915×412 for 6/12 puzzles (measured with the debug line on); the other 6 scroll 12–74 px with it on.
