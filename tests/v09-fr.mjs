// tests/v09-fr.mjs : 0.9.5 strings. French and English files have the same keys, every challenge has a manual page in both languages,
// the clue answers stay valid in French (engine unchanged), accents and non-breaking spaces are right, the manual gives no real answer.
// Node only, no browser. Run: node tests/v09-fr.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as E from '../js/v09/engine.js';
import { pageIds } from '../js/v09/manual.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (f) => readFileSync(path.join(ROOT, f), 'utf8');
const EN = JSON.parse(rd('strings/v09-en.json')), FR = JSON.parse(rd('strings/v09-fr.json'));
let bad = 0; const fail = (a, b = '') => { bad++; console.error('FAIL', a, b); };
const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
const strings = (o) => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? strings(v) : []));
const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const at = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);

// 1. same keys in both files (the _note key is the only one allowed to differ), same placeholders, same speaker
const ke = keys(EN).filter((k) => !k.startsWith('_')).sort(), kf = keys(FR).filter((k) => !k.startsWith('_')).sort();
for (const k of ke) if (!kf.includes(k)) fail('FR is missing', k);
for (const k of kf) if (!ke.includes(k)) fail('FR has an extra key', k);
for (const k of ke) { const a = at(EN, k), b = at(FR, k); if (typeof a === 'string' && typeof b === 'string' && holes(a) !== holes(b)) fail('placeholders differ', `${k}: ${holes(a)} vs ${holes(b)}`); if (typeof a === 'string' && !String(b ?? '').trim()) fail('empty FR text', k); }
for (const id of Object.keys(EN.voice)) if (EN.voice[id].who !== FR.voice[id]?.who) fail('speaker differs', id);

// 2. every voice id the engine can say has a French line
for (const id of E.VOICE_IDS) if (!FR.voice[id]?.text) fail('FR voice id missing', id);
console.log(`voices: ${E.VOICE_IDS.length} engine ids, ${Object.keys(FR.voice).length} FR lines`);

// 3. manual: one page per challenge (cal, j1..j10 incl. call) + intro, in EN and FR, every field filled
const ids = pageIds(E.ORDER); let pages = 0;
for (const [name, S] of [['EN', EN], ['FR', FR]]) {
  for (const id of ids) {
    const p = S.manual?.pages?.[id]; if (!p) { fail(`${name} manual page missing`, id); continue; }
    pages++; for (const f of ['title', 'goal', 'case', 'phone', 'example', 'cost', 'hint']) if (!String(p[f] || '').trim()) fail(`${name} manual ${id}.${f} empty`);
  }
  for (const id of Object.keys(S.manual.pages)) if (!ids.includes(id)) fail(`${name} manual page for an unknown step`, id);
  for (const f of ['goal', 'case', 'phone', 'example', 'cost', 'hint']) if (!S.manual.labels[f]) fail(`${name} manual label missing`, f);
}
for (const G of ['j1', 'j6', 'j10']) if (!E.ORDER.includes(G)) fail('engine order changed', G);
console.log(`manual: ${ids.length} pages x 2 languages = ${pages} found`);
const timerWords = [[EN, /never pauses/i], [FR, /ne s.arrête jamais/i]];
for (const [S, re] of timerWords) if (!re.test(S.manual.pages.intro.cost)) fail('manual must say the clock never pauses');

// 4. clue answers stay valid in French (engine unchanged: OCEAN, ROGUE, EUGOR, ring alphabet has no accents)
const P = E.generate(1);
const W = { j1: P.j1?.word ?? 'OCEAN', j6: P.j6?.word ?? 'ROGUE', j10: P.j10?.word ?? 'EUGOR' };
if (W.j1 !== 'OCEAN' || W.j6 !== 'ROGUE' || W.j10 !== 'EUGOR') fail('engine words changed', JSON.stringify(W));
for (const w of Object.values(W)) for (const ch of w) if (!E.ALPHA.includes(ch)) fail('answer letter not on the knob ring', ch);
if (W.j10 !== [...W.j6].reverse().join('')) fail('J10 word is not J6 reversed');
if (!/cinq lettres/i.test(FR.voice['j1.intro'].text)) fail('j1.intro must still say five letters');
if (W.j1.length !== 5) fail('J1 word is not five letters');
if (fold(FR.voice['j1.after'].text.split(/[ .]/)[0]) !== W.j1) fail('j1.after must open with the J1 word (same letters, accent folded)', FR.voice['j1.after'].text);
if (fold(FR.voice['j6.after'].text.split(/[ .]/)[0]) !== W.j6) fail('j6.after must open with the J6 word', FR.voice['j6.after'].text);
if (!/à l.envers/i.test(FR.voice['j10.intro'].text) || !/à l.envers/i.test(FR.voice['j10.h2'].text)) fail('J10 clues must say backward (à l’envers)');
if (!/lettres manquantes forment un mot/i.test(FR.voice['j6.h2'].text)) fail('j6.h2 must still say the two missing letters make a word');
if (!/lapin/i.test(FR.voice['j6.after'].text)) fail('rabbit foot line (patte de lapin) only in j6.after');
for (const [id, v] of Object.entries(FR.voice)) if (id !== 'j6.after' && /lapin/i.test(v.text)) fail('lapin outside j6.after', id);
for (const [id, hs] of [['j1.h3', 'a,b'], ['j2.h3', 'j,p'], ['j3.h3', 'n'], ['j5.h3', 'd'], ['j6.h3', 'l,n'], ['j7.h3', 'j'], ['j10.h3', 'a,b']]) if (holes(FR.voice[id].text) !== hs) fail('placeholders of', id);
for (const bad of ['Sevastopol', 'Ethan', 'Hunt', 'Gabriel', 'Grace', 'Benji', 'Luther', 'Kittridge', 'Mission', 'Impossible']) if (JSON.stringify(FR).includes(bad)) fail('banned name in FR strings', bad);

// 5. the manual gives no real answer: not the three words, not any real 4-digit code of seeds 0..9999
const manualText = JSON.stringify([EN.manual, FR.manual]);
for (const w of Object.values(W)) if (fold(manualText).includes(w)) fail('manual contains a real answer word', w);
const real = new Set(); for (let s = 0; s < 10000; s++) { const Q = E.generate(s); real.add(E.j5Code(Q)); real.add(E.j9Code(Q)); }
for (const m of manualText.matchAll(/\b(\d)[ ,]*(\d)[ ,]*(\d)[ ,]*(\d)\b/g)) { const c = m.slice(1).join(''); if (real.has(c)) fail('manual example equals a real code', c); }
console.log(`manual answers: none of OCEAN/ROGUE/EUGOR, no example equals one of ${real.size} real codes (seeds 0..9999)`);
for (const [name, S] of [['FR', FR], ['EN', EN]]) {
  if (!String(S.plates.coreAccessSub).includes('I\u00a0+\u00a0II')) fail(`${name} coreAccessSub must keep "I + II" together with nbsp`, JSON.stringify(S.plates.coreAccessSub));
}


// 6. typography: no ordinary space before : ? ! ; » (use U+00A0), no narrow no-break space (missing from the fonts), only characters the fonts have
const OK_EXTRA = new Set([...' «»’…·œ\u00a0']);
let nb = 0, odd = new Set();
for (const s of strings({ ...FR, screen: {} })) {
  if (/ [?!:;»]/.test(s) || /« /.test(s)) fail('ordinary space before French punctuation', s.slice(0, 60));
  if (/[?!;»]/.test(s) || /\u00a0:/.test(s)) nb++;
  for (const ch of s) if (ch.charCodeAt(0) > 0x7e && !/[À-ÿ]/.test(ch) && !OK_EXTRA.has(ch)) odd.add(ch);
}
if (odd.size) fail('characters the fonts may not have', [...odd].join(' '));
if (!nb) fail('no non-breaking space found at all');
console.log(`typography: ${nb} strings use a non-breaking space, character set ok`);

// 7. the French defaults written in case09.html equal strings/v09-fr.json (no drift between the markup and the file)
const html = rd('case09.html'); let n = 0;
for (const m of html.matchAll(/data-t="([\w.]+)"[^>]*>([^<]*)</g)) { n++; const v = at(FR, m[1]); if (typeof v === 'string' && v.replace(/\u00a0/g, ' ') !== m[2].replace(/\u00a0/g, ' ')) fail('case09.html default differs from FR', `${m[1]}: "${m[2]}" vs "${v}"`); }
for (const m of html.matchAll(/data-t-aria="([\w.]+)"/g)) if (typeof at(FR, m[1]) !== 'string') fail('data-t-aria key not in FR', m[1]);
for (const m of html.matchAll(/aria-label="([^"]+)" data-t-aria="([\w.]+)"/g)) if (at(FR, m[2]) !== m[1]) fail('aria default differs from FR', `${m[2]}: ${m[1]}`);
console.log(`markup: ${n} data-t defaults match the FR file`);
if (!/<html lang="fr">/.test(html)) fail('default language of case09.html is not fr');

if (bad) { console.error(`${bad} problem(s)`); process.exit(1); }
console.log('v09-fr: all checks pass');
