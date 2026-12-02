// Épreuve 1 « Last-Second Cut » : 5 cables are plugged in jacks 1–5. The left and right voices give 3 clues,
// each rules cables OUT. Pull the one cable left, but only while the bars show their last 2 lights (they drain
// from 8; too early or the wrong cable = −10 s; if they run out, they refill).
// Exhaustive solver: every input = 5 cables × {too early, in the window, too late}; exactly 1 is valid, and
// each clue is needed (any 2 clues leave ≥ 2 cables).
import { generateWith } from './rng.js';

export const ID = 'lastcut';
export const COLOURS = ['red', 'green', 'blue', 'yellow', 'purple'], N = 5, WINDOW = 2, LEDS = 8;
export function survives(c, arr, j) {
  const p = arr.indexOf(c.c);
  switch (c.t) {
    case 'notColour': return arr[j] !== c.c;
    case 'notEnd': return j > 0 && j < N - 1;
    case 'notNextTo': return Math.abs(j - p) !== 1;
    case 'notLeftOf': return !(j < p);
    case 'notRightOf': return !(j > p);
    case 'notEven': return (j + 1) % 2 === 1;
    case 'notOdd': return (j + 1) % 2 === 0;
    default: throw new Error(c.t);
  }
}
function pool(arr) {
  const out = [{ t: 'notEnd' }, { t: 'notEven' }, { t: 'notOdd' }];
  for (let c = 0; c < N; c++) for (const t of ['notColour', 'notNextTo', 'notLeftOf', 'notRightOf']) out.push({ t, c });
  return out;
}
const left = (p, clues) => [...Array(N).keys()].filter((j) => clues.every((c) => survives(c, p.arr, j)));
export function answers() { const o = []; for (let j = 0; j < N; j++) for (const w of ['early', 'window', 'late']) o.push({ jack: j, when: w }); return o; }
export function isValid(p, a) { return a.when === 'window' && left(p, p.clues).length === 1 && left(p, p.clues)[0] === a.jack; }
export function generate(seed) {
  return generateWith(seed, 0x1a57, 2000, (g) => {
    const arr = g.shuffle([0, 1, 2, 3, 4]); const target = g.int(N);
    const ok = pool(arr).filter((c) => survives(c, arr, target) && [...Array(N).keys()].some((j) => !survives(c, arr, j)));
    const clues = g.shuffle(ok).slice(0, 3);
    if (clues.length < 3) return null;
    const p = { arr, clues };
    const l = left(p, clues);
    if (l.length !== 1 || l[0] !== target) return null;
    for (const c of clues) if (left(p, clues.filter((x) => x !== c)).length < 2) return null;
    if (clues.filter((c) => c.t === 'notColour').length > 1) return null;   // at most one plain colour clue
    // sense check: "the cable they name is the answer" was true 60 % of the time (learnable). Keep it ~1 in 3,
    // so neither "named = answer" nor "named = not the answer" is a safe shortcut.
    if (clues.some((c) => c.c === arr[target]) && g.r() > 0.35) return null;
    const sides = g.pick([['L', 'R', 'L'], ['R', 'L', 'R']]);
    return { id: ID, arr, clues, sides, answer: { jack: target, when: 'window' } };
  });
}
export function check(p, a) { return isValid(p, a); }
