// Épreuve 13 « Next in Line » : bars 1–4 each light N LEDs (from the left) in one colour, following a rule.
// The player sets bar 5 : E1 = how many LEDs (0–8), E2 = colour (5 choices), press a knob to lock in.
// Exhaustive solver: every (count, colour) input is valid only if some rule of the shared family that fits
// bars 1–4 predicts it. The puzzle is kept only if exactly 1 input is valid (all fitting rules agree).
import { generateWith } from './rng.js';

export const ID = 'nextinline';
export const COLOURS = ['red', 'green', 'blue', 'yellow', 'purple'];
export const LEDS = 8;

// count rules (the family the solver enumerates; the generator draws from it)
//   step(d):        c(i) = c0 + d·i
//   pairs(d):       c(i) = c0 + d·floor(i/2)        (changes every other bar)
//   zigzag(x, y):   increments alternate +x, +y      (x ≠ y)
function countRules() {
  const out = [];
  for (let d = -3; d <= 3; d++) out.push({ t: 'step', d });
  for (let d = -3; d <= 3; d++) if (d) out.push({ t: 'pairs', d });
  for (let x = -3; x <= 3; x++) for (let y = -3; y <= 3; y++) if (x !== y) out.push({ t: 'zigzag', x, y });
  return out;
}
const COUNT_RULES = countRules();
export function countAt(rule, c0, i) {
  if (rule.t === 'step') return c0 + rule.d * i;
  if (rule.t === 'pairs') return c0 + rule.d * Math.floor(i / 2);
  let c = c0; for (let k = 0; k < i; k++) c += k % 2 === 0 ? rule.x : rule.y; return c;
}
// colour rules: repeat a cycle of p colours (p = 1, 2 or 3), base = the cycle. Unseen cycle slots make the rule
// ambiguous, so the solver treats them as "any colour" and the generator rejects such seeds.
function colourPredictions(shown) {
  const preds = new Set();
  for (let p = 1; p <= 3; p++) {
    const base = [];
    let ok = true;
    for (let i = 0; i < shown.length; i++) {
      const k = i % p;
      if (base[k] === undefined) base[k] = shown[i];
      else if (base[k] !== shown[i]) { ok = false; break; }
    }
    if (!ok) continue;
    if (new Set(base).size !== base.length) continue;         // a cycle lists different colours
    const nxt = base[4 % p];
    if (nxt === undefined) COLOURS.forEach((c) => preds.add(c)); else preds.add(nxt);
  }
  return preds;
}
function countPredictions(shown) {
  const preds = new Set();
  for (const rule of COUNT_RULES) {
    if (shown.every((c, i) => countAt(rule, shown[0], i) === c)) {
      const n = countAt(rule, shown[0], 4);
      if (n >= 0 && n <= LEDS) preds.add(n);
    }
  }
  return preds;
}
export function answers() { const out = []; for (let n = 0; n <= LEDS; n++) for (const c of COLOURS) out.push({ count: n, colour: c }); return out; }
export function isValid(p, a) {
  return countPredictions(p.bars.map((b) => b.count)).has(a.count) && colourPredictions(p.bars.map((b) => b.colour)).has(a.colour);
}
export function solve(p) { return answers().filter((a) => isValid(p, a)); }

export function generate(seed) {
  return generateWith(seed, 0x13e5, 4000, (g) => {
    const type = g.pick(['step', 'pairs', 'zigzag']);           // balanced rule types (zigzag has many more params)
    const rule = g.pick(COUNT_RULES.filter((r) => r.t === type && !(r.t === 'step' && r.d === 0)));   // the count must change
    const c0 = 1 + g.int(LEDS);
    const counts = [0, 1, 2, 3, 4].map((i) => countAt(rule, c0, i));
    if (counts.some((n) => n < 1 || n > LEDS)) return null;    // every bar shows at least 1 LED
    const p = g.pick([2, 3, 3]);                               // 3-colour cycles twice as often (batch-1 note: colour half too easy)
    const base = g.shuffle(COLOURS).slice(0, p);
    const colours = [0, 1, 2, 3, 4].map((i) => base[i % p]);
    const puzzle = { bars: [0, 1, 2, 3].map((i) => ({ count: counts[i], colour: colours[i] })) };
    const sols = solve(puzzle);
    if (sols.length !== 1) return null;
    if (sols[0].count !== counts[4] || sols[0].colour !== colours[4]) return null;
    return { id: ID, ...puzzle, rule: { ...rule, c0 }, cycle: p, answer: sols[0] };
  });
}
export function check(p, a) { return isValid(p, a) && solve(p).length === 1; }
