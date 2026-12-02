// Épreuve « Bar Flip » (IDEES #19): bars glow red, green or blue. Touching a jack moves some bars one colour on
// (red → green → blue → red). Each seed has its own WIRING (which bars each jack moves), shown on CYD 2 as a map.
// Make every lit bar green. Touches add up and the order never matters: the answer is how many times (0, 1, 2) to
// touch each jack. A touch limit (optimum + 2) punishes blind tapping: at 0 the bars jump back to the start (−10 s).
// Wirings (all invertible mod 3, so exactly 1 answer):
//   spread4  — 4 bars, jack N moves bar N and its neighbours            (det −1)
//   right5   — 5 bars, jack N moves bar N and the bar to its right      (det 1)
//   skip5    — 5 bars, jack N moves bar N and the bar two to its right  (det 1)
//   ring5    — 5 bars in a ring, jack N moves its two neighbours, NOT bar N itself (det 2)
//   hop5     — 5 bars in a ring, jack N moves bar N and the bar two along (det 2)
// Exhaustive solver: all 3^n touch counts (81 or 243); exactly 1 turns every lit bar green.
import { generateWith } from './rng.js';

export const ID = 'barflip';
export const CYCLE = ['red', 'green', 'blue'], TARGET = 1, SLACK = 2;
export const WIRINGS = {
  spread4: { n: 4, reach: (j, n) => [j - 1, j, j + 1].filter((i) => i >= 0 && i < n) },
  right4: { n: 4, reach: (j, n) => [j, j + 1].filter((i) => i < n) },
  skip4: { n: 4, reach: (j, n) => [j, j + 2].filter((i) => i < n) },
  right5: { n: 5, reach: (j, n) => [j, j + 1].filter((i) => i < n) },
  skip5: { n: 5, reach: (j, n) => [j, j + 2].filter((i) => i < n) },
  ring5: { n: 5, reach: (j, n) => [(j + n - 1) % n, (j + 1) % n].sort((a, b) => a - b) },
  hop5: { n: 5, reach: (j, n) => [j, (j + 2) % n].sort((a, b) => a - b) },
};
export const reach = (p, j) => WIRINGS[p.wiring].reach(j, p.n);
export function apply(p, counts, start = p.start) {
  const b = start.slice();
  counts.forEach((x, j) => { for (const i of reach(p, j)) b[i] = (b[i] + x) % 3; });
  return b;
}
export function answers(p) {
  const out = [];
  for (let k = 0; k < 3 ** p.n; k++) out.push(Array.from({ length: p.n }, (_, j) => Math.floor(k / 3 ** j) % 3));
  return out;
}
export function isValid(p, counts) { return apply(p, counts).every((c) => c === TARGET); }
export function check(p, counts) { return isValid(p, counts.map((x) => ((x % 3) + 3) % 3)); }
export function generate(seed) {
  return generateWith(seed, 0x6f1b, 500, (g) => {
    const wiring = g.pick(Object.keys(WIRINGS)), n = WIRINGS[wiring].n;
    const counts = Array.from({ length: n }, () => g.int(3));
    const total = counts.reduce((a, x) => a + x, 0), zeros = counts.filter((x) => x === 0).length;
    if (total < 4 || total > (n === 4 ? 6 : 9)) return null;         // 4–9 touches: not one-tap, not a slog
    if (zeros > n - 2) return null;                                  // at least 2 jacks in play
    const p0 = { wiring, n };
    const start = Array(n).fill(0);
    counts.forEach((x, j) => { for (const i of reach(p0, j)) start[i] = (start[i] - x + 9) % 3; });
    for (let i = 0; i < n; i++) start[i] = (start[i] + TARGET) % 3;
    if (start.filter((c) => c === TARGET).length > 1) return null;   // at most one bar already green
    const p = { id: ID, wiring, n, start, answer: counts, budget: total + SLACK };
    return extraCheck(p) ? null : p;
  });
}
export function extraCheck(p) {
  const sols = answers(p).filter((c) => isValid(p, c));
  if (sols.length !== 1 || sols[0].join() !== p.answer.join()) return 'not unique';
  // no greedy shortcut: touching the jack under each non-green bar once must NOT solve it
  if (isValid(p, p.start.map((c) => (c === TARGET ? 0 : 1)))) return 'greedy works';
  return null;
}
