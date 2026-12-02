// tests/v08-wordlock-tries.mjs : how many tries do players need on Word Lock, seeds 0..N-1?
// Strategies (all read only the bars' feedback):
//   sensible  — always picks a guess that keeps the 3-try guarantee; prefers a word that could still be the secret;
//               ties alphabetical. (Every guarantee-keeping path is checked by the generator: none opens before try 3.)
//   anySafe   — same rule, but picks a random guarantee-keeping word (20 samples per seed).
//   reckless  — always guesses a random word that is still possible (20 samples per seed); can run out of tries.
import * as wl from '../js/v08/ep-wordlock.js';
import { makeRng } from '../js/v08/rng.js';
const N = +(process.argv[2] || 10000);
const fb = (g, s) => wl.feedback(g, s).join('');
function play(p, pick) {
  let S = p.words.slice();
  for (let k = wl.TRIES, n = 1; k > 0; k--, n++) {
    const g = pick(S, k); if (g === p.answer) return n;
    S = S.filter((w) => w !== g && fb(g, w) === fb(g, p.answer));
  }
  return 'fail';
}
const dist = { sensible: {}, anySafe: {}, reckless: {} }, add = (d, x) => (d[x] = (d[x] || 0) + 1);
const t0 = Date.now(); let genMax = 0;
for (let s = 0; s < N; s++) {
  const a = performance.now(); const p = wl.generate(s); genMax = Math.max(genMax, performance.now() - a);
  const L = p.words, r = makeRng(s, 99);
  add(dist.sensible, play(p, (S, k) => { const safe = L.filter((g) => wl.firstOk(L, S, g, k)); return safe.find((g) => S.includes(g)) ?? safe[0]; }));
  for (let i = 0; i < 20; i++) {
    add(dist.anySafe, play(p, (S, k) => r.pick(L.filter((g) => wl.firstOk(L, S, g, k)))));
    add(dist.reckless, play(p, (S) => r.pick(S)));
  }
}
const avg = (d) => { let n = 0, t = 0; for (const [k, v] of Object.entries(d)) { n += v; t += (k === 'fail' ? 3 : +k) * v; } return (t / n).toFixed(3); };
for (const [k, d] of Object.entries(dist)) console.log(k.padEnd(9), 'avg tries', avg(d), JSON.stringify(d));
console.log(`seeds ${N}, generate() max ${genMax.toFixed(2)} ms, ${Date.now() - t0} ms`);
