// Épreuve 9 « Trust the Gaze » : the LEFT voice reads 4 digits, the RIGHT voice reads 4 other digits, taking
// turns (L1 R1 L2 R2 …). Each digit uses one whole channel only. Before they start, the eye on CYD1 looks
// left or right: type the digits of the voice it looks at. Both voices claim to be the one to trust.
// Exhaustive solver: all 10 000 keypad codes; exactly 1 is valid; the two streams differ in ≥ 3 of 4 places.
import { generateWith } from './rng.js';

export const ID = 'gaze';
export const LEN = 4;
export function answers() { const out = []; for (let n = 0; n < 10 ** LEN; n++) out.push(String(n).padStart(LEN, '0')); return out; }
export function isValid(p, c) { return c === (p.gaze === 'L' ? p.left : p.right); }
export function generate(seed) {
  return generateWith(seed, 0x6a2e, 500, (g) => {
    const d = () => Array.from({ length: LEN }, () => String(g.int(10))).join('');
    const left = d(), right = d();
    const diff = [...left].filter((c, i) => c !== right[i]).length;
    if (diff < 3) return null;
    if (new Set(left).size < 3 || new Set(right).size < 3) return null;   // no 7777-type giveaways
    const gaze = g.pick(['L', 'R']);
    return { id: ID, left, right, gaze, answer: gaze === 'L' ? left : right };
  });
}
export function check(p, c) { return isValid(p, c); }
export function extraCheck(p) { return [...p.left].filter((c, i) => c !== p.right[i]).length >= 3 ? null : 'streams too close'; }
