# v0.8 sandbox — batch 4 (Run A 10–12)

## 17 · Clock Lock (`ep=clocklock`, 90 s)
**(a) Makes sense?** Yes. Logical: count every GREEN light (lights, not bars) → a digit; turn keys I and II together
(within 1 s) when the timer's last digit shows it. Aha: "the timer is the dial". Exciting: you wait for the real
countdown, hands on the keys; the digit comes back every 10 s.
**(b) Solver:** all 10 digits; exactly 1 valid. Decoys: number of green bars ≠ answer, every other colour's light
count ≠ answer, total lights ≠ answer.
**(d) Human-style:** seed 1: 4 + 3 green = 7 (2 green bars, 4 blue lights as decoys). ~15 s plus the wait. Weak: the
LEDs are small at 412 px (countable, but squint-y); possibly "too easy" — it is a breather before the finale.

## 1 · Last-Second Cut (`ep=lastcut`, 90 s)
**(a) Makes sense?** Yes. Logical: 3 clues from the left / right voices, each rules cables OUT; one survives.
Aha: "not next to green, not green… only jack 2 is left". Exciting: all bars drain from 8; pull only on the last 2.
**(b) Solver:** inputs = 5 cables × {too early, in the window, too late}; exactly 1 valid; every clue needed.
**Sense fix made:** the answer was the cable named in a clue 60 % of the time (learnable trick) → now ~34 %.
**(d) Human-style:** seed 1 took ~20 s to deduce, then the wait for the window (≤ 10 s cycle, 2.5 s window).
Early pull of the right cable = "Too early −10 s"; it re-plugs. Weak: middle jacks are the answer more often
(1354 vs 729 in 5000 seeds for jack 3 vs jack 1).

## 18 · Final Handshake (`ep=handshake`, 90 s)
**(a) Makes sense?** Yes. Logical: 4 moves (keys, cable, E5, TRANSMIT), 3–4 order clues ("comes right before",
"is not last"…), one order. Aha: "TRANSMIT is not last, so the cable must be". Exciting: everything on the case,
a green bar per right move, a wrong move resets all.
**(b) Solver:** all 24 orders; exactly 1 valid; every clue needed.
**(d) Human-style:** seed 1 ~20 s to deduce (E5 → keys → TRANSMIT → cable). Weak: 3-clue seeds are on the easy side
for a finale; the keys need two taps within 1 s on a phone.
