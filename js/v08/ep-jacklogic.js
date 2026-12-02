// Épreuve 12 « Jack Logic » : 5 coloured cables, 5 jacks. Read the rules, plug the cables so every rule holds.
// The bar above each jack takes the colour of the cable plugged in it. Checked when the 5th cable goes in.
// Exhaustive solver: all 120 arrangements are tried; a seed is kept only if exactly 1 obeys every rule
// (v0.7 allowed 2) and every rule is needed (minimised clue set, 4–6 rules).
import { generateWith } from './rng.js';

export const ID = 'jacklogic';
export const COLOURS = ['red', 'green', 'blue', 'yellow', 'purple'];
export const N = 5;
function perms(a) { if (a.length <= 1) return [a]; const out = []; a.forEach((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).forEach((r) => out.push([x, ...r]))); return out; }
const PERMS = perms([0, 1, 2, 3, 4]);                  // arrangement: a[jack] = colour index

export function holds(c, a) {
  const p = (k) => a.indexOf(k);
  switch (c.t) {
    case 'adj': return Math.abs(p(c.a) - p(c.b)) === 1;
    case 'notAdj': return Math.abs(p(c.a) - p(c.b)) !== 1;
    case 'leftOf': return p(c.a) < p(c.b);
    case 'atEnd': return p(c.a) === 0 || p(c.a) === N - 1;
    case 'notEnd': return p(c.a) > 0 && p(c.a) < N - 1;
    case 'notJack': return p(c.a) !== c.j;
    case 'between': { const x = p(c.a), y = p(c.b), z = p(c.c); return (x < y && y < z) || (z < y && y < x); }
    default: throw new Error(c.t);
  }
}
function allClues() {
  const out = [];
  for (let a = 0; a < N; a++) {
    out.push({ t: 'atEnd', a }, { t: 'notEnd', a });
    for (let j = 0; j < N; j++) out.push({ t: 'notJack', a, j });
    for (let b = 0; b < N; b++) if (b !== a) {
      out.push({ t: 'leftOf', a, b });
      if (a < b) out.push({ t: 'adj', a, b }, { t: 'notAdj', a, b });
      for (let c = a + 1; c < N; c++) if (c !== b) out.push({ t: 'between', a, b, c });
    }
  }
  return out;
}
const ALL = allClues();
export function answers() { return PERMS.map((a) => a.slice()); }
export function isValid(p, a) { return p.clues.every((c) => holds(c, a)); }
export function solve(p) { return PERMS.filter((a) => isValid(p, a)); }

export function generate(seed) {
  return generateWith(seed, 0x1a2c, 2000, (g) => {
    const secret = g.shuffle([0, 1, 2, 3, 4]);
    let cand = PERMS; const chosen = [];
    for (const c of g.shuffle(ALL.filter((c) => holds(c, secret)))) {
      const next = cand.filter((a) => holds(c, a));
      if (next.length < cand.length) { chosen.push(c); cand = next; }
      if (cand.length === 1) break;
    }
    if (cand.length !== 1) return null;
    for (const c of g.shuffle(chosen.slice())) {           // every rule is needed
      const rest = chosen.filter((x) => x !== c);
      if (solve({ clues: rest }).length === 1) chosen.splice(chosen.indexOf(c), 1);
    }
    if (chosen.length < 4 || chosen.length > 6) return null;
    if (chosen.filter((c) => c.t === 'notJack').length > 1) return null;   // keep it about relations
    return { id: ID, clues: g.shuffle(chosen), answer: secret };
  });
}
export function check(p, a) { return isValid(p, a) && solve(p).length === 1; }
export function extraCheck(p) {
  for (const c of p.clues) if (solve({ clues: p.clues.filter((x) => x !== c) }).length < 2) return 'redundant rule';
  return null;
}
