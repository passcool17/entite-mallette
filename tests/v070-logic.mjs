// tests/v070-logic.mjs : logique pure v0.7 (node, sans navigateur). 10 000 graines.
// Ordre variable (C1–C11), câbles logiques (≤ 2 solutions, départ invalide), codes à trouver, écoute, devinette, Simon piège, noir ≥ 12.
import { makeRun, flowOk, rulesOk, PERMS5, WORDS, RING, DARK9, a1z26 } from '../js/game.js';
let fails = 0; const ok = (name, cond, info = '') => { if (!cond) { fails++; console.log('FAIL', name, info); } };
const N = 10000, posHist = {}, count = {};
const inc = (k) => { count[k] = (count[k] || 0) + 1; };
for (let s = 0; s < N; s++) {
  const r = makeRun(s), f = r.flow, pos = r.pos;
  ok('flow C1-C8', flowOk(f, false), `${s} ${f}`);
  ok('flow pas de repli', f.join() !== '0,1,2,3,4,5,6,7,8,9,10,11,12' || flowOk(f, false), s);
  if (!flowOk(f, true)) inc('flow C9 relâché');
  f.forEach((id, i) => { (posHist[id] ||= new Set()).add(i); });
  ok('C11 lettres après mot 1', r.v.code1 !== 'lettres' || pos[1] < pos[6], s);
  if (r.memo) { ok('C10 mémo rang ≥ 5 et cible +2', r.memo.at >= 5 && pos[r.memo.target] === r.memo.at + 2 && f[r.memo.at] === r.memo.source, s); inc('memo ' + r.memo.target); }
  else ok('sans mémo : pas de variante écoute', r.v.code2 !== 'ecoute' && r.v.word !== 'ecoute', s);
  ok('code2 écoute = chiffres du mémo', r.v.code2 !== 'ecoute' || (r.memo?.target === 11 && r.code2 === r.memoDigits.join('')), s);
  ok('code1 4 chiffres', /^\d{4}$/.test(r.code1) && /^\d{4}$/.test(r.code2), s);
  if (r.v.code1 === 'somme') ok('somme', r.code1 === r.frags.map((x, i) => (x + r.digits[i]) % 10).join(''), s);
  if (r.v.code1 === 'date') ok('date', r.fab.d >= 1 && r.fab.d <= 28 && r.fab.m >= 1 && r.fab.m <= 12 && r.code1 === String(r.fab.d).padStart(2, '0') + String(r.fab.m).padStart(2, '0'), s);
  if (r.v.code1 === 'lettres') ok('lettres', r.code1 === a1z26(r.word1[0]) + a1z26(r.word1[1]), s);
  ok('mot cryptex ≠ mot 1, liste, anneau', r.word !== r.word1 && WORDS.includes(r.word) && [...r.word].every((c) => RING.includes(c)), s);
  ok('noir route ≥ 12', r.maze2.path.length >= DARK9.minPath, s);
  ok('palier unique', r.tier === 'moyen' && !r.swap5, s);
  ok('Simon piège 0 ou 3–5', r.simon.reversedLen === 0 || (r.simon.reversedLen >= 3 && r.simon.reversedLen <= 5), s);
  if (r.simon.reversedLen) inc('simon envers');
  for (const [id, p] of [[4, r.patch1], [10, r.patch2]]) if (p.kind === 'logique') {
    inc('logique id ' + id);
    const sols = PERMS5.filter((q) => rulesOk(p.rules, q));
    ok('logique 1–2 solutions', sols.length >= 1 && sols.length <= 2 && sols.length === p.nsol, s);
    ok('logique cible valide, départ invalide', rulesOk(p.rules, p.target) && !rulesOk(p.rules, [0, 1, 2, 3, 4]), s);
  }
  ok('une seule logique', !(r.patch1.kind === 'logique' && r.patch2.kind === 'logique'), s);
  const firstWire = pos[4] < pos[10] ? r.patch1 : r.patch2, secondWire = pos[4] < pos[10] ? r.patch2 : r.patch1;
  ok('« Deuxième couche » jamais sur la 1re baie jouée', !firstWire.cues.some((c) => /^clue_patch2|^clue_patch_double/.test(c)), s);
  inc('code1 ' + r.v.code1); inc('code2 ' + r.v.code2); inc('word ' + r.v.word); inc('trap ' + r.v.trap);
}
for (const id of Object.keys(posHist)) if (id !== '0' && id !== '12') ok(`id ${id} à ≥ 6 rangs`, posHist[id].size >= 6, [...posHist[id]].join(','));
console.log(JSON.stringify(count));
console.log(fails ? `V070-LOGIC FAIL (${fails})` : 'V070-LOGIC PASS');
process.exit(fails ? 1 : 0);
