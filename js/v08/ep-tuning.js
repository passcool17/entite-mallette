// Épreuve 4 « Tuning Fork » : the LEFT speaker holds a reference tone, the RIGHT speaker plays your tone (E4).
// Strict L / R: each tone uses one whole channel. Where the two meet you hear a wobble (beats = |f1 − f2| per s);
// turn E4 until the wobble stops, press E4 to lock in.
// Exhaustive solver: all 20 detents; exactly 1 has zero beats, every other detent beats at ≥ 7 per second.
import { generateWith } from './rng.js';

export const ID = 'tuning';
export const DETENTS = 20, BASE = 294, STEP = 7;      // Hz; 7 Hz apart = a clear wobble one detent away
export const freq = (i) => BASE + STEP * i;
export function answers() { return [...Array(DETENTS).keys()]; }
export const beats = (p, i) => Math.abs(freq(i) - p.ref);
export function isValid(p, i) { return beats(p, i) < 0.5; }
export function solve(p) { return answers().filter((i) => isValid(p, i)); }
export function generate(seed) {
  return generateWith(seed, 0x70f4, 200, (g) => {
    const k = 3 + g.int(DETENTS - 6);
    const start = g.int(DETENTS);
    if (Math.abs(start - k) < 5) return null;               // you have to search for it
    return { id: ID, ref: freq(k), start, answer: k };
  });
}
export function check(p, i) { return isValid(p, i) && solve(p).length === 1; }
export function extraCheck(p) {
  const m = Math.min(...answers().filter((i) => i !== p.answer).map((i) => beats(p, i)));
  return m >= 6 ? null : 'neighbour beats too slow';
}
