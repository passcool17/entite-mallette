// Épreuve 8 « Safecracker » : turn E1, E2, E3 (20 detents each) and press a dial to listen.
// Strict L / R: a click on the LEFT speaker only = too low, RIGHT only = too high, BOTH = that dial is open.
// 18 listens for the 3 dials. Exhaustive solver: all 20³ = 8000 settings, exactly 1 opens the safe; and halving
// (always listen in the middle of what is left) finds any dial in ≤ 5 listens, so 15 ≤ 18 always suffices.
import { generateWith } from './rng.js';

export const ID = 'safecracker';
export const DIALS = 3, DETENTS = 20, BUDGET = 18;
export const code = (a) => a[0] * 400 + a[1] * 20 + a[2];
export function answers() { return [...Array(DETENTS ** DIALS).keys()]; }
export function isValid(p, c) { return c === p.answer; }
export function feedback(p, dial, v) { const t = p.target[dial]; return v < t ? 'L' : v > t ? 'R' : 'LR'; }
export function generate(seed) {
  return generateWith(seed, 0x5afe, 200, (g) => {
    const target = [0, 1, 2].map(() => g.int(DETENTS));
    const start = [0, 1, 2].map(() => g.int(DETENTS));
    if (target.some((t, i) => Math.abs(t - start[i]) < 3)) return null;
    if (new Set(target).size < 3) return null;
    return { id: ID, target, start, answer: code(target) };
  });
}
export function check(p, c) { return isValid(p, c); }
export function halvingProbes(t) { let lo = 0, hi = DETENTS - 1, n = 0; for (;;) { const m = (lo + hi) >> 1; n++; if (m === t) return n; if (m < t) lo = m + 1; else hi = m - 1; } }
export function extraCheck(p) {
  const worst = Math.max(...[...Array(DETENTS).keys()].map(halvingProbes));
  if (worst * DIALS > BUDGET) return 'budget too small';
  return p.target.map(halvingProbes).reduce((a, b) => a + b) <= BUDGET ? null : 'budget';
}
