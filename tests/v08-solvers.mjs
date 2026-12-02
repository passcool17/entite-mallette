// tests/v08-solvers.mjs : v0.8 épreuves, exhaustive solver over seeds 0..N-1 (default 10 000).
// For every seed: the generator's puzzle has EXACTLY ONE valid player input among ALL possible inputs,
// that input is the stored answer, and check() accepts it and rejects every other input.
// Round-based épreuves (ROUNDED) are checked round by round. extraCheck() adds per-épreuve fairness rules.
// Usage: node tests/v08-solvers.mjs [N] [id,id,…|all] [from=0]   (seeds from..from+N-1, for chunked runs)
import * as codebreaker from '../js/v08/ep-codebreaker.js';
import * as liar from '../js/v08/ep-liar.js';
import * as nextinline from '../js/v08/ep-nextinline.js';
import * as jacklogic from '../js/v08/ep-jacklogic.js';
import * as wordlock from '../js/v08/ep-wordlock.js';
import * as barflip from '../js/v08/ep-barflip.js';
import * as simon from '../js/v08/ep-simon.js';
import * as safecracker from '../js/v08/ep-safecracker.js';
import * as gaze from '../js/v08/ep-gaze.js';
import * as clocklock from '../js/v08/ep-clocklock.js';
import * as lastcut from '../js/v08/ep-lastcut.js';
import * as handshake from '../js/v08/ep-handshake.js';

const N = +(process.argv[2] || 10000);
const only = process.argv[3] && process.argv[3] !== 'all' ? process.argv[3].split(',') : null;
const FROM = +(process.argv[4] || 0);
const EPS = [codebreaker, liar, nextinline, jacklogic, wordlock, barflip, simon, safecracker, gaze, clocklock, lastcut, handshake]
  .filter((e) => !only || only.includes(e.ID));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let fails = 0;
const fail = (...m) => { fails++; if (fails < 30) console.log('FAIL', ...m); };
for (const ep of EPS) {
  const t0 = Date.now(); let maxTries = 0, inputs = 0; const ans = {};
  for (let s = FROM; s < FROM + N; s++) {
    let p;
    try { p = ep.generate(s); } catch (e) { fail(ep.ID, s, e.message); continue; }
    maxTries = Math.max(maxTries, p.tries);
    const parts = ep.ROUNDED ? p.answer.map((a, r) => [r, a]) : [[undefined, p.answer]];
    let n = 0;
    for (const [r, answer] of parts) {
      const all = ep.answers(p, r); n += all.length;
      const valid = all.filter((a) => ep.isValid(p, a, r));
      if (valid.length !== 1) { fail(ep.ID, s, r ?? '', 'valid inputs =', valid.length); continue; }
      if (!same(valid[0], answer)) fail(ep.ID, s, 'answer mismatch');
      const accepted = all.filter((a) => ep.check(p, a, r));
      if (accepted.length !== 1) fail(ep.ID, s, 'check accepts', accepted.length);
    }
    inputs = Math.max(inputs, n);
    if (ep.extraCheck) { const e = ep.extraCheck(p); if (e) fail(ep.ID, s, e); }
    if (ep === liar && liar.consistentWorlds(p).length !== 1) fail('liar world', s);
    const k = JSON.stringify(p.answer.colour ?? p.answer); ans[k] = (ans[k] || 0) + 1;
  }
  console.log(`${ep.ID}: seeds ${FROM}..${FROM + N - 1}, up to ${inputs} inputs each checked, max rerolls ${maxTries}, distinct answers ${Object.keys(ans).length}, ${Date.now() - t0} ms`);
}
console.log(fails ? `V08-SOLVERS FAIL (${fails})` : `V08-SOLVERS PASS`);
process.exit(fails ? 1 : 0);
