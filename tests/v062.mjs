// v0.6.2 : 20 mots simples au singulier, thèmes limités à ces mots, indice 3 des étapes 1 et 8 = 1re ET 2e lettre.
// node tests/v062.mjs (logique pure, sans navigateur)
import { readFileSync, existsSync } from 'node:fs';
import { WORDS, THEMES, RING, makeRun } from '../js/game.js';
import { hintCues, hintStrip, GUIDE_CUES, HINT_COST } from '../js/guide.js';
import { STRINGS as EN } from '../strings/en.js';
import { STRINGS as FR } from '../strings/fr.js';

let fails = 0;
const ok = (name, cond, info) => { console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}`); if (!cond) { fails++; if (info !== undefined) console.log('     ', JSON.stringify(info)); } };
const WANT = 'PORTE TABLE LAMPE VERRE CABLE PIANO PLUME ROUGE FLEUR ARBRE TIGRE NUAGE ORAGE GLACE SABLE TRAIN ROBOT RADIO BOMBE FUSIL'.split(' ');
const GONE = 'SIGNE CODES SONDE PANNE OMBRE TEMPS VAGUE ACIER AGENT LIGNE FORGE PISTE CORDE PHARE'.split(' ');
ok('WORDS = exactement les 20 mots de Pascal', WORDS.length === 20 && new Set(WORDS).size === 20 && WANT.every((w) => WORDS.includes(w)), WORDS);
ok('aucun mot retiré ne reste', !GONE.some((w) => WORDS.includes(w) || Object.values(THEMES).flat().includes(w)));
ok('chaque mot : 5 lettres, toutes sur l’anneau', WORDS.every((w) => w.length === 5 && [...w].every((ch) => RING.includes(ch))));
ok('thèmes : seulement des mots de WORDS', Object.values(THEMES).flat().every((w) => WORDS.includes(w)), THEMES);
ok('thèmes : OMBRE, VAGUE, SONDE retirés', !['OMBRE', 'VAGUE', 'SONDE'].some((w) => Object.values(THEMES).flat().includes(w)));
const man = JSON.parse(readFileSync(new URL('../voix/manifest.json', import.meta.url), 'utf8'));
const byId = new Map(man.cues.map((c) => [c.id, c]));
ok('manifeste 0.6.2 : hint3_deuxieme_lettre et hint3_molette2 en MP3 (Voix), textes = micrologiciel', man.version === '0.6.2' && ['hint3_deuxieme_lettre', 'hint3_molette2'].every((id) => byId.get(id)?.mp3Ready === true && byId.get(id).category === 'hint' && existsSync(new URL(`../voix/${id}.mp3`, import.meta.url)))
  && byId.get('hint3_deuxieme_lettre').text === 'La deuxième lettre est' && byId.get('hint3_molette2').text === 'Molette deux :');
ok('manifeste : pistes DFPlayer uniques', new Set(man.cues.map((c) => c.dfplayerTrack)).size === man.cues.length);
ok('hint3_molette2 n’est plus dit par le jeu (fichier gardé)', !GUIDE_CUES.includes('hint3_molette2'));
ok('GUIDE_CUES : toutes dans le manifeste', GUIDE_CUES.every((id) => byId.has(id)), GUIDE_CUES.filter((id) => !byId.has(id)));
let bad1 = [], bad8 = [], seen1 = new Set(), seen8 = new Set();
for (let seed = 0; seed < 400; seed++) {
  const r = makeRun(seed);
  seen1.add(r.word1); seen8.add(r.word);
  if (!WORDS.includes(r.word1) || !WORDS.includes(r.word)) bad1.push(['mot hors liste', seed]);
  const h1 = hintCues(r, 1, 3), h8 = hintCues(r, 8, 3);
  const L = (ch) => `lettre_${ch.toLowerCase()}`;
  if (h1.join() !== ['hint3_mot_melange', L(r.word1[0]), 'hint3_deuxieme_lettre', L(r.word1[1])].join()) bad1.push([seed, h1]);
  if (h8.join() !== ['hint3_mot_melange', L(RING[r.enc2[0]]), 'hint3_deuxieme_lettre', L(RING[r.enc2[1]])].join()) bad8.push([seed, h8]);
}
ok('indice 3 étape 1 : 1re et 2e lettre du mot (400 graines)', !bad1.length, bad1.slice(0, 3));
ok('indice 3 étape 8 : mêmes répliques qu’à l’étape 1, lettres des molettes 1 et 2 (lettres réglées, « suivante » compris) (400 graines)', !bad8.length, bad8.slice(0, 3));
ok('étape 1 : tous les mots des thèmes sortent', Object.values(THEMES).flat().every((w) => seen1.has(w)), [...seen1]);
ok('étape 8 : les 20 mots sortent', WORDS.every((w) => seen8.has(w)), [...seen8]);
ok('coût indice 3 inchangé (30 s)', HINT_COST[3] === 30);
ok('textes : EN puis FR, bandeau FR = guide', EN.HINT3_TWO_LETTERS === 'the 1st and 2nd letters' && FR.HINT3_TWO_LETTERS === 'la 1re et la 2e lettre'
  && hintStrip(1, 3) === `Indice : ${FR.HINT3_TWO_LETTERS}` && hintStrip(8, 3) === `Indice : ${FR.HINT3_TWO_LETTERS}`);
console.log(fails ? `\nV062 FAIL ${fails}` : '\nV062 PASS');
process.exit(fails ? 1 : 0);
