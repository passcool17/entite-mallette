// Épreuve 11 « Code Breaker » : CYD2 shows 3 earlier guesses with feedback; the player deduces the 3-digit code
// (3 different digits) and types it once on the keypad.
// Exhaustive solver: every keypad input 000..999 is checked against the clues; exactly one must fit.
import { generateWith } from './rng.js';

export const ID = 'codebreaker';
export const LEN = 3;

export function feedback(secret, guess) {
  let exact = 0, misplaced = 0;
  for (let i = 0; i < LEN; i++) {
    if (guess[i] === secret[i]) exact++;
    else if (secret.includes(guess[i])) misplaced++;
  }
  return { exact, misplaced };
}
const distinct = (s) => new Set(s).size === s.length;

// every input the player could type
export function answers() {
  const out = [];
  for (let n = 0; n < 1000; n++) out.push(String(n).padStart(LEN, '0'));
  return out;
}
export function isValid(p, code) {
  if (code.length !== LEN || !distinct(code)) return false;   // rule shown: 3 different digits
  return p.guesses.every((g) => { const f = feedback(code, g.code); return f.exact === g.exact && f.misplaced === g.misplaced; });
}
export function solve(p) { return answers().filter((a) => isValid(p, a)); }

function code3(g) { return g.shuffle(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']).slice(0, LEN).join(''); }

export function generate(seed) {
  return generateWith(seed, 0xc0de11, 4000, (g) => {
    const secret = code3(g);
    const guesses = [];
    const seen = new Set([secret]);
    while (guesses.length < 3) {
      const c = code3(g); if (seen.has(c)) continue; seen.add(c);
      const f = feedback(secret, c);
      guesses.push({ code: c, ...f });
    }
    if (guesses.filter((x) => x.exact === 0 && x.misplaced === 0).length > 1) return null;   // not a giveaway
    const p = { guesses };
    const sols = solve(p);
    if (sols.length !== 1 || sols[0] !== secret) return null;
    // medium: every clue is needed (any 2 of the 3 leave more than one code)
    for (let i = 0; i < 3; i++) if (solve({ guesses: guesses.filter((_, j) => j !== i) }).length < 2) return null;
    return { id: ID, guesses, answer: secret };
  });
}
export function check(p, input) { return isValid(p, input); }
