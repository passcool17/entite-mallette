# v0.8 sandbox — round 3 (Pascal GO, "améliorer ou remplacer cela", relayed by Chef, on the round-2 WEAK list)

Sandbox only. Local v08 has the same commits (not pushed). v0.7.5 stays live. No merge.

## 1. Order — no two jack-heavy épreuves side by side
Jack-heavy = the jacks are the main input: Jack Logic, Bar Flip, Eye-Obeying Simon, Last-Second Cut.
(Final Handshake uses one cable pull among 5 different moves → mixed, not jack-heavy.)

Smallest change to Pascal's Run A order: **one swap of neighbours 7 ↔ 8** (Simon and Safecracker).

| # | Before | Now |
|---|---|---|
| 1 | Code Breaker | Code Breaker |
| 2 | Two Voices, One Liar | Two Voices, One Liar (bars 1/5 still free, speaking-side glow only) |
| 3 | Next in Line | Next in Line |
| 4 | Jack Logic (jacks) | Jack Logic (jacks) |
| 5 | Word Lock | Word Lock |
| 6 | Bar Flip (jacks) | Bar Flip (jacks) |
| 7 | Eye-Obeying Simon (jacks) | **Safecracker** |
| 8 | Safecracker | **Eye-Obeying Simon** (jacks) |
| 9 | Trust the Gaze | Trust the Gaze |
| 10 | Clock Lock | Clock Lock |
| 11 | Last-Second Cut (jacks) | Last-Second Cut (jacks) |
| 12 | Final Handshake | Final Handshake |

Jacks now at 4, 6, 8, 11 — never adjacent. No other swap of one neighbour pair fixes it: 5↔6 makes 4–5 adjacent, 6↔7 keeps 6–7 adjacent… only 7↔8 works with a single swap.

## 2. Bar Flip — 202 distinct answers (was 20)
Each seed now has its own **wiring** (which bars each jack moves), shown on CYD 2 as a map ("Jack 2 → 1+3"):
spread4 (bar + neighbours, 4 bars), right4, skip4, right5, skip5, ring5 (5 bars in a ring, a jack moves the two bars
BESIDE it, not its own), hop5 (ring, own bar + two along). Every wiring is invertible mod 3 → exactly 1 answer.
Random start colours (at most one already green), 4–9 touches needed (at least 2 jacks), greedy "touch each wrong bar
once" never works, touch limit = optimum + 2.
Seeds 0..9999: **202 distinct touch-count answers, 440 distinct (wiring + answer) puzzles**, max 19 rerolls (< 2 ms).
Sense gate: still one rule (touch = advance the wired bars), but the wiring changes, so you must read the map and
think (ring5 is the aha: your own bar does not move). Not replaced.

## 3. Word Lock — harder, never opens before try 3 for a sensible player
- 10 look-alike words (was 8): each shares ≥ 5 "points" (green 2, yellow 1) with a base word.
- New check, exhaustive: along EVERY sensible path (only guesses that keep the 3-try guarantee) the lock opens on try 3,
  never on try 1 or 2. Still fair: always solvable in 3 (game tree), never guaranteed in 2, 2..7 safe first picks.
- Measured over seeds 0..9999 (`node tests/v08-wordlock-tries.mjs 10000`, log r3/wordlock-tries.txt):

| Strategy | Avg tries | Distribution |
|---|---|---|
| sensible: guarantee-keeping guess, prefers a still-possible word, ties alphabetical | **3.000** | 3: 10 000 |
| anySafe: random guarantee-keeping guess (20 samples/seed) | **3.000** | 3: 200 000 |
| reckless: random still-possible word (20 samples/seed) | 2.462 (fail counted as 3) | 1: 19 961 · 2: 67 723 · 3: 70 401 · **fail: 41 915 (21 %)** |

  So luck can open it early only for a reckless guesser, who then runs out of tries 1 time in 5.

## 4. Word Lock — zero rerolls at runtime
`tools/build-wordlock.mjs` precomputes valid (list, secret) sets offline with the same checks → `js/v08/wordlock-sets.js`
(659 sets, 567 distinct lists, 67 distinct secrets, each secret ≤ 20 sets ≈ 3 % — capped so no word dominates; 22 KB).
`generate(seed)` = one seeded pick, 0 rerolls. Start time: **≤ 0.2 ms in Chrome** (measured `G.genMs`, timer
resolution 0.1 ms), node max 1.4 ms; before: avg 9.6 ms, up to 902 rerolls.
POOL order is frozen (sets are POOL indices): append words only, then rebuild.

## 5. French later (plan only, no FR list now)
- Mechanic is language-free: per-letter feedback on 5 bars, word picked from a shown list (no spelling input).
- FR pool: common Québec French 5-letter words, 5 different letters, shown UPPERCASE WITHOUT accents (CYD fonts; the
  game compares folded letters: É/È/Ê→E, À/Â→A, Ç→C, Î→I, Ô→O, Û/Ù→U). Drop words whose folded form collides with
  another word (PÊCHE/PÉCHÉ) or that need the accent to be understood.
- Separate files per language: `wordlock-pool-fr.js` + `wordlock-sets-fr.js`, built by the same tool with `--lang fr`;
  the solver test and the tries test run unchanged on the FR sets. Texts go to `strings/fr.json` only at the end.
- Bar Flip, the order and every other mechanic carry over as-is (colour names already in strings).

## Proofs
- `node tests/v08-solvers.mjs 2500 all {0,2500,5000,7500}` → 4 × V08-SOLVERS PASS, all 12, exactly 1 valid input per seed.
- Live (GitHub Pages) play, 12 × seeds 1, 3 × 412x915 + 915x412: all Defused, 0 taps < 44 px, 0 scroll, console clean.
- Live layout audit (debug off + on): 915x412 0/48 scroll (24 debug off, 24 debug on), 412x915 0 scroll / 0 x-overflow.
