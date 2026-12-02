// Épreuve 6 « Bar Flip » (IDEES #19, replaces Blackout Maze): bars 1–4 each glow red, green or blue.
// Touching jack N moves bar N AND its neighbours one colour on: red → green → blue → red. Make all four bars green.
// Bar 5 counts the touches you have left; run out and the bars jump back to the start (−10 s).
// Touches add up and the order never matters, so the answer is HOW MANY TIMES to touch each jack (0, 1 or 2).
// Exhaustive solver: all 3^4 = 81 touch counts; exactly 1 turns every bar green (the touch matrix is invertible mod 3, det = −1).
import { generateWith } from './rng.js';

export const ID = 'barflip';
export const N = 4, CYCLE = ['red', 'green', 'blue'], TARGET = 1, SLACK = 2;
export const reach = (j) => [j - 1, j, j + 1].filter((i) => i >= 0 && i < N);
export function apply(start, counts) {
  const b = start.slice();
  counts.forEach((x, j) => { for (const i of reach(j)) b[i] = (b[i] + x) % 3; });
  return b;
}
export function answers() {
  const out = [];
  for (let k = 0; k < 3 ** N; k++) out.push(Array.from({ length: N }, (_, j) => Math.floor(k / 3 ** j) % 3));
  return out;
}
export function isValid(p, counts) { return apply(p.start, counts).every((c) => c === TARGET); }
export function check(p, counts) { return isValid(p, counts.map((x) => ((x % 3) + 3) % 3)); }
export function generate(seed) {
  return generateWith(seed, 0x6f1b, 500, (g) => {
    const counts = Array.from({ length: N }, () => g.int(3));
    const total = counts.reduce((a, x) => a + x, 0);
    if (total < 4 || total > 6) return null;                       // 4–6 touches: not one-tap, not a slog
    if (counts.filter((x) => x === 0).length > 1) return null;     // at most one jack left alone
    const start = [0, 0, 0, 0];
    // start = target − A·counts (mod 3)
    counts.forEach((x, j) => { for (const i of reach(j)) start[i] = (start[i] - x + 9) % 3; });
    for (let i = 0; i < N; i++) start[i] = (start[i] + TARGET) % 3;
    if (start.filter((c) => c === TARGET).length > 1) return null;  // at most one bar already green
    const p = { id: ID, start, answer: counts, budget: total + SLACK };
    return extraCheck(p) ? null : p;
  });
}
export function extraCheck(p) {
  const sols = answers().filter((c) => isValid(p, c));
  if (sols.length !== 1 || sols[0].join() !== p.answer.join()) return 'not unique';
  // no greedy shortcut: touching the jack under each non-green bar once must NOT solve it
  if (isValid(p, p.start.map((c) => (c === TARGET ? 0 : 1)))) return 'greedy works';
  return null;
}
