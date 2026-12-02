// Épreuve 14 « Eye-Obeying Simon » : bars flash a sequence (with notes). The eye's colour says how to answer:
// GREEN = same order, RED = reverse order. 3 rounds (3, 4, 4 flashes); the eye can change between rounds.
// Touch the jacks under the bars. Exhaustive solver, per round: all 5^n jack sequences; exactly 1 is valid,
// and the other rule would give a different answer (no palindromes), so the eye always matters.
import { generateWith } from './rng.js';

export const ID = 'simon';
export const BARS = 5, LENS = [3, 4, 4], ROUNDED = true;
export const expected = (r) => (r.eye === 'green' ? r.seq.slice() : r.seq.slice().reverse());
export function answers(p, ri) {
  const n = p.rounds[ri].seq.length, out = [];
  for (let k = 0; k < BARS ** n; k++) { const s = []; let x = k; for (let i = 0; i < n; i++) { s.push(x % BARS); x = Math.floor(x / BARS); } out.push(s); }
  return out;
}
export function isValid(p, seq, ri) { const e = expected(p.rounds[ri]); return seq.length === e.length && seq.every((v, i) => v === e[i]); }
export function generate(seed) {
  return generateWith(seed, 0x5e10, 500, (g) => {
    const rounds = LENS.map((n) => {
      const seq = [g.int(BARS)];
      while (seq.length < n) { const v = g.int(BARS); if (v !== seq[seq.length - 1]) seq.push(v); }
      return { seq, eye: g.pick(['green', 'red']) };
    });
    if (!rounds.some((r) => r.eye === 'green') || !rounds.some((r) => r.eye === 'red')) return null;
    if (rounds.some((r) => r.seq.join() === r.seq.slice().reverse().join())) return null;   // cue must matter
    const p = { rounds };
    for (let i = 0; i < rounds.length; i++) if (answers(p, i).filter((s) => isValid(p, s, i)).length !== 1) return null;
    return { id: ID, rounds, answer: rounds.map(expected) };
  });
}
export function check(p, seq, ri) { return isValid(p, seq, ri); }
export function extraCheck(p) {
  for (const r of p.rounds) { const other = r.eye === 'green' ? r.seq.slice().reverse() : r.seq; if (other.join() === expected(r).join()) return 'eye does not matter'; }
  return null;
}
