# v0.8 sandbox — batch 3 (Run A 7–9)

## 14 · Eye-Obeying Simon (`ep=simon`, 120 s)
**(a) Makes sense?** Yes. Logical: rule shown — GREEN eye = same order, RED eye = backwards. Aha: "the eye
changed colour between rounds". Exciting: attention under pressure, 3 rounds (3, 4, 4 flashes).
**(b) Solver:** per round, all 5ⁿ jack sequences; exactly 1 valid; no palindromes, so the eye always matters;
both colours appear in every game.
**(d) Human-style:** seed 1 = red 1-2-3, red 2-5-2-5, green 3-5-3-5: the backwards 4-flash round makes you think.
Wrong touch = −10 s and the round replays. Weak: ABAB sequences reverse into a shifted copy (easier).

## 8 · Safecracker (`ep=safecracker`, 120 s)
**(a) Makes sense?** Yes. Logical: press a dial to listen; clicks on the LEFT speaker only = too low, RIGHT only =
too high, a chime on both = open. Aha: "listen in the middle, halve what is left". Exciting: a lock clicking open,
a listen budget (18).
**(b) Solver:** all 20³ = 8000 settings, exactly 1 opens; halving needs ≤ 5 listens per dial (proved for all 20
targets), 15 ≤ 18 always suffices; stepping one detent at a time usually runs out.
**(d) Human-style:** the scripted halving player opened seed 1 with 9 listens left. Weak: needs left vs right to be
heard (headphones or the speaker lights); dial numbers 1–20 are shown in the sim (the real dial has none: count clicks).

## 9 · Trust the Gaze (`ep=gaze`, 90 s)
**(a) Makes sense?** Yes. Logical: two voices read 4 digits each, taking turns L1 R1 L2 R2…; both say "trust me";
the eye looks at one side first. Aha: "the eye is the key, not the voices". Exciting: two streams, one to keep.
**(b) Solver:** all 10 000 codes; exactly 1 valid; streams differ in ≥ 3 of 4 places; each stream has ≥ 3
different digits.
**Sim limit:** the browser voice cannot be sent to one side and voice clips need Pascal's go, so the streams are
interleaved, not simultaneous; each digit gets a whole-channel chirp on its side + that speaker lights up. No digit
is written on screen. On the real case each stream goes to one amp (Élec's L-only / R-only hooks).
**(d) Human-style:** UNTESTED by ear (no TTS voice in headless). Weak: on a phone speaker it is "watch which
speaker lights", i.e. visual.
