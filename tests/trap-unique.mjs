// tests/trap-unique.mjs : v0.7.6 — aucune égalité sur les énigmes « plus / moins / comparer ».
// Balaye les graines 0..9999 (makeRun, sans navigateur) et vérifie une réponse unique.
import { makeRun } from '../js/game.js';

let fails = 0;
const ok = (name, cond, info = '') => { if (!cond) { fails++; if (fails <= 20) console.log('FAIL', name, info); } };
const N = 10000;

for (let s = 0; s < N; s++) {
  const r = makeRun(s);
  const halves = r.bar;
  ok('10 moitiés', Array.isArray(halves) && halves.length === 10, s);
  const tot = {};
  for (const c of halves) tot[c] = (tot[c] || 0) + 1;
  const vals = Object.values(tot).sort((a, b) => b - a);
  ok('comptes de moitiés tous distincts', vals.length === 3 && vals[0] !== vals[1] && vals[1] !== vals[2] && vals[0] !== vals[2], `${s} ${JSON.stringify(tot)}`);
  ok('gabarit [6,3,1]', r.counts[0] === 6 && r.counts[1] === 3 && r.counts[2] === 1, `${s} ${r.counts}`);
  ok('order[0] a le plus, order[2] le moins', tot[r.order[0]] === 6 && tot[r.order[1]] === 3 && tot[r.order[2]] === 1, s);

  const bars = [];
  for (let i = 0; i < 5; i++) bars.push([halves[i * 2], halves[i * 2 + 1]]);
  const whole = {};
  let splits = 0;
  for (const [L, R] of bars) {
    if (L === R) whole[L] = (whole[L] || 0) + 1;
    else splits++;
  }
  ok('une seule barrette mixte', splits === 1, `${s} ${JSON.stringify(bars)}`);
  const wvals = Object.values(whole).sort((a, b) => b - a);
  ok('barrettes entières : majorité unique (3 vs 1)', (whole[r.order[0]] || 0) === 3 && (whole[r.order[1]] || 0) === 1 && (whole[r.order[2]] || 0) === 0, `${s} ${JSON.stringify(whole)}`);

  const a = r.trapColors[0], b = r.trapColors[1];
  ok('deux trappes distinctes', a && b && a !== b, `${s} ${a},${b}`);
  const abSplit = bars.some(([L, R]) => L !== R && ((L === a && R === b) || (L === b && R === a)));
  ok('aucune barrette 4+4 des couleurs A/B', !abSplit, `${s} A=${a} B=${b} ${JSON.stringify(bars)}`);

  const expected = { frequente: r.order[0], moyenne: r.order[1], rare: r.order[2], gauche: halves[0] }[r.v.trap];
  ok('couleur réponse unique et cohérente', r.trapColors[r.trap] === expected, `${s} ${r.v.trap} expected=${expected} got=${r.trapColors[r.trap]}`);

  // Autres règles de comparaison : clés (légère/lourde) s'appuient sur 4 chiffres distincts,
  // donc I et II (1er et 2e chiffres) ne peuvent pas avoir le même poids. Le palier moyen
  // n'utilise que « ensemble », mais l'invariant reste vrai pour toute graine.
  ok('chiffres du n° de série tous distincts', new Set(r.digits).size === 4, `${s} ${r.digits}`);
  ok('ordre des clés unique (poids I ≠ II)', r.digits[0] !== r.digits[1], `${s} ${r.digits}`);
}

console.log(fails ? `TRAP-UNIQUE FAIL (${fails}) seeds=0..${N - 1}` : `TRAP-UNIQUE PASS seeds=0..${N - 1}`);
process.exit(fails ? 1 : 0);
