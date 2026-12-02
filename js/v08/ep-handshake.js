// Épreuve 18 « Final Handshake » : 4 actions — turn both keys, pull the cable, press E5, pull TRANSMIT —
// in the one order the clues allow. Each right step turns a bar green; a wrong step resets and costs 10 s.
// Exhaustive solver: all 24 orders; exactly 1 obeys every clue, and every clue is needed (3–4 clues).
import { generateWith } from './rng.js';

export const ID = 'handshake';
export const ACTIONS = ['keys', 'cable', 'knob', 'transmit'];
function perms(a) { if (a.length <= 1) return [a]; const out = []; a.forEach((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).forEach((r) => out.push([x, ...r]))); return out; }
const ORDERS = perms(ACTIONS);
export function holds(c, o) {
  const p = (x) => o.indexOf(x);
  switch (c.t) {
    case 'before': return p(c.a) < p(c.b);
    case 'justBefore': return p(c.b) - p(c.a) === 1;
    case 'notFirst': return p(c.a) !== 0;
    case 'notLast': return p(c.a) !== o.length - 1;
    case 'notNext': return Math.abs(p(c.a) - p(c.b)) !== 1;
    default: throw new Error(c.t);
  }
}
function allClues() {
  const out = [];
  for (const a of ACTIONS) {
    out.push({ t: 'notFirst', a }, { t: 'notLast', a });
    for (const b of ACTIONS) if (a !== b) { out.push({ t: 'before', a, b }, { t: 'justBefore', a, b }); if (a < b) out.push({ t: 'notNext', a, b }); }
  }
  return out;
}
const ALL = allClues();
export function answers() { return ORDERS.map((o) => o.slice()); }
export function isValid(p, o) { return p.clues.every((c) => holds(c, o)); }
export function solve(p) { return ORDERS.filter((o) => isValid(p, o)); }
export function generate(seed) {
  return generateWith(seed, 0x4a5d, 2000, (g) => {
    const secret = g.shuffle(ACTIONS);
    let cand = ORDERS; const chosen = [];
    for (const c of g.shuffle(ALL.filter((c) => holds(c, secret)))) {
      const next = cand.filter((o) => holds(c, o));
      if (next.length < cand.length) { chosen.push(c); cand = next; }
      if (cand.length === 1) break;
    }
    if (cand.length !== 1) return null;
    for (const c of g.shuffle(chosen.slice())) { const rest = chosen.filter((x) => x !== c); if (solve({ clues: rest }).length === 1) chosen.splice(chosen.indexOf(c), 1); }
    if (chosen.length < 3 || chosen.length > 4) return null;
    return { id: ID, clues: g.shuffle(chosen), answer: secret };
  });
}
export function check(p, o) { return isValid(p, o) && solve(p).length === 1; }
export function extraCheck(p) {
  for (const c of p.clues) if (solve({ clues: p.clues.filter((x) => x !== c) }).length < 2) return 'redundant clue';
  return null;
}
