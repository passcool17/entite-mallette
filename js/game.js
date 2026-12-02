// game.js : tirage d'une partie v0.5 (logique pure, sans DOM). Même graine = même partie.
// v0.5.0 (Pascal 22:24) : étape 1 = « Mot mêlé » (le CYD 2 montre 5 lettres mélangées, jamais le mot ; on forme le mot
// sur E1–E5). Les molettes ne servent qu'à des MOTS de 5 lettres. Le n° de série est en CHIFFRES seulement (4 chiffres).
// v0.5.2 : serrures « deux clés, deux mains » (signal vert, fausses alertes en difficile), trappes : choix au joystick,
// tremblement SG90 sur une erreur (limites Électronique), clé I derrière la trappe A, clé II derrière la trappe B.
// v0.4 (plan d'impression v0.8) : 2 trappes (A, B) et 2 serrures (I, II). Les barrettes gardent 3 couleurs ; les 2 trappes
// montrent la couleur réponse et un leurre, donc les 4 variantes de trappe restent justes.
// v0.3 : 5 molettes (mots de 5 lettres), n° de série à 5 lettres, étape 3 = Simon sur 5 barrettes, trappe sur 10 demi-barrettes.
// Paliers cachés ~50/50 : 'moyen' et 'difficile' (choix de Pascal : moyen à difficile, au hasard). Pas de mode facile.
// Tout se déduit de la mallette elle-même (plaque du n° de série, écrans, barre DEL) : aucun manuel externe.

export function mulberry32(a) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const TIME_S = 480;          // 8 min, comme la v0.1.5
export const NSTEPS = 12;
export const WIRE_COLORS = ['rouge', 'noir', 'jaune', 'vert', 'bleu']; // kit Keadic : 5 couleurs, une de chaque (jamais deux pareilles)
export const TRAP_COLORS = ['rouge', 'vert', 'bleu'];
// Anneau cryptex des KY-040 : 20 crans = 1 tour = 20 lettres (sans K, Q, W, X, Y, Z)
export const RING = 'ABCDEFGHIJLMNOPRSTUV';
export const DETENTS = 20;
export const NENC = 5;               // 5 molettes KY-040 (v0.4 / plan v0.8 : en ligne E1–E5)
// Mots de 5 lettres français, toutes leurs lettres sur l'anneau (jamais K, Q, W, X, Y, Z)
// v0.5.0 : mots de l'étape 1 (mot mêlé), rangés par thème (dit à voix haute en moyen). Sans anagramme courante
// (pas CORDE/DÉCOR, LAMPE/PALME, PHARE/HARPE, AGENT/GÉANT, PORTE/OPTER, SABLE/BLASÉ), pour qu'il n'y ait qu'une réponse.
export const THEMES = {
  objet:   ['CABLE', 'VERRE', 'FUSIL', 'PIANO', 'TABLE', 'PLUME'],
  nature:  ['TIGRE', 'ORAGE', 'NUAGE', 'GLACE', 'FLEUR', 'ARBRE'],
  machine: ['RADIO', 'BOMBE', 'ROBOT', 'TRAIN'],
};
export const THEME_NAMES = Object.keys(THEMES);
// v0.6.2 (Pascal 1 déc. : « pas de mots difficiles », « pas de mots pluriels ») : 20 mots simples, au singulier.
export const WORDS = ['PORTE', 'TABLE', 'LAMPE', 'VERRE', 'CABLE', 'PIANO', 'PLUME', 'ROUGE', 'FLEUR', 'ARBRE', 'TIGRE', 'NUAGE', 'ORAGE', 'GLACE', 'SABLE', 'TRAIN', 'ROBOT', 'RADIO', 'BOMBE', 'FUSIL'];
// Simon (étape 3) : 5 barrettes de 8 LED, une couleur par barrette (barrette 1 = câble noir, pulse violet)
export const STICK_COLORS = ['#B44AFF', '#2B7CFF', '#22C55E', '#E53935', '#F5C518'];
export const STICK_NAMES = ['violet', 'bleu', 'vert', 'rouge', 'jaune'];
// constantes K2000 partagées avec le micrologiciel (DESIGN-v0.3, annexe C)
export const SIMON = {
  LEDS: 8, STICKS: 5, STEP_MS: 36, TAIL: 3, LEVELS: [255, 140, 56, 16], SWEEPS: 2, GAP_MS: 200,
  INPUT_STEP_MS: 24, ERROR_ON_MS: 140, ERROR_OFF_MS: 100, ERROR_FLASHES: 2, ERROR_LEVEL: 160,
  SPEEDUP: 0.88, STEP_MIN: 20, GAP_MIN: 120, PENALTY_S: 8,
  // v0.7 (Pascal 1 déc. : « tout l'Entité difficulté moyenne ») : un seul palier. Simon piège : une partie sur deux, un tour
  // (longueur 3, 4 ou 5) se répond à l'envers, annoncé par l'Entité (« Cette fois, à l'envers. »).
  moyen:     { start: 2, target: 5, first: 8000, between: 2500, speedup: false, reverseChance: 0.5 },
};
// v0.5.1 : une note par barrette (gamme pentatonique do ré mi sol la, barrette 1 → 5), jouée dans SPK-L / SPK-R
export const SIMON_NOTES = [262, 294, 330, 392, 440];
// v0.5.1 : étape 10 contre la montre : la barrette 1 se vide LED par LED ; à zéro −8 s, une erreur, et elle se recharge
export const PATCH_CLOCK = { moyen: 30000, PENALTY_S: 8 };
// v0.5.1 : étape 8 (cryptex) : en moyen, la barrette n s'allume à chaque lettre épelée ; en difficile, Réécouter coûte 5 s
export const CRYPTEX_REPLAY_COST_S = 5;
// v0.5.2 : tremblement d'une trappe SG90 sur une erreur (Électronique : ±5–8°, ≤ 3 cycles, 80–120 ms par pas, une porte
// à la fois, puis arrêt ; jamais pendant un son fort ni des DEL vives). ledMax = luminosité max des barrettes pendant le tremblement.
export const SERVO_SHAKE = { deg: 6, cycles: 3, stepMs: 100, ledMax: 0.3 };
// v0.5.2 : étape 2 en difficile, les barrettes s'éteignent 5 s après la consigne ; Réécouter les rallume, −5 s
export const TRAP_BARS = { darkMs: 5000, REPLAY_COST_S: 5 };
// v0.5.2 : étape 7 « deux clés, deux mains ». keyTrap[k] = trappe où dort la clé k (I → A, II → B, Impression 3D :
// clé debout sur la tranche, à gauche, sous la porte). windowMs = écart max entre les deux clés (moyen).
export const KEYS7 = { windowMs: 1000, falseAlerts: { moyen: 0 }, keyTrap: [0, 1], PENALTY_S: 5 };
// v0.5.3 (proposition §6, étapes 5, 6 et 9) :
//  - étape 5, difficile : au bout de 8 s (après la consigne), un mur APPARAÎT et un autre DISPARAÎT (échange, avec glitch) ;
//    le labyrinthe reste toujours résoluble depuis n'importe quelle case.
//  - étape 9 « dans le noir » : on ne voit que les cases autour du point (moyen : carré 3×3, 2 éclairs ; difficile : croix de
//    4 voisines, 1 éclair, sabotage plus long). Appui sur le joystick = éclair d'une seconde qui montre tout, −5 s.
//  - codes 1 et 2 : après une erreur, le clavier est bloqué 3 s (bip bas).
export const MAZE5 = { swapAfterMs: 8000 };
export const DARK9 = {
  moyen: { shape: 'carre', flashes: 2, sabMs: 5500 },
  flashMs: 1000, FLASH_COST_S: 5,
  minPath: 12,   // v0.7 (Pascal 9:06 « le labyrinthe pas trop facile ») : route la plus courte ≥ 12 pas (5×5, 8 au minimum avant)
};
export const KEYPAD_LOCK_MS = 3000;
// timing d'un tour (round = index 0..) : en difficile, ×0,88 par tour réussi, avec planchers
export function simonTiming(tier, round) {
  const P = SIMON[tier] || SIMON.moyen, f = P.speedup ? Math.pow(SIMON.SPEEDUP, round) : 1;
  return { step: Math.max(SIMON.STEP_MIN, Math.round(SIMON.STEP_MS * f)), gap: Math.max(SIMON.GAP_MIN, Math.round(SIMON.GAP_MS * f)) };
}
// durée d'un « temps » (aller-retour K2000) puis pause noire
export const beatMs = (tm) => SIMON.SWEEPS * SIMON.LEDS * tm.step;
// image K2000 d'une barrette au temps t (ms depuis le début du temps) : 8 niveaux 0..255. Seule la barrette active est non nulle.
export function scannerFrame(t, tm, sweeps = SIMON.SWEEPS) {
  const out = new Array(SIMON.LEDS).fill(0);
  const k = Math.floor(t / tm.step); if (k < 0 || k >= sweeps * SIMON.LEDS) return out;
  const sweep = Math.floor(k / SIMON.LEDS), i = k % SIMON.LEDS, fwd = sweep % 2 === 0, head = fwd ? i : SIMON.LEDS - 1 - i;
  for (let d = 0; d <= SIMON.TAIL; d++) { const p = fwd ? head - d : head + d; if (p >= 0 && p < SIMON.LEDS) out[p] = SIMON.LEVELS[d]; }
  return out;
}

// Étapes : face où elle se joue + titre court (bandeau d'état).
export const STEPS = [
  null,
  { face: 'base',   part: 'enc',    title: 'Signal 1 · encodeurs' },
  { face: 'base',   part: 'traps',  title: 'Trappe' },
  { face: 'lid',    part: 'simon',  title: 'Simon · barrettes et prises' },
  { face: 'base',   part: 'wires',  title: 'Baie banane · brancher' },
  { face: 'base',   part: 'cyd2',   title: 'Verrou de signal' },
  { face: 'base',   part: 'keypad', title: 'Code 1' },
  { face: 'base',   part: 'keys',   title: 'Clés I · II' },
  { face: 'base',   part: 'enc',    title: 'Signal 2 · mot (cryptex)' },
  { face: 'base',   part: 'cyd2',   title: 'Verrou saboté' },
  { face: 'base',   part: 'wires',  title: 'Baie banane · 2e couche' },
  { face: 'base',   part: 'keypad', title: 'Code 2' },
  { face: 'base',   part: 'toggleTx', title: 'Levier rouge' },
];

// v0.2.4 : chaque étape tire une VARIANTE de règle dans le bassin de son palier. Deux parties de suite diffèrent
// (app.js compare la signature run.sig à celle de la partie précédente, gardée dans localStorage).
// Bassins de variantes par étape et par palier (moyen / difficile). Toutes se résolvent avec ce qui est sur la mallette
// (plaque, barre DEL, anneau des encodeurs) et ce que l'Entité dicte. Rien n'est jamais écrit à l'écran.
// v0.7 : un seul palier (moyen). patch1 / patch2 = 1re / 2e baie banane JOUÉE (l'ordre varie) ; l'une des deux peut être
// « logique » (règles). code1 = clavier « à trouver » (id 6), code2 = id 11 (écoute ou fragments). word = cryptex (id 8).
export const POOLS = {
  enc1:   { moyen: ['theme'] },
  trap:   { moyen: ['frequente', 'rare', 'gauche', 'moyenne'] },
  patch1: { moyen: ['route', 'echange', 'debranche', 'logique'] },
  code1:  { moyen: ['somme', 'date', 'lettres'] },
  keys:   { moyen: ['ensemble'] },
  word:   { moyen: ['devinette', 'ecoute'] },
  patch2: { moyen: ['double', 'echange', 'logique'] },
  code2:  { moyen: ['ecoute', 'rotation', 'envers'] },
};
export const SLOTS = Object.keys(POOLS);
export const TIERS = ['moyen'];
// v0.7 « Ordre variable » : contraintes (Électronique C1–C5, confirmées ; APP C6–C11, OK Électronique 9:07 ; non testé sur la vraie valise)
export const PART = { 1: 'enc', 8: 'enc', 5: 'maze', 9: 'maze', 4: 'wire', 10: 'wire', 6: 'pad', 11: 'pad' };
export function flowOk(flow, strict = true) {
  if (flow[0] !== 0 || flow[12] !== 12 || flow.length !== 13) return false;
  const pos = {}; flow.forEach((id, i) => { pos[id] = i; });
  if (!(pos[2] < pos[7])) return false;                      // C2 trappe avant les clés
  if (pos[6] < 5 || pos[11] < 5) return false;               // C3 claviers après les 4 fragments
  if (!(pos[6] < pos[11])) return false;                     // C6
  if (!(pos[1] < pos[8])) return false;                      // C7 « Signal un » avant le cryptex
  if (!(pos[5] < pos[9])) return false;                      // C8 labyrinthe éclairé avant le noir
  if (strict) for (let i = 2; i < 12; i++) if (PART[flow[i]] && PART[flow[i]] === PART[flow[i - 1]]) return false;   // C9 (souple)
  return true;
}
export function makeFlow(seed) {
  const r = mulberry32(((seed >>> 0) ^ 0x0de7b1a5) >>> 0), mid = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  for (let k = 0; k < 400; k++) {
    const a = mid.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    const f = [0, ...a, 12]; if (flowOk(f, k < 300)) return f;
  }
  return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];         // repli (ordre v0.6) : un test vérifie qu'il n'arrive jamais
}
// v0.7 « Câbles logiques » : 5 câbles tous branchés, règles (côte à côte / jamais côte à côte / prise du bout / prise N).
// sol = disposition câble → prise ; toute disposition qui respecte toutes les règles est acceptée.
export const PERMS5 = (() => { const out = []; (function p(a, k) { if (k === 5) { out.push(a.slice()); return; } for (let i = k; i < 5; i++) { [a[k], a[i]] = [a[i], a[k]]; p(a, k + 1); [a[k], a[i]] = [a[i], a[k]]; } })([0, 1, 2, 3, 4], 0); return out; })();
export function ruleOk(rl, sol) {
  if (rl.t === 'cote') return Math.abs(sol[rl.a] - sol[rl.b]) === 1;
  if (rl.t === 'pas') return Math.abs(sol[rl.a] - sol[rl.b]) > 1;
  if (rl.t === 'bout') return sol[rl.a] === 0 || sol[rl.a] === 4;
  return sol[rl.a] === rl.s;
}
export const rulesOk = (rules, sol) => sol.every((s) => s != null) && rules.every((rl) => ruleOk(rl, sol));
export function makeLogic(seed) {
  const r = mulberry32(((seed >>> 0) ^ 0x10c1c) >>> 0), int = (n) => Math.floor(r() * n), home = [0, 1, 2, 3, 4];
  for (let k = 0; k < 30; k++) {
    const tgt = PERMS5[int(120)]; if (tgt.every((j, c) => j === c)) continue;
    const cands = [];
    for (let a = 0; a < 5; a++) { if (tgt[a] === 0 || tgt[a] === 4) cands.push({ t: 'bout', a }); for (let b = a + 1; b < 5; b++) cands.push({ t: Math.abs(tgt[a] - tgt[b]) === 1 ? 'cote' : 'pas', a, b }); }
    for (let i = cands.length - 1; i > 0; i--) { const j = int(i + 1); [cands[i], cands[j]] = [cands[j], cands[i]]; }
    const sa = int(5); cands.push({ t: 'slot', a: sa, s: tgt[sa] });
    const rules = []; let sols = PERMS5;
    while (rules.length < 4 && sols.length > 2) {
      let best = null, bn = 1e9;
      for (const c of cands) { if (rules.includes(c)) continue; const n = sols.filter((q) => ruleOk(c, q)).length; if (n < bn && n < sols.length) { bn = n; best = c; } }
      if (!best) break; rules.push(best); sols = sols.filter((q) => ruleOk(best, q));
    }
    if (sols.length > 2 || rulesOk(rules, home)) continue;
    return { target: tgt, rules, sols };
  }
  return null;
}
// v0.7 « Code à trouver » : date de fabrication sur le CYD 2 (jour 1–28, mois 1–12)
export const MONTHS = { fr: ['JANV', 'FEVR', 'MARS', 'AVR', 'MAI', 'JUIN', 'JUIL', 'AOUT', 'SEPT', 'OCT', 'NOV', 'DEC'], en: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] };
export const a1z26 = (ch) => String(ch.charCodeAt(0) - 64).padStart(2, '0');
// nombre d'étapes à règle différente entre deux signatures
export function sigDiff(a, b) {
  if (!a || !b) return SLOTS.length + 1;
  const A = a.split('|'), B = b.split('|');
  let n = A[0] !== B[0] ? 1 : 0;
  for (let i = 1; i < Math.max(A.length, B.length); i++) if (A[i] !== B[i]) n++;
  return n;
}
const nextOnRing = (ch) => RING[(RING.indexOf(ch) + 1) % DETENTS];

export function makeRun(seed) {
  const r = mulberry32(seed >>> 0);
  const int = (n) => Math.floor(r() * n);
  const pick = (a) => a[int(a.length)];
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  r();                                                   // v0.7 : plus de tirage de palier, mais le flux r() reste identique
  const tier = 'moyen', hard = false;
  const v = {}; for (const k of SLOTS) v[k] = pick(POOLS[k][tier]);
  // v0.7 : tirages nouveaux sur des flux dérivés (le contenu tiré par r() ne bouge pas)
  const flow = makeFlow(seed), pos = {}; flow.forEach((id, i) => { pos[id] = i; });
  const re = mulberry32(((seed >>> 0) ^ 0xec0de) >>> 0), ie = (n) => Math.floor(re() * n);

  // ---- n° de série v0.5.0 : 4 chiffres tous différents, affichés « 47-19 » sur le CYD 2 (+ un lot leurre).
  // Il sert aux serrures, au code 2 (décalé) et à la baie banane (rang d'un chiffre). Plus aucune lettre.
  const digits = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 4);
  const serial = `${digits[0]}${digits[1]}-${digits[2]}${digits[3]}`;
  const lot = 100 + int(900); // leurre sur la plaque
  const cues = {};

  // ---- 1. « Mot mêlé » : un mot à thème, ses 5 lettres mélangées sur le CYD 2 (l'énigme, jamais le mot).
  // Mélange : le moins de lettres à leur place possible, et jamais le mot lui-même.
  const theme = pick(THEME_NAMES);
  const word1 = pick(THEMES[theme]);
  let scramble = word1, best = 99;
  for (let k = 0; k < 40; k++) {
    const s = shuffle(word1.split('')).join('');
    if (s === word1) continue;
    const fixed = [...s].filter((ch, i) => ch === word1[i]).length;
    if (fixed < best) { best = fixed; scramble = s; if (fixed === 0) break; }
  }
  const encLetters = word1.split('');
  const enc1 = encLetters.map((ch) => RING.indexOf(ch));
  cues[1] = v.enc1 === 'theme' ? ['clue_mot_melange', `theme_${theme}`] : ['clue_mot_melange'];

  // ---- 2. trappe (v0.3) : 5 barrettes × 2 moitiés de 4 LED = 10 segments. bar[0] = moitié gauche de la barrette 1.
  // v0.7.6 : gabarit unique [6, 3, 1] et placement structuré (3 barrettes monochromes de la couleur
  // fréquente, 1 monochrome moyenne, 1 mixte moyenne/rare). Les comptes sur les 10 moitiés ET sur
  // les 5 barrettes entières (voix : « parmi les cinq barrettes ») ont alors une majorité stricte unique.
  // Une barrette 4+4 n'oppose jamais les deux couleurs des trappes A et B.
  // Les gabarits [5, 3, 2] et [5, 4, 1] plus un mélange libre des 10 moitiés pouvaient afficher
  // 4 vert + 4 rouge sur une même barrette alors que A/B étaient VERT/ROUGE ; [5, 4, 1] pouvait
  // aussi laisser 2 barrettes entières à 2 couleurs, sans majorité.
  const counts = pick([[6, 3, 1]]);                      // un seul gabarit sûr ; pick() conserve le flux RNG
  const order = shuffle(TRAP_COLORS);                      // order[0] = la plus présente … order[2] = la plus rare
  const freq = order[0], mid = order[1], rare = order[2];
  const mixed = shuffle([mid, rare]);
  const bar = shuffle([[freq, freq], [freq, freq], [freq, freq], [mid, mid], mixed]).flat();
  const trapColor = { frequente: freq, moyenne: mid, rare, gauche: bar[0] }[v.trap];
  // v0.4 : 2 trappes (A, B) : couleur réponse + une autre. Le leurre n'est jamais le partenaire
  // de la barrette mixte si la réponse est dessus, pour qu'aucune barrette 4+4 ne soit A contre B.
  const partner = (c) => (c === mid ? rare : c === rare ? mid : null);
  const trapDecoys = TRAP_COLORS.filter((c) => c !== trapColor && c !== partner(trapColor));
  const trapColors = shuffle([trapColor, pick(trapDecoys)]);
  const trap = trapColors.indexOf(trapColor);              // index 0..1
  cues[2] = [`clue_trappe_${v.trap}`];

  // ---- 3. Simon (v0.3) : série de barrettes 0..4 (répétitions permises, même de suite). On la reproduit en touchant
  // les prises sous les barrettes. Moyen : tours de 2 à 5 ; difficile : 3 à 6, plus rapide à chaque tour.
  const sp = SIMON[tier];
  const simon = { seq: Array.from({ length: sp.target }, () => int(5)), start: sp.start, target: sp.target, first: sp.first, between: sp.between, reversedLen: 0 };
  { const rs = mulberry32(((seed >>> 0) ^ 0x51e0) >>> 0); if (rs() < sp.reverseChance) simon.reversedLen = 3 + Math.floor(rs() * 3); }   // v0.7 Simon piège
  cues[3] = ['clue_simon', 'clue_simon_noir', 'simon_notes'];   // v0.5.1 : « Écoute les notes. »

  // ---- 4 et 10. baie banane 5x5 : 5 câbles ancrés sur la base (ports 0..4, couleurs toutes différentes),
  // chacun se branche dans N'IMPORTE LAQUELLE des 5 prises (0..4 = prises 1..5). Départ : câble c → prise c.
  // Une consigne = req { câble: prise | null (débranché) } ; les autres câbles sont libres.
  const wires = shuffle(WIRE_COLORS);
  const cab = (c) => `cable_${wires[c]}`, pr = (s) => `prise_${s + 1}`;
  const two = () => { const a = int(5); let b = int(4); if (b >= a) b++; return [a, b]; };
  const patchOf = (kind, layer) => {
    const head = layer === 1 ? 'clue_patch' : 'clue_patch2';
    if (kind === 'route') { const [A, N] = two(); return { kind, req: { [A]: N }, cues: ['clue_patch_route', cab(A), pr(N)] }; }
    if (kind === 'echange') { const [X, Y] = two(); return { kind, req: { [X]: Y, [Y]: X }, cues: [`${head}_echange`, cab(X), 'patch_et', cab(Y), 'patch_echange_fin'] }; }
    if (kind === 'debranche') { const [X, Y] = two(); return { kind, req: { [X]: null, [Y]: null }, cues: ['clue_patch_debranche', cab(X), 'patch_et', cab(Y), 'patch_laisse_deux'] }; }
    // serie (v0.5.0) : prise = rang (1..4) d'un CHIFFRE parmi les 4 chiffres du n° de série ; le câble ne part pas déjà de cette prise
    const rank = int(4); let A = int(4); if (A >= rank) A++;
    if (kind === 'serie' && layer === 1) return { kind, req: { [A]: rank }, cues: ['clue_patch_serie', cab(A), 'patch_rang_chiffre', `chiffre_${digits[rank]}`] };
    // couche 2 « serie » : débranche B, puis A dans la prise au rang du chiffre
    let B = int(4); if (B >= A) B++; if (B === rank) B = [0, 1, 2, 3, 4].find((c) => c !== A && c !== rank);
    if (kind === 'serie') return { kind, req: { [B]: null, [A]: rank }, cues: ['clue_patch2_serie', cab(B), 'patch_laisse', cab(A), 'patch_rang_chiffre', `chiffre_${digits[rank]}`] };
    // double (v0.2.3) : débranche B et laisse-le débranché, puis C dans la prise M
    const [Bd, C] = two(); let M = int(4); if (M >= C) M++; if (M === Bd) M = [0, 1, 2, 3, 4].find((s) => s !== C && s !== Bd);
    return { kind, req: { [Bd]: null, [C]: M }, cues: ['clue_patch_double', cab(Bd), 'patch_laisse', cab(C), pr(M)] };
  };
  // v0.7 : patch1 = 1re baie JOUÉE, patch2 = 2e (« Deuxième couche » reste juste quel que soit l'ordre). Une seule logique au plus.
  if (v.patch1 === 'logique' && v.patch2 === 'logique') v.patch2 = 'double';
  const logic = (v.patch1 === 'logique' || v.patch2 === 'logique') ? makeLogic(seed) : null;
  if (!logic) { if (v.patch1 === 'logique') v.patch1 = 'route'; if (v.patch2 === 'logique') v.patch2 = 'double'; }
  const logicPatch = () => ({ kind: 'logique', req: null, rules: logic.rules, target: logic.target, nsol: logic.sols.length,
    cues: ['clue_patch_logique', ...logic.rules.flatMap((rl) => rl.t === 'slot' ? [cab(rl.a), pr(rl.s)] : rl.t === 'bout' ? [cab(rl.a), 'patch_bout'] : [cab(rl.a), 'patch_et', cab(rl.b), rl.t === 'cote' ? 'patch_cote' : 'patch_pas_cote'])] });
  const pA = v.patch1 === 'logique' ? (patchOf('route', 1), logicPatch()) : patchOf(v.patch1, 1);   // patchOf consomme r() : même flux
  const pB = v.patch2 === 'logique' ? (patchOf('double', 2), logicPatch()) : patchOf(v.patch2, 2);
  const first4 = pos[4] < pos[10];
  const patch1 = first4 ? pA : pB, patch2 = first4 ? pB : pA;   // patch1 = id 4, patch2 = id 10
  cues[4] = patch1.cues; cues[10] = patch2.cues;

  // ---- 5 et 9. verrous de signal : labyrinthe 5x5 visible sur le CYD 2
  const maze1 = makeMaze(5, r); let maze2 = makeMaze(5, r);
  { const rm = mulberry32(((seed >>> 0) ^ 0x3a2e) >>> 0); for (let k = 0; k < 60 && maze2.path.length < DARK9.minPath; k++) maze2 = makeMaze(5, rm); }   // v0.7 noir : route ≥ 12
  const swap5 = hard ? wallSwap(maze1, seed) : null;     // v0.5.3 : jamais tiré avec r() (les autres tirages ne bougent pas)

  // ---- fragments (dictés après les étapes 1, 3, 4, 5, jamais écrits) ; codes 1 et 2 = règles tirées
  const frags = Array.from({ length: 4 }, () => int(10));
  // v0.7 « Écoute » : un seul mémo par partie, dit une fois au succès de l'étape jouée 2 rangs avant le rappel (rang ≥ 5).
  let memo = null;
  { const tgts = ie(2) ? [11, 8] : [8, 11];
    if (v.code2 !== 'ecoute' && v.word !== 'ecoute') tgts.length = 0;
    for (const t of tgts) { if (pos[t] - 2 >= 5) { memo = { target: t, at: pos[t] - 2, source: flow[pos[t] - 2] }; break; } }
    if (memo && memo.target === 11) { v.code2 = 'ecoute'; if (v.word === 'ecoute') v.word = 'devinette'; }
    else if (memo) { v.word = 'ecoute'; if (v.code2 === 'ecoute') v.code2 = ['rotation', 'envers'][ie(2)]; }
    else { if (v.code2 === 'ecoute') v.code2 = ['rotation', 'envers'][ie(2)]; if (v.word === 'ecoute') v.word = 'devinette'; } }
  // v0.7 « Code à trouver » (id 6) : somme (fragment + chiffre du n° au même rang), date (JJMM), lettres (A1Z26 du mot 1)
  if (v.code1 === 'lettres' && !(pos[1] < pos[6])) v.code1 = ['somme', 'date'][ie(2)];
  const fab = { d: 1 + ie(28), m: 1 + ie(12) };
  const code1 = v.code1 === 'somme' ? frags.map((f, i) => (f + digits[i]) % 10).join('')
    : v.code1 === 'date' ? String(fab.d).padStart(2, '0') + String(fab.m).padStart(2, '0') : a1z26(word1[0]) + a1z26(word1[1]);
  const memoDigits = Array.from({ length: 4 }, () => ie(10));
  const code2 = (v.code2 === 'ecoute' ? memoDigits : v.code2 === 'rotation' ? [frags[2], frags[3], frags[0], frags[1]] : frags.slice().reverse()).join('');
  cues[6] = [`clue_code_${v.code1}`]; cues[11] = [v.code2 === 'ecoute' ? 'clue_code_ecoute' : `clue_code2_${v.code2}`];

  // ---- 7. clés I, II (v0.4 : 2 serrures) : chacune « pèse » un chiffre (I = 1er, II = 2e) ; légère → lourde ou l'inverse
  const keyOrder = [0, 1].sort((a, b) => (v.keys === 'lourde' ? digits[b] - digits[a] : digits[a] - digits[b]));
  cues[7] = v.keys === 'ensemble' ? ['cles_intro'] : ['cles_intro', `clue_cles_${v.keys}`];

  // ---- mensonges (œil rouge) : faux fragments ; le reste de la pression est dans app.js (pendant chaque choix)
  const fragLies = shuffle([0, 1, 2, 3]).slice(0, hard ? 3 : 2).sort();
  const lies = { fragLies, encFalse: hard, wire2False: hard, keysTwice: hard };
  // leurre de branchement : un câble et une prise qui violent la consigne
  const wrongPlug = (p) => {
    if (!p.req) { const c = p.target.findIndex((j, k) => j !== k); return { cable: c, socket: c }; }   // v0.7 logique : leurre = câble remis chez lui
    const ent = Object.entries(p.req).map(([c, s]) => [+c, s]);
    const tgt = ent.find(([, s]) => s != null);
    if (tgt) { const others = [0, 1, 2, 3, 4].filter((c) => c !== tgt[0]); return { cable: others[int(4)], socket: tgt[1] }; }
    const c = ent[0][0]; let s = int(4); if (s >= c) s++; return { cable: c, socket: s };
  };
  const decoys = { wire1: wrongPlug(patch1), wire2: wrongPlug(patch2), frags: frags.map((f) => (f + 1 + int(9)) % 10), keys: keyOrder.slice().reverse() };

  // ---- 8. cryptex : 5 encodeurs (anneau de 20) ; l'Entité épelle un mot (ordre / à l'envers / « lettre suivante »)
  const word = pick(WORDS.filter((w) => w !== word1));    // v0.5.0 : jamais le mot de l'étape 1
  const encWord = word;                                     // v0.7 : devinette ou écoute, le mot se compose tel quel
  const enc2 = encWord.split('').map((ch) => RING.indexOf(ch));
  const spell = word;
  cues[8] = v.word === 'ecoute' ? ['clue_mot_ecoute'] : ['clue_devinette', `dev_${word.toLowerCase()}`];
  decoys.word = RING[(enc2[0] + 3 + int(15)) % DETENTS];
  if (memo) memo.cues = ['ecoute_retiens', ...(memo.target === 11 ? memoDigits.map((d) => `chiffre_${d}`) : word.split('').map((ch) => `lettre_${ch.toLowerCase()}`))];
  const sig = [tier, ...SLOTS.map((k) => v[k]), flow.join('.')].join('|');
  return {
    seed: seed >>> 0, tier, v, sig, serial, lot, digits, theme, word1, scramble, encLetters,
    enc1, enc2, word, encWord, spell, bar, counts, order, trapColors, trap, simon,
    wires, patch1, patch2, maze1, maze2, swap5, frags, code1, code2, keyOrder, lies, cues,
    decoys, flow, pos, memo, fab, memoDigits,
  };
}

// Labyrinthe parfait (DFS) n x n. walls[y][x] = bits N1 E2 S4 W8 (1 = mur). Départ en bas à gauche, cible en haut à droite.
export const DIRS = { up: [0, -1, 1, 4], right: [1, 0, 2, 8], down: [0, 1, 4, 1], left: [-1, 0, 8, 2] };
export function makeMaze(n, r) {
  const walls = Array.from({ length: n }, () => Array(n).fill(15));
  const seen = Array.from({ length: n }, () => Array(n).fill(false));
  const stack = [[0, n - 1]]; seen[n - 1][0] = true;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const opts = Object.values(DIRS).filter(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < n && ny < n && !seen[ny][nx]; });
    if (!opts.length) { stack.pop(); continue; }
    const [dx, dy, b, ob] = opts[Math.floor(r() * opts.length)];
    walls[y][x] &= ~b; walls[y + dy][x + dx] &= ~ob; seen[y + dy][x + dx] = true; stack.push([x + dx, y + dy]);
  }
  return { n, walls, start: [0, n - 1], goal: [n - 1, 0], path: solveMaze(walls, n, [0, n - 1], [n - 1, 0]) };
}
// v0.5.3 : échange de mur (étape 5, difficile). Ferme un passage de la solution, en ouvre un autre qui reconnecte les deux
// moitiés : l'arbre reste connexe, donc résoluble de toute case. Tirage déterministe par la graine, sans toucher à r().
export function wallSwap(maze, seed) {
  const n = maze.n, rr = mulberry32(((seed >>> 0) ^ 0x5a17c3) >>> 0);
  const cells = [maze.start.slice()];
  for (const d of maze.path) { const c = cells[cells.length - 1]; cells.push([c[0] + DIRS[d][0], c[1] + DIRS[d][1]]); }
  const cands = [];
  for (let i = 1; i + 2 < cells.length; i++) {            // pas la 1re ni la dernière case de la route
    const a = cells[i], b = cells[i + 1], dir = maze.path[i];
    const side = new Set([a.join()]), q = [a];             // moitié de la route côté départ, sans passer par a-b
    while (q.length) {
      const c = q.shift();
      for (const dd of Object.keys(DIRS)) {
        if (!canMove(maze, c, dd)) continue;
        const nb = [c[0] + DIRS[dd][0], c[1] + DIRS[dd][1]];
        if (c[0] === a[0] && c[1] === a[1] && nb[0] === b[0] && nb[1] === b[1]) continue;
        if (!side.has(nb.join())) { side.add(nb.join()); q.push(nb); }
      }
    }
    for (const k of side) {
      const c = k.split(',').map(Number);
      for (const dd of Object.keys(DIRS)) {
        const nb = [c[0] + DIRS[dd][0], c[1] + DIRS[dd][1]];
        if (nb[0] < 0 || nb[1] < 0 || nb[0] >= n || nb[1] >= n || side.has(nb.join()) || canMove(maze, c, dd)) continue;
        cands.push({ close: { x: a[0], y: a[1], d: dir }, open: { x: c[0], y: c[1], d: dd } });
      }
    }
  }
  return cands.length ? cands[Math.floor(rr() * cands.length)] : null;
}
// pose ou retire un mur (des deux côtés) ; renvoie la nouvelle route la plus courte depuis le départ
export function setWall(maze, x, y, d, closed) {
  const [dx, dy, b, ob] = DIRS[d];
  if (closed) { maze.walls[y][x] |= b; maze.walls[y + dy][x + dx] |= ob; } else { maze.walls[y][x] &= ~b; maze.walls[y + dy][x + dx] &= ~ob; }
  maze.path = solveMaze(maze.walls, maze.n, maze.start, maze.goal);
}
export function canMove(maze, [x, y], dir) {
  const [dx, dy, b] = DIRS[dir]; const nx = x + dx, ny = y + dy;
  if (nx < 0 || ny < 0 || nx >= maze.n || ny >= maze.n) return false;
  return !(maze.walls[y][x] & b);
}
// suite de directions la plus courte (BFS)
function solveMaze(walls, n, s, g) {
  const prev = new Map(), key = ([x, y]) => `${x},${y}`, q = [s]; prev.set(key(s), null);
  while (q.length) {
    const c = q.shift(); if (c[0] === g[0] && c[1] === g[1]) break;
    for (const [d, [dx, dy, b]] of Object.entries(DIRS)) {
      const nx = c[0] + dx, ny = c[1] + dy;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n || (walls[c[1]][c[0]] & b) || prev.has(`${nx},${ny}`)) continue;
      prev.set(`${nx},${ny}`, [c, d]); q.push([nx, ny]);
    }
  }
  const out = []; let k = key(g);
  while (prev.get(k)) { const [c, d] = prev.get(k); out.unshift(d); k = key(c); }
  return out;
}
