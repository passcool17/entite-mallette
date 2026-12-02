// Épreuve 5 « Word Lock » (IDEES #10 Wordle Dials, replaces Tuning Fork): CYD 2 lists 10 look-alike words, one opens the lock.
// Turn E1 to pick a word, press E1 to try it. Bars 1–5 answer letter by letter: green = right letter, right place;
// yellow = in the word, elsewhere; dark = not in the word. 3 tries.
// Exhaustive solver: (1) exactly 1 word opens; (2) a perfect player can ALWAYS find it within 3 tries whatever the secret
// (game-tree search over the list); (3) NOT always within 2 (it needs thinking); (4) the first pick matters: some first
// picks lose that guarantee; (5) NO EARLY OPEN: along every sensible path (only guarantee-keeping guesses) the lock
// opens on try 3, never before — so a sensible player always uses all 3 tries (luck only helps a reckless guess).
// Words have 5 different letters, so the feedback is never ambiguous.
// Runtime: zero rerolls. Valid (list, secret) sets are precomputed offline by tools/build-wordlock.mjs into
// wordlock-sets.js (indices into POOL — POOL must never be reordered; append only, then rebuild).
import { makeRng } from './rng.js';
import { SETS } from './wordlock-sets.js';

export const ID = 'wordlock';
export const TRIES = 3, SHOW = 10, NEAR = 5;
export const POOL = (
  'about above actor acute adopt after again agent alert alien align alone alter angel anger angle angry ankle apron arise ' +
  'aside audio baker basic beach begin being below bench birth black blade blame bland blast blind block blond board ' +
  'brain brake brand brave bread break brick bride brief bring broad brown brush build burnt cable camel candy cargo ' +
  'chain chair chalk charm chart chase cheap chest chief child chime claim clean clear climb clock close cloud coast ' +
  'comet coral couch count court cover crane crash cream crime crisp crowd crown crust curve daily dance delta depth ' +
  'devil dirty dream drink drive eagle early earth eight empty enjoy entry equal event exact extra faith false fault ' +
  'field fight final flame flash fleet float flour focus force forty frame fresh front frost fruit ghost giant given ' +
  'glare globe glory grace grade grain grand grant graph great green group guard guest guide habit harsh heart hoist ' +
  'horse hotel house human ideal image index inner input irony judge knife label laser later laugh layer lemon level ' +
  'light limit linear lunch magic major march match maybe metal minor model money month moral motor mount mouse mouth ' +
  'music night noise north novel ocean offer often olive orbit order other outer paint panel party peach phone piano ' +
  'pilot pitch place plain plane plant plate point pound power price pride prime print prize proud quiet radio raise ' +
  'ranch range rapid reach ready relax river roast robin rough round route royal ruler salad sauce scale scare scarf ' +
  'scene scout shade shake shame shape share shark sharp shine shirt shock shore short shout sight silver skate slate ' +
  'smile smoke snake solar solid sound south space spare spark speak spend spice spine spoil sport stain stair stake ' +
  'stand start steam stone storm story stove sugar table taken teach thank theft thing think thorn tiger toast token ' +
  'topic torch total tower trace track trade trail train trend trial tribe trick truck truly twice under unity until ' +
  'upset urban usage value video voice waste water whale wheat white whole women world worse worth would wrist write young')
  .split(' ').filter((w) => w.length === 5 && new Set(w).size === 5);

// per-letter feedback: 2 = green, 1 = yellow, 0 = dark
export function feedback(guess, secret) { return [...guess].map((c, i) => (secret[i] === c ? 2 : secret.includes(c) ? 1 : 0)); }
const key = (g, s) => feedback(g, s).join('');
// can a perfect player always open the lock within k tries, guessing only words from `list`, when the secret is in S?
export function solvable(list, S, k) {
  if (!S.length) return true;
  if (k <= 0) return false;
  if (S.length === 1) return true;
  return list.some((g) => firstOk(list, S, g, k));
}
// after guessing g first, can the rest always be done within k−1 more tries?
export function firstOk(list, S, g, k) {
  const cls = new Map();
  for (const s of S) { if (s === g) continue; const kk = key(g, s); if (!cls.has(kk)) cls.set(kk, []); cls.get(kk).push(s); }
  for (const C of cls.values()) if (!solvable(list, C, k - 1)) return false;
  return true;
}
export function answers(p) { return p.words.slice(); }
export function isValid(p, w) { return w === p.answer; }
export function check(p, w) { return isValid(p, w); }
export function decode(e) { const [ws, a] = e.split(';'); const words = ws.split(',').map((x) => POOL[parseInt(x, 36)]); return { words, answer: words[parseInt(a, 36)] }; }
export function generate(seed) {
  const g = makeRng(seed, 0x30d1);
  return { id: ID, ...decode(SETS[g.int(SETS.length)]), budget: TRIES, seed: seed >>> 0, tries: 1 };
}
// offline builder (tools/build-wordlock.mjs): one random look-alike family → every secret that passes extraCheck
export function candidates(g) {
  const base = g.pick(POOL);
  const near = POOL.filter((w) => w !== base && feedback(w, base).reduce((a, x) => a + x, 0) >= NEAR);
  if (near.length < SHOW - 1) return [];
  const words = [base, ...g.shuffle(near).slice(0, SHOW - 1)].sort();
  if (!solvable(words, words, TRIES) || solvable(words, words, TRIES - 1)) return [];
  return words.map((answer) => ({ id: ID, words, answer, budget: TRIES })).filter((p) => !extraCheck(p));
}
const cls = (S, g, sec) => { const k = key(g, sec); return S.filter((s) => s !== g && key(g, s) === k); };
// true when EVERY guarantee-keeping path needs all k tries to open on `sec`
export function noEarly(L, S, sec, k) {
  if (k === 1) return true;
  if (S.length === 1) return false;
  for (const g of L) { if (!firstOk(L, S, g, k)) continue; if (g === sec) return false; if (!noEarly(L, cls(S, g, sec), sec, k - 1)) return false; }
  return true;
}
export function extraCheck(p) {
  const { words: L } = p;
  if (new Set(L).size !== L.length || !L.includes(p.answer)) return 'bad list';
  if (!solvable(L, L, TRIES)) return 'not always solvable in 3';
  if (solvable(L, L, TRIES - 1)) return 'too easy: always solvable in 2';
  const goodFirst = L.filter((g) => firstOk(L, L, g, TRIES)).length;
  if (goodFirst === L.length) return 'first pick does not matter';
  if (goodFirst > L.length - 3) return 'too many safe first picks';
  if (goodFirst < 2) return 'only one safe first pick (too harsh)';
  // every word must share letters with others (no word that is useless noise)
  for (const w of L) if (!L.some((o) => o !== w && [...w].some((c) => o.includes(c)))) return 'isolated word';
  if (!noEarly(L, L, p.answer, TRIES)) return 'a sensible player can open it before try 3';
  return null;
}
