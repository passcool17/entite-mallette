// tests/v08-solvers.mjs : v0.8 épreuves, exhaustive solver over seeds 0..N-1 (default 10 000).
// For every seed: the generator's puzzle has EXACTLY ONE valid player input among ALL possible inputs,
// that input is the stored answer, and check() accepts it and rejects every other input.
import * as codebreaker from '../js/v08/ep-codebreaker.js';
import * as liar from '../js/v08/ep-liar.js';
import * as nextinline from '../js/v08/ep-nextinline.js';

const N = +(process.argv[2] || 10000);
const EPS = [codebreaker, liar, nextinline];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let fails = 0;
for (const ep of EPS) {
  const t0 = Date.now(); let maxTries = 0, inputs = 0; const ans = {};
  for (let s = 0; s < N; s++) {
    let p;
    try { p = ep.generate(s); } catch (e) { fails++; console.log('FAIL', ep.ID, s, e.message); continue; }
    maxTries = Math.max(maxTries, p.tries);
    const all = ep.answers(); inputs = all.length;
    const valid = all.filter((a) => ep.isValid(p, a));
    if (valid.length !== 1) { fails++; if (fails < 20) console.log('FAIL', ep.ID, s, 'valid inputs =', valid.length); continue; }
    if (!same(valid[0], p.answer)) { fails++; console.log('FAIL', ep.ID, s, 'answer mismatch'); }
    const accepted = all.filter((a) => ep.check(p, a));
    if (accepted.length !== 1) { fails++; console.log('FAIL', ep.ID, s, 'check accepts', accepted.length); }
    const k = JSON.stringify(p.answer.colour ?? p.answer); ans[k] = (ans[k] || 0) + 1;
    if (ep === liar && liar.consistentWorlds(p).length !== 1) { fails++; console.log('FAIL liar world', s); }
  }
  const spread = Object.keys(ans).length;
  console.log(`${ep.ID}: seeds 0..${N - 1}, ${inputs} inputs each checked, max rerolls ${maxTries}, distinct answers ${spread}, ${Date.now() - t0} ms`);
}
console.log(fails ? `V08-SOLVERS FAIL (${fails})` : `V08-SOLVERS PASS`);
process.exit(fails ? 1 : 0);
