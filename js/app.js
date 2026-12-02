// app.js : La mallette de l'Entité v0.3 : une seule vue, la mallette ouverte (couvercle intérieur + base).
// v0.3 : étape 3 = Simon sur 5 barrettes WS2812B (effet K2000) en touchant les prises ; 5 molettes ; chrono TM1637 rouge ; plus d'OLED.
// Tout est à l'intérieur de la valise. Deux leviers à capot : bleu (armement) et rouge (TRANSMIT, la fin).
// KY-040 : on tourne le bouton lui-même (20 crans = anneau de 20 lettres A-V, JAMAIS de chiffres ; chiffres = clavier 4x4).
// Baie banane 5x5 : n'importe quel câble dans n'importe quelle prise (glisser ou toucher). CYD 2 : n° de série + bouton RÉÉCOUTER (labyrinthe aux étapes 5 et 9).
// Règle de Pascal : aucun code ni réponse calculée écrit à l'écran (sauf ?debug=1). L'Entité dicte (voix), puis presse et ment (œil rouge)
// pendant que tu choisis. À l'étape 10 le bandeau reprend la consigne de câblage dictée, visible jusqu'à la réussite.
// Paliers cachés ~50/50 (moyen / difficile), ?seed=N reproductible, ?debug=1 expose window.__entiteDebug.
// v0.2.4 : voix PAR-DESSUS la musique (−8 dB sous la voix), jauge de batterie 3S sur le CYD 2, variantes d'énigmes
// tirées par étape (deux parties de suite ne se ressemblent pas : signature de la partie précédente dans localStorage).
import { createEye } from './eye.js?v=0.7.6';
import { EYE, deepMerge } from './eye-config.js?v=0.7.6';
import { makeRun, sigDiff, TIME_S, NSTEPS, STEPS, canMove, DIRS, RING, DETENTS, NENC, SIMON, STICK_COLORS, STICK_NAMES, simonTiming, beatMs, scannerFrame, PATCH_CLOCK, CRYPTEX_REPLAY_COST_S, SERVO_SHAKE, TRAP_BARS, KEYS7, MAZE5, DARK9, KEYPAD_LOCK_MS, setWall, rulesOk } from './game.js?v=0.7.6';
import { openBattery, LOW as BATT_LOW, PACK } from './battery.js?v=0.7.6';
import { setVoiceFast, initAudio, speak, stopVoice, voiceLevel, setMuted, isMuted, setVolume, getVolume, audioGraph, DUCK, setCaptionHandler, startMusic, setMusicIntensity, stopMusic, voiceLog, voiceStats, musicStats, ttsAvailable, setCueHook, isSpeaking, preloadJingle, playJingle, stopJingle, jingleStats } from './audio.js?v=0.7.6';
import { sfx } from './sfx.js?v=0.7.6';
import { preloadAll } from './preload.js?v=0.7.6';
import { OBJECTIVE, MODULES, HINT_COST, AUTO_HINT_MS, hintCues, hintStrip, objectiveIds, objectiveId } from './guide.js?v=0.7.6';
import { cue, loadManifest, sentence } from './voice-manifest.js?v=0.7.6';
import { t } from './i18n.js?v=0.7.6';

const VERSION = '0.7.6';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const q = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SEED_Q = q.has('seed') && /^\d+$/.test(q.get('seed')) ? Number(q.get('seed')) >>> 0 : null;
const DEBUG = q.get('debug') === '1';
const newSeed = () => (SEED_Q ?? (crypto.getRandomValues?.(new Uint32Array(1))[0] ?? Math.floor(Math.random() * 2 ** 32))) >>> 0;
const canVibrate = typeof navigator.vibrate === 'function';
const buzz = (p) => { if (canVibrate) { try { navigator.vibrate(p); } catch { /* rien */ } } };
const fmtPct = (v) => v.toFixed(1).replace('.', ',') + ' %';
const LED = { rouge: '#ff3b30', vert: '#36f08a', bleu: '#3d8bff', ambre: '#ffb020', cyan: '#62d6ff', off: null };
const WIRE = { rouge: '#e53935', noir: '#1b1d22', jaune: '#f5c518', vert: '#22c55e', bleu: '#2b7cff' }; // kit Keadic : 5 couleurs, une de chaque
const ORD = ['1er', '2e', '3e', '4e', '5e'];

// ================= état =================
let run = null;
const g = {};
// deux parties de suite : au moins 3 étapes à règle différente (sauf ?seed=N, toujours reproductible)
const SIG_KEY = 'entite-derniere-partie', MIN_DIFF = 3;
const lastSig = () => { try { return localStorage.getItem(SIG_KEY) || ''; } catch { return ''; } };
function drawRun() {
  if (SEED_Q != null) return makeRun(SEED_Q);
  const prev = lastSig(); let r = makeRun(newSeed());
  for (let k = 0; k < 40 && sigDiff(r.sig, prev) < MIN_DIFF; k++) r = makeRun(newSeed());
  return r;
}
function resetState(remember = false) {
  run = drawRun();
  if (remember) { try { localStorage.setItem(SIG_KEY, run.sig); } catch { /* privé */ } }
  Object.assign(g, {
    phase: 'idle',               // idle → arm-toggle (capot bleu) → play → win | boom
    step: 0, running: false, ended: false, result: null,
    endAt: 0, remaining: TIME_S, rate: 1, lastTick: 0, lastSec: null,
    prob: 99.7, errors: 0, lieUntil: 0, lies: 0, melScore: null,
    pclock: null, pflash: null, acc: null, accLog: [], lastLeds: null,
    trapSel: null, shake: null, shakeLog: [], barT0: 0, keyIn: [false, false], k7: null,   // v0.5.2 : joystick A/B, tremblement SG90, barrettes qui s'éteignent, clés prises, étape 7   // v0.5.1 : chrono barrette 1 (ét. 10), éclair rouge (ét. 4/10), cryptex (ét. 8)
    coverArm: false, coverTx: false, armed: false, txOn: false,
    enc: Array(NENC).fill(0), encRaw: Array(NENC).fill(0), encMode: 'alpha', trapOpen: [false, false], simon: null,
    cables: run.wires.map((color, i) => ({ color, socket: i })), sel: null, patchTok: 0, // câble c (port c de la base) → prise 0..4 ou null
    pos: null, code: '', keysTurned: [], hesitating: false, lastInput: 0,
    sabotage: false, sabT: 0, said30: false, said10: false,
    lastClue: null, lastGoodAt: 0, pressure: [], decoy: null, startT: 0,
    hint: 0, progressT: 0, hintsUsed: 0, idx: 0, memoSaid: false, hintLv: { 1: 0, 2: 0, 3: 0 }, hintPen: 0, errPen: 0, playT0: 0,
  });
}

// ================= voix : file d'attente, mensonges (œil rouge) =================
// v0.2.4 : vraie file d'attente. Une réplique « now » (mensonge, erreur, indice) coupe la voix en cours, mais une
// CONSIGNE (clue) n'est jamais perdue : coupée ou en attente, elle est redite juste après. (Avant, un mensonge arrivé
// pendant depart.mp3 pouvait effacer la consigne de l'étape 1 : on restait bloqué sans savoir quoi faire.)
const vqItems = []; let vqBusy = false, vqCur = null, voiceGen = 0;
// ids : un id ou une suite d'ids du manifeste. lie : œil rouge pendant la réplique.
function voice(ids, { lie = false, now = false, clue = false } = {}) {
  ids = Array.isArray(ids) ? ids : [ids];
  if (clue) { g.lastClue = ids; $('#btnReplay').disabled = false; }
  return new Promise((resolve) => {
    const it = { ids, lie, clue, resolve, requeued: false };
    if (now) {
      for (let i = vqItems.length - 1; i >= 0; i--) if (!vqItems[i].clue) { vqItems[i].resolve(false); vqItems.splice(i, 1); }
      // v0.5.4 : une réplique « maintenant » (moquerie comprise) ne coupe jamais une AUTRE consigne / un objectif en cours ou déjà en file ; elle s'ajoute après.
      // Réécouter (mêmes ids que la consigne en cours) doit l'interrompre et la relancer, comme avant.
      const hold = !!(vqCur && vqCur.clue && vqCur.ids.join() !== ids.join());
      const queued = vqItems.some((x) => x.clue && x.ids.join() !== ids.join());
      if (hold || queued) {
        const last = vqItems.reduce((n, x, i) => x.clue ? i : n, -1);
        vqItems.splice(last + 1, 0, it);
        if (vqCur && !vqCur.clue) stopVoice();
      } else {
        vqItems.unshift(it);
        const c = vqCur;
        if (c) { if (c.clue && c.ids.join() !== ids.join()) { c.requeued = true; vqItems.splice(1, 0, c); (g.cutLog = g.cutLog || []).push({ clue: c.ids[0], by: ids[0] }); } stopVoice(); }
      }
    } else vqItems.push(it);
    pumpVoice();
  });
}
async function pumpVoice() {
  if (vqBusy) return; vqBusy = true;
  try {
    while (vqItems.length) {
      const gen = voiceGen;
      const it = vqItems.shift(); vqCur = it; it.requeued = false;
      if (it.lie) flagLie(true);
      await speak(it.ids, { lie: it.lie });
      if (it.lie) flagLie(false);
      const done = vqCur === it && !it.requeued && voiceGen === gen;
      if (vqCur === it) vqCur = null;
      if (done) it.resolve(true);
    }
  } finally {
    vqBusy = false;
    if (vqItems.length) pumpVoice();
  }
}
// Coupe la voix en cours ET vide la file, y compris les consignes : à la réussite d'une étape,
// l'ancienne réplique (et ses fragments / indices encore en attente) ne doit plus jouer.
// Les promesses en cours se résolvent à false, pour qu'un .then tardif n'enchaîne pas.
function clearVoice() {
  voiceGen++;
  while (vqItems.length) vqItems.shift().resolve(false);
  if (vqCur) { vqCur.requeued = true; vqCur.resolve(false); vqCur = null; }
  stopVoice();
}
function flagLie(on) {
  if (on) { g.lies++; g.lieUntil = performance.now() + 2600; }
  const apply = () => {
    const live = performance.now() < g.lieUntil || on;
    $('#cyd1').classList.toggle('liar', live);
    document.body.classList.toggle('lying', live);
    eye?.setMood(live ? 'angry' : g.running ? 'watching' : 'idle');
  };
  apply();
  if (!on) setTimeout(() => { if (performance.now() >= g.lieUntil) { g.lieUntil = 0; apply(); } }, Math.max(0, g.lieUntil - performance.now()) + 20);
}
const digit = (d) => `chiffre_${d}`;
const color = (c) => `couleur_${c}`;
const letter = (ch) => `lettre_${ch.toLowerCase()}`;
const cableCue = (c) => `cable_${g.cables[c].color}`;
const prise = (s) => `prise_${s + 1}`;

// ================= vue unique : la mallette ouverte =================
const face = 'mallette';
function refreshView() { requestAnimationFrame(() => { eye?.resize?.(); drawCyd2(); drawCables(); }); }

// ================= construction des pièces =================
function buildParts() {
  // encodeurs KY-040
  const er = $('#encRow'); er.textContent = '';
  for (let i = 0; i < NENC; i++) {
    const el = document.createElement('div'); el.className = 'enc'; el.dataset.i = i;
    el.innerHTML = `<button class="knob" type="button" role="slider" aria-valuemin="0" aria-valuemax="19" aria-valuenow="0" aria-label="Encodeur E${i + 1} : tourner le bouton (glisser, molette, bords), toucher le centre pour cliquer"><span class="knob-ring"></span><span class="knob-cap"><span class="knob-mark"></span></span></button><span class="silk">E${i + 1}</span>`;
    er.append(el);
  }
  // clavier 4x4
  const kp = $('#keypad');
  $$('.kp-key', kp).forEach((k) => k.remove());
  for (const k of ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D']) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'kp-key' + (/[A-D*#]/.test(k) ? ' fn' : ''); b.dataset.k = k; b.textContent = k;
    b.setAttribute('aria-label', `Touche ${k}`); kp.append(b);
  }
  // trappes SG90
  const tr = $('#traps'); tr.textContent = '';
  run.trapColors.forEach((c, i) => {
    const t = document.createElement('div'); t.className = 'trap'; t.dataset.i = i; t.style.setProperty('--rim', WIRE[c] === WIRE.noir ? '#555' : LED[c]);
    t.innerHTML = `<div class="trap-well"></div><button class="trap-door" type="button" aria-label="Trappe ${"AB"[i]}, liseré ${c}"><span class="trap-screw"></span><span class="trap-screw"></span><span class="trap-n">${"AB"[i]}</span></button>`;
    tr.append(t);
  });
  // fiches banane
  buildJacks();
  $('#serial').textContent = run.serial;
  $('#lot').textContent = `LOT ${run.lot}`;
}
// ================= baie banane 5x5 =================
// 5 câbles ancrés sur la base (ports 0..4, une couleur chacun). Chaque câble se branche dans N'IMPORTE LAQUELLE des
// 5 prises femelles du couvercle (1..5) ; une prise = un câble au plus ; les câbles se croisent librement.
// Gestes : glisser-déposer (fiche → prise ; sur une prise occupée = échange ; à côté = débrancher) OU toucher-choisir
// puis toucher la prise (2e toucher sur la même prise, ou sur le port, = débrancher).
const cableOf = (s) => g.cables.findIndex((k) => k.socket === s);
function buildJacks() {
  const j = $('#jacks'); j.textContent = '';
  for (let s = 0; s < 5; s++) {
    const el = document.createElement('div'); el.className = 'jack'; el.dataset.s = s;
    el.style.setProperty('--sc', STICK_COLORS[s]);
    // v0.3 : numéro au-dessus de la barrette (8 LED), la prise juste dessous (douille de la couleur de la barrette)
    el.innerHTML = `<span class="silk">${s + 1}</span><span class="stick" data-n="${s + 1}" data-lit="" aria-hidden="true">${'<i></i>'.repeat(SIMON.LEDS)}</span><button class="plug" type="button"><span class="jack-socket"></span></button>`;
    j.append(el);
  }
  const pt = $('#ports'); pt.textContent = '';
  g.cables.forEach((k, c) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'port-btn'; b.dataset.c = c; b.dataset.color = k.color;
    b.style.setProperty('--w', WIRE[k.color]); b.style.setProperty('--c', c);
    b.innerHTML = '<span class="port-hole"></span>';
    pt.append(b);
  });
  $('#cables').dataset.sig = '';
  syncPatchDom(); drawCables(true);
}
function syncPatchDom() {
  $$('#jacks .jack').forEach((el) => {
    const s = +el.dataset.s, c = cableOf(s);
    el.classList.toggle('empty', c < 0); el.classList.toggle('picked', g.sel != null && c === g.sel);
    el.dataset.c = c < 0 ? '' : g.cables[c].color;
    $('.plug', el).setAttribute('aria-label', c < 0 ? `Prise ${s + 1} vide` + (g.sel != null ? ` : y brancher le câble ${g.cables[g.sel].color}` : '') : `Prise ${s + 1} : câble ${g.cables[c].color} branché`);
  });
  $$('#ports .port-btn').forEach((b) => {
    const c = +b.dataset.c, k = g.cables[c];
    b.classList.toggle('sel', g.sel === c); b.classList.toggle('dropped', k.socket == null); b.setAttribute('aria-pressed', String(g.sel === c));
    b.setAttribute('aria-label', `Câble ${k.color} (port ${c + 1} de la base) : ${k.socket == null ? 'débranché, posé sur la base' : `branché dans la prise ${k.socket + 1}`}`);
  });
  $('#face-mallette').classList.toggle('patch-sel', g.sel != null);
}

// ---- dessin (SVG au-dessus des panneaux, aucun toucher intercepté)
let cableGeom = [], pose = [], tweens = [], lastLayout = null, rafOn = false, drag = null;
const SVGNS = 'http://www.w3.org/2000/svg';
const f1 = (n) => n.toFixed(1);
function svgEl(tag, attrs, parent) { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.append(e); return e; }
function patchLayout() {
  const fm = $('#face-mallette'), F = fm.getBoundingClientRect();
  const lidR = $('.lid', fm).getBoundingClientRect(), baseR = $('.base', fm).getBoundingClientRect();
  const stacked = lidR.bottom <= baseR.top + 2;
  const rel = (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2 - F.left, y: r.top + r.height / 2 - F.top, w: r.width, h: r.height }; };
  const sockets = $$('#jacks .jack-socket').map(rel), holes = $$('#ports .port-hole').map(rel), btns = $$('#ports .port-btn').map(rel);
  const d = sockets[0]?.w || 22;
  return { F, stacked, hinge: stacked ? lidR.bottom - F.top : lidR.right - F.left, sockets, holes, btns, d, L: Math.round(d * 0.95), w: Math.max(9, Math.round(d * 0.5)) };
}
function restPose(P, c) {
  const h = P.holes[c];
  if (P.stacked) return { x: h.x + 12 + P.L, y: h.y + 13, rot: 90 };     // couchée à droite de son port, pointe vers la droite
  const b = P.btns[c]; return { x: b.x + 8, y: b.y - P.L / 2 + 2, rot: 0 }; // debout dans sa case de la goulotte
}
function targetPose(P, c) {
  const s = g.cables[c].socket; if (s == null) return restPose(P, c);
  const lift = g.sel === c ? P.L * 0.3 : 0;                               // choisie : la fiche sort un peu de la prise
  return { x: P.sockets[s].x, y: P.sockets[s].y + lift, rot: 0 };
}
const tailOf = (p, L) => { const a = p.rot * Math.PI / 180; return { x: p.x - Math.sin(a) * L, y: p.y + Math.cos(a) * L }; };
function cablePath(P, c, p) {
  const a = P.holes[c], t = tailOf(p, P.L), ang = p.rot * Math.PI / 180, ux = Math.sin(ang), uy = -Math.cos(ang);
  // v0.6.3 (Pascal 9:36) : paysage / bureau (couvercle à gauche), le câble longe d'abord la rangée des ports jusqu'à la charnière,
  // puis descend dans le couvercle : il ne passe plus sur ARM / TRANSMIT (juste sous les ports).
  if (!P.stacked && t.x < P.hinge - 4 && a.x > P.hinge) {
    // v0.8 : one lane per cable at the hinge (they used to meet at one point in landscape / wide)
    const lane = Math.max(5, P.d * 0.42), m = { x: P.hinge - 8 - c * 2, y: a.y + 4 + c * lane }, h = Math.max(6, (a.x - m.x) * 0.5);
    const d2 = Math.hypot(t.x - m.x, t.y - m.y), k = Math.min(120, Math.max(10, d2 * 0.45)), k2b = Math.min(k, Math.max(8, Math.abs(t.y - m.y) * 0.5));
    return `M ${f1(a.x)} ${f1(a.y)} C ${f1(a.x - h)} ${f1(a.y)} ${f1(m.x + h * 0.4)} ${f1(m.y)} ${f1(m.x)} ${f1(m.y)} C ${f1(m.x - k)} ${f1(m.y)} ${f1(t.x - ux * k2b)} ${f1(t.y - uy * k2b)} ${f1(t.x)} ${f1(t.y)}`;
  }
  const dist = Math.hypot(t.x - a.x, t.y - a.y);
  const k1 = Math.min(120, Math.max(10, dist * 0.45)); let k2 = k1, c1;
  if (P.stacked) c1 = { x: a.x, y: a.y + Math.sign(t.y - a.y || 1) * k1 };
  else if (t.x < a.x - 20) { c1 = { x: a.x - k1, y: a.y }; k2 = Math.min(k2, Math.max(8, a.y - t.y + 6)); }
  else c1 = { x: a.x + Math.min(k1, 14), y: a.y };
  const c2 = { x: t.x - ux * k2, y: t.y - uy * k2 };
  return `M ${f1(a.x)} ${f1(a.y)} C ${f1(c1.x)} ${f1(c1.y)} ${f1(c2.x)} ${f1(c2.y)} ${f1(t.x)} ${f1(t.y)}`;
}
function drawCables(instant) {
  const svg = $('#cables'), fm = $('#face-mallette');
  if (!svg || !fm || $('#app').hidden || !g.cables) return;
  if ($$('#jacks .jack-socket').length !== 5 || $$('#ports .port-hole').length !== 5) return;
  const P = patchLayout(); if (!P.F.width) return;
  lastLayout = P;
  const sig = g.cables.map((k) => k.color).join();
  if (svg.dataset.sig !== sig) {
    svg.textContent = ''; svg.dataset.sig = sig; pose = []; tweens = [];
    g.cables.forEach((k, c) => {
      const gr = svgEl('g', { class: 'cable', 'data-c': c, 'data-color': k.color }, svg); gr.style.setProperty('--w', WIRE[k.color]);
      for (const cl of ['c-shadow', 'c-rim', 'c-core', 'c-hi']) svgEl('path', { class: cl }, gr);
      const pl = svgEl('g', { class: 'cplug' }, gr);
      for (const cl of ['pt', 'pc', 'pb', 'pg']) svgEl('rect', { class: cl }, pl);
    });
    instant = true;
  }
  svg.setAttribute('viewBox', `0 0 ${f1(P.F.width)} ${f1(P.F.height)}`);
  for (const pl of svg.querySelectorAll('.cplug')) {
    const [pt, pc, pb, pg] = pl.children, { d, L, w } = P;
    const at = (e, o) => { for (const k in o) e.setAttribute(k, f1(o[k])); };
    at(pt, { x: -w * 0.16, y: -d * 0.42, width: w * 0.32, height: d * 0.3, rx: 1 });          // pointe dorée
    at(pc, { x: -w * 0.34, y: -d * 0.2, width: w * 0.68, height: d * 0.26, rx: 1.5 });        // collier métal
    at(pb, { x: -w / 2, y: d * 0.04, width: w, height: L, rx: 3 });                          // manchon moulé (couleur du câble)
    at(pg, { x: -w / 2 + 2, y: d * 0.14, width: 2, height: L * 0.72, rx: 1 });               // reflet
  }
  const now = performance.now();
  g.cables.forEach((k, c) => {
    const tg = targetPose(P, c), cur = pose[c];
    if (instant || !cur) { pose[c] = tg; tweens[c] = null; }
    else if (Math.abs(cur.x - tg.x) + Math.abs(cur.y - tg.y) + Math.abs(cur.rot - tg.rot) > 0.5) tweens[c] = { from: { ...cur }, to: tg, t0: now };
  });
  cableGeom = g.cables.map((k, c) => {
    const tg = targetPose(P, c), t = tailOf(tg, P.L);
    return { c, color: k.color, socket: k.socket, stacked: P.stacked, hinge: +f1(P.hinge), anchor: [+f1(P.holes[c].x), +f1(P.holes[c].y)], plug: [+f1(tg.x), +f1(tg.y), tg.rot], tail: [+f1(t.x), +f1(t.y)], sockets: P.sockets.map((s) => [+f1(s.x), +f1(s.y)]) };
  });
  renderCables(); kick();
}
function renderCables() {
  const svg = $('#cables'), P = lastLayout; if (!P || !svg.children.length) return;
  g.cables.forEach((k, c) => {
    const gr = svg.querySelector(`.cable[data-c="${c}"]`); if (!gr) return;
    const dragging = drag?.on && drag.c === c, p = dragging ? drag.pose : pose[c];
    const d = cablePath(P, c, p);
    for (const path of gr.querySelectorAll('path')) path.setAttribute('d', d);
    gr.querySelector('.cplug').setAttribute('transform', `translate(${f1(p.x)} ${f1(p.y)}) rotate(${f1(p.rot)})`);
    gr.classList.toggle('sel', g.sel === c); gr.classList.toggle('drag', !!dragging); gr.classList.toggle('off', k.socket == null && !dragging);
  });
  const top = drag?.on ? drag.c : g.sel;
  if (top != null && top >= 0) { const gr = svg.querySelector(`.cable[data-c="${top}"]`); if (gr && gr !== svg.lastElementChild) svg.append(gr); }
}
function kick() { if (!rafOn) { rafOn = true; requestAnimationFrame(animCables); } }
function animCables(now) {
  let busy = false;
  tweens.forEach((tw, c) => {
    if (!tw) return;
    const u = Math.min(1, (now - tw.t0) / 280), e = 1 - Math.pow(1 - u, 3);
    pose[c] = { x: tw.from.x + (tw.to.x - tw.from.x) * e, y: tw.from.y + (tw.to.y - tw.from.y) * e, rot: tw.from.rot + (tw.to.rot - tw.from.rot) * e };
    if (u < 1) busy = true; else tweens[c] = null;
  });
  renderCables();
  if (busy || drag?.on) requestAnimationFrame(animCables); else rafOn = false;
}

// ---- gestes
function socketAt(x, y) {
  const els = $$('#jacks .plug');
  for (let s = 0; s < els.length; s++) { const r = els[s].getBoundingClientRect(); if (x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8) return s; }
  return null;
}
function setHover(s) { $$('#jacks .jack').forEach((el) => el.classList.toggle('hover', +el.dataset.s === s)); }
function patchApply(c, s) {
  const before = g.cables.map((k) => k.socket), from = g.cables[c].socket;
  if (s != null) { const o = cableOf(s); if (o >= 0 && o !== c) g.cables[o].socket = from; g.cables[c].socket = s; } // prise occupée : échange (ou l'ancien retombe)
  else g.cables[c].socket = null;
  return before;
}
function plugCable(c, s) { input(); const before = patchApply(c, s); g.sel = null; sfx.plugIn(); buzz(12); afterPatch({ type: 'plug', c, s }, before); }
function unplugCable(c) { input(); const before = patchApply(c, null); g.sel = null; sfx.plugPull(); afterPatch({ type: 'unplug', c }, before); }
function tapPort(c) {
  input();
  if (g.sel === c) { if (g.cables[c].socket != null) unplugCable(c); else { g.sel = null; syncPatchDom(); drawCables(); } return; }
  g.sel = c; sfx.push(); syncPatchDom(); drawCables();
}
function tapSocket(s) {
  input(); const o = cableOf(s);
  if (g.sel == null) { if (o >= 0) { g.sel = o; sfx.push(); syncPatchDom(); drawCables(); } return; }
  const c = g.sel;
  if (g.cables[c].socket === s) unplugCable(c); else plugCable(c, s);
}
// règle : on peut débrancher et déplacer librement pendant les étapes 4 et 10 ; seule une fiche branchée en violation
// de la consigne (câble visé dans une autre prise, câble à laisser débranché rebranché, ou autre câble dans la prise
// visée) est fautive. Hors de ces étapes, toucher aux câbles coûte du temps et l'Entité les remet en place.
// v0.2.4 : consigne générique run.patchN.req = { câble: prise | null } (route, échange, débranche, rang de lettre, double).
const patchDone = (req) => Object.entries(req).every(([c, s]) => g.cables[+c].socket === s);
// v0.7 câbles logiques : les 5 câbles branchés et toutes les règles vraies (n'importe quelle disposition valide)
const patchSolved = (p) => (p.kind === 'logique' ? rulesOk(p.rules, g.cables.map((k) => k.socket)) : patchDone(p.req));
function patchWrong(req, ev) {
  if (ev.type !== 'plug') return false;
  if (ev.c in req && req[ev.c] !== ev.s) return true;
  return Object.entries(req).some(([c, s]) => +c !== ev.c && s === ev.s);
}
function afterPatch(ev, before) {
  syncPatchDom(); drawCables();
  const tok = ++g.patchTok;
  const revert = (ms) => setTimeout(() => { if (g.patchTok !== tok) return; g.cables.forEach((k, i) => { k.socket = before[i]; }); g.sel = null; sfx.servo(); batt?.dip('servo'); syncPatchDom(); drawCables(); }, ms);
  if (g.phase !== 'play') { revert(700); return; }
  if ((g.step === 4 || g.step === 10) && !g.patchReady) {
    if (cablesHome()) patchGo();
    return;
  }
  if (g.step === 4 || g.step === 10) {
    const p = g.step === 4 ? run.patch1 : run.patch2;
    if (patchSolved(p)) { good(); return; }
    if (p.kind !== 'logique' && patchWrong(p.req, ev)) { g.pflash = { s: ev.s, t0: performance.now() }; sfx.zap(); bad(8); revert(900); }
    return;
  }
  bad(5); revert(900);
}
function straightCables() {
  g.cables.forEach((k, i) => { k.socket = i; }); g.sel = null; syncPatchDom(); drawCables();
  if ((g.step === 4 || g.step === 10) && !g.patchReady && cablesHome()) patchGo();
}
function wirePatchbay() {
  const fm = $('#face-mallette');
  fm.addEventListener('pointerdown', (e) => {
    const jack = e.target.closest('#jacks .jack'), port = e.target.closest('#ports .port-btn');
    if (!jack && !port) return;
    e.preventDefault();
    const s = jack ? +jack.dataset.s : null, c = port ? +port.dataset.c : cableOf(s);
    // v0.6.0 : un appui commencé pendant la lecture Simon ne doit pas compter à la saisie
    // (relâché après simonEndPlay = 2e contact sur la 1re couleur, analogue du bug fiches firmware).
    drag = { c, s, from: port ? 'port' : 'socket', x0: e.clientX, y0: e.clientY, id: e.pointerId, on: false, pose: null, hover: null,
      simonInput: simonActive() && g.simon.phase === 'input' };
  });
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on) {
      if (drag.c < 0 || Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 10) return;
      drag.on = true; input(); if (g.cables[drag.c].socket != null) sfx.plugPull();
      g.sel = null; syncPatchDom();
    }
    e.preventDefault();
    const P = lastLayout || patchLayout(), F = $('#face-mallette').getBoundingClientRect();
    drag.pose = { x: e.clientX - F.left, y: e.clientY - F.top - P.L * 0.5, rot: 0 };
    const h = socketAt(e.clientX, e.clientY); if (h !== drag.hover) { drag.hover = h; setHover(h); }
    kick();
  }, { passive: false });
  const end = (e, cancel) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; setHover(null);
    if (cancel) { drawCables(); return; }
    // v0.3 étape 3 (Simon) : toucher une prise = un pas ; glisser une fiche sur une prise = un pas, la fiche revient
    // v0.6.0 : seulement si l'appui a commencé pendant la saisie (pas pendant la lecture).
    // Un toucher commencé sur une prise reste cette prise, même si le doigt a bougé de ≥10 px.
    if (simonActive()) {
      if (d.on) { pose[d.c] = { ...d.pose }; drawCables(); }
      if (!d.simonInput) {
        input();
        if (g.simon && g.simon.phase !== 'off') { g.simon.ignored++; sfx.plugIn(); }
        return;
      }
      const s = d.from === 'socket' ? d.s : (d.on ? socketAt(e.clientX, e.clientY) : null);
      if (s != null) simonTouch(s); else input();
      return;
    }
    if (!d.on) { if (d.from === 'port') tapPort(d.c); else tapSocket(d.s); return; }
    // pose = position actuelle du doigt (le câble part de là vers sa destination)
    pose[d.c] = { ...d.pose };
    const s = socketAt(e.clientX, e.clientY);
    if (s != null) { if (g.cables[d.c].socket === s) drawCables(); else plugCable(d.c, s); }
    else if (g.cables[d.c].socket != null) unplugCable(d.c);
    else drawCables();
  };
  addEventListener('pointerup', (e) => end(e, false));
  addEventListener('pointercancel', (e) => end(e, true));
  // clavier (Entrée / Espace) : même logique que le toucher
  fm.addEventListener('click', (e) => {
    if (e.detail !== 0) return;
    const jack = e.target.closest('#jacks .jack'), port = e.target.closest('#ports .port-btn');
    if (simonActive()) { if (jack) simonTouch(+jack.dataset.s); return; }
    if (jack) tapSocket(+jack.dataset.s); else if (port) tapPort(+port.dataset.c);
  });
}

// ================= affichages =================
// v0.3 : 5 barrettes WS2812B de 8 LED (40 LED en chaîne, DIN→DOUT 1→5). `leds` = 40 entrées [couleur, niveau 0..1] ou null.
// La barrette porte data-lit = 1 si au moins une LED est allumée (lu par le test automatique).
const stickCache = [];
function setSticks(leds) {
  const sticks = $$('#jacks .stick');
  sticks.forEach((st, k) => {
    let lit = false;
    const els = st.children;
    for (let i = 0; i < els.length; i++) {
      const v = leds[k * SIMON.LEDS + i], key = v ? `${v[0]}|${v[1].toFixed(2)}` : '';
      if (v && v[1] > 0.02) lit = true;
      if (stickCache[k * SIMON.LEDS + i] === key) continue;
      stickCache[k * SIMON.LEDS + i] = key;
      const el = els[i];
      if (v) { el.style.setProperty('--c', v[0]); el.style.setProperty('--a', v[1].toFixed(2)); el.classList.add('on'); }
      else { el.classList.remove('on'); }
    }
    const want = lit ? '1' : '';
    if (st.dataset.lit !== want) st.dataset.lit = want;
  });
}
function showTime(s) {
  s = Math.max(0, s);
  const m = Math.floor(s / 60), sec = Math.floor(s % 60);
  const txt = `${m}:${String(sec).padStart(2, '0')}`;
  $('#timer').textContent = txt; $('#tm2').textContent = `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`; // TM1637 : MM:SS
  $('.tm1637')?.classList.toggle('blink', g.running && s <= 30);
  $('.tm[role="timer"]').setAttribute('aria-label', `Temps restant ${m} min ${sec} s`);
}
function showProb() { $('#prob').textContent = fmtPct(g.prob); }
function showStep() { trapSelUi(); $('#stepNo').textContent = g.phase === 'play' ? `${String(g.idx).padStart(2, '0')}/${NSTEPS}` : g.phase.startsWith('arm') ? 'ARM' : '—'; }

// v0.3 : plus d'OLED. Le CYD 2 montre en grand, sous le n° de série : les 5 lettres COURANTES des molettes (étapes 1 et 8,
// jamais la réponse), la saisie masquée du code (étapes 6 et 11), ou le tour Simon (étape 3, « SIMON 2/4 »).
function cydBigState() {
  if (!run || g.phase !== 'play') return { mode: '', text: '', sr: '' };
  if (g.step === 1 || g.step === 8) {
    const lie = performance.now() < g.lieUntil && g.decoy?.enc;
    const v = lie ? g.decoy.enc : g.enc, L = v.map((i) => RING[i]);
    // v0.5.0 mot mêlé (étape 1) : ligne du haut = les 5 lettres MÉLANGÉES (l'énigme, jamais le mot) ; en moyen, après un
    // essai raté, le nombre de lettres bien placées (un nombre, jamais lesquelles). Étape 8 : rien (le mot s'écoute).
    const mel = g.step === 1 ? run.scramble : '';
    const score = g.step === 1 && g.melScore != null ? `${g.melScore}/5` : '';
    const sr = `Molettes : ${L.join(' ')}` + (mel ? `. Lettres mélangées : ${mel.split('').join(' ')}` : '') + (score ? `. ${g.melScore} sur 5 bien placées` : '');
    return { mode: 'letters', text: L.join(''), sub: mel, score, sr, lie: !!lie };
  }
  if ((g.step === 6 || g.step === 11) && performance.now() < (g.codeLockUntil || 0)) return { mode: 'code', text: t('CODE_LOCKED'), lock: true, sr: t('CODE_LOCK_SR') };
  if (g.step === 6 || g.step === 11) {
    const n = g.code.length, fab = g.step === 6 && run.v.code1 === 'date' ? `${run.fab.d} ${t('MONTHS').split(',')[run.fab.m - 1]}` : '';   // v0.7 « FAB. 14 MARS » (capitales sans accent, comme le CYD)
    return { mode: 'code', text: '●'.repeat(n) + '–'.repeat(4 - n), sub: fab, sr: t('CODE_SR', n) + (fab ? `. ${t('FAB_LABEL')} ${fab}` : '') };
  }
  if (g.step === 3 && g.simon) {
    const S = g.simon, rounds = run.simon.target - run.simon.start + 1, r = Math.min(rounds, S.round + 1);
    const rev = simonReversed(S);
    const watching = S.phase === 'play' || S.phase === 'wait';
    const text = watching ? t('SIMON_WATCH') : t('SIMON_GO');
    const sub = t('SIMON_ROUND', r, rounds);
    const sr = rev ? t('SIMON_SR_REV', r, rounds) : t('SIMON_SR', r, rounds);
    return { mode: 'simon', text, sub, sr, rev };
  }
  if (g.step === 2) {
    const cols = run.trapColors || [];
    return { mode: 'trap', text: '', colors: cols, sr: `Trappe A, ${cols[0] || ''} ; trappe B, ${cols[1] || ''}` };
  }
  return { mode: '', text: '', sr: '' };
}
function drawCydBig() {
  const el = $('#cyd2Big'), cy = $('.cyd2'); if (!el || !cy) return;
  const st = cydBigState(), key = `${st.mode}|${st.text}|${st.lock ? 1 : 0}|${st.lie ? 1 : 0}|${st.sub || ''}|${st.score || ''}|${(st.colors || []).join(',')}`;
  const sub = $('#cyd2Sub');
  if (sub) {
    const sk = `${st.mode || ''}|${st.sub || ''}|${st.score || ''}`;
    if (sub.dataset.key !== sk) {
      sub.dataset.key = sk; sub.textContent = '';
      if (st.mode === 'code' && st.sub) { const lab = document.createElement('b'); lab.textContent = t('FAB_LABEL'); sub.append(lab); const w = document.createElement('span'); w.className = 'fab'; w.textContent = st.sub; sub.append(w); }
      if (st.mode === 'letters' && st.sub) {
        const lab = document.createElement('b'); lab.textContent = t('MEL_LABEL'); sub.append(lab);
        const w = document.createElement('span'); w.className = 'mel'; w.textContent = st.sub; sub.append(w);
        if (st.score) { const sc = document.createElement('span'); sc.className = 'score'; sc.textContent = st.score; sub.append(sc); }
      }
    }
  }
  const painted = el.dataset.key === key && cy.classList.contains('big') === !!st.mode && (st.mode === 'trap' || st.mode === 'simon' || (el.textContent || '').trim() === (st.text || ''));
  cy.classList.toggle('big', !!st.mode); cy.dataset.big = st.mode || '';
  updateReplayBtn();
  if (painted) return;
  el.dataset.key = key;
  el.classList.toggle('lie', !!st.lie); el.classList.toggle('lockd', !!st.lock);
  el.textContent = '';
  if (st.mode === 'letters') for (const ch of st.text) { const s = document.createElement('span'); s.textContent = ch; el.append(s); }
  else if (st.mode === 'simon') {
    const title = document.createElement('b'); title.className = 'simon-ph'; title.textContent = st.text;
    const tour = document.createElement('span'); tour.className = 'simon-round'; tour.textContent = st.sub || '';
    el.append(title, tour);
  } else if (st.mode === 'trap') {
    (st.colors || []).forEach((col, i) => {
      const chip = document.createElement('span'); chip.className = 'trap-chip'; chip.dataset.col = col || '';
      const lab = document.createElement('b'); lab.textContent = i === 0 ? t('TRAP_A') : t('TRAP_B');
      const sw = document.createElement('i'); sw.setAttribute('aria-hidden', 'true');
      const name = document.createElement('em'); name.textContent = col || '';
      chip.append(lab, sw, name); el.append(chip);
    });
  } else el.textContent = st.text;
  el.setAttribute('aria-label', st.sr); el.setAttribute('role', st.mode ? 'img' : 'presentation');
}
function updateReplayBtn() {
  const btn = $('#btnReplay'); if (!btn) return;
  const simon = g.phase === 'play' && g.step === 3;
  const label = simon ? t('BTN_REPLAY_SIMON') : t('BTN_REPLAY');
  const aria = simon ? t('BTN_REPLAY_SIMON_ARIA') : t('BTN_REPLAY_ARIA');
  const span = $('span', btn); if (span && span.textContent !== label) span.textContent = label;
  if (btn.getAttribute('aria-label') !== aria) btn.setAttribute('aria-label', aria);
}
function setEncVisual() {
  $$('.enc').forEach((el, i) => {
    $('.knob-cap', el).style.transform = `rotate(${g.encRaw[i] * (360 / DETENTS)}deg)`; // 18° par cran : 20 crans = 1 tour
    const k = $('.knob', el); k.setAttribute('aria-valuemax', String(DETENTS - 1)); k.setAttribute('aria-valuenow', g.enc[i]);
    k.setAttribute('aria-valuetext', `lettre ${RING[g.enc[i]]}`);
  });
}

// CYD 2 : n° de série + RÉÉCOUTER en permanence (plus d'ECG / oscilloscope). Aux étapes 5 et 9, le labyrinthe
// prend l'écran ; le n° reste visible en petit dans un coin, avec le bouton, sous la grille. La jauge batterie (HTML, haut droit) ne doit pas les chevaucher.
function setCyd2Mode() {
  const mazeOn = !!(run && g.phase === 'play' && (g.step === 5 || g.step === 9));
  $('.cyd2')?.classList.toggle('maze', mazeOn);
  const cv = $('#cyd2'), sn = ($('#serial')?.textContent || '').trim();
  if (!cv) return;
  const al = mazeOn
    ? `Écran 2 : verrou de signal, numéro de série ${sn}`
    : `Écran 2 : numéro de série ${sn}`;
  if (cv.getAttribute('aria-label') !== al) cv.setAttribute('aria-label', al);
}
function drawCyd2Idle(c, W, H) {
  c.fillStyle = '#020a10'; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(82,214,255,.10)'; c.lineWidth = 1;
  for (let x = 0.5; x <= W; x += 20) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
  for (let y = 0.5; y <= H; y += 20) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
}

function drawCyd2() {
  const cv = $('#cyd2'); if (!cv) return;
  setCyd2Mode();
  const c = cv.getContext('2d'), W = cv.width, H = cv.height, now = performance.now();
  c.fillStyle = '#020a10'; c.fillRect(0, 0, W, H);
  const maze = g.phase === 'play' && (g.step === 5 ? run.maze1 : g.step === 9 ? run.maze2 : null);
  const sab = g.sabotage;
  if (!maze) { drawCyd2Idle(c, W, H); g.mazeGridCss = null; return; }
  { const [ax, ay] = g.pos || maze.start, al = `Écran 2 : verrou de signal, point en colonne ${ax + 1}, ligne ${ay + 1}, numéro de série ${run.serial}${g.step === 9 ? ', dans le noir' : ''}${sab ? ', commandes inversées' : ''}`; if (cv.getAttribute('aria-label') !== al) cv.setAttribute('aria-label', al); }
  // réserve réelle (CSS après zoom) : jauge / n° en haut, RÉÉCOUTER en bas — pas de chevauchement avec la grille
  const screen = cv.closest('.screen') || cv;
  const s = screen.getBoundingClientRect();
  const toY = (css) => (s.height > 0 ? Math.ceil(css / s.height * H) : 0);
  const toX = (css) => (s.width > 0 ? Math.ceil(css / s.width * W) : 0);
  const gap = 3;
  let topPadCss = 4, botPadCss = 4;
  for (const el of [$('#batt'), $('#serial'), $('#serialReadout'), $('#btnReplay')]) {
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const cy = (r.top + r.bottom) / 2, mid = (s.top + s.bottom) / 2;
    if (cy <= mid) topPadCss = Math.max(topPadCss, r.bottom - s.top + gap);
    if (cy >= mid) botPadCss = Math.max(botPadCss, s.bottom - r.top + gap);
  }
  const topPad = Math.max(8, toY(topPadCss)), botPad = Math.max(8, toY(botPadCss));
  const n = maze.n, cs = Math.floor(Math.min((W - 16) / n, (H - topPad - botPad) / n)), ox = Math.floor((W - cs * n) / 2), oy = topPad + Math.floor((H - topPad - botPad - cs * n) / 2);
  const ink = sab ? '#ff4b3e' : '#62d6ff';
  const [px, py] = g.pos || maze.start;
  // v0.5.3 étape 9 dans le noir : seules les cases autour du point se voient (moyen : carré 3×3 ; difficile : croix de 4 voisines),
  // sauf pendant l'éclair (1 s) déclenché par un appui sur le joystick
  const dark = g.step === 9, flashing = dark && now < (g.flashUntil || 0), hidden = dark && !flashing, shape = DARK9[run.tier]?.shape;
  const vis = (x, y) => !hidden || (shape === 'croix' ? Math.abs(x - px) + Math.abs(y - py) <= 1 : Math.max(Math.abs(x - px), Math.abs(y - py)) <= 1);
  c.strokeStyle = sab ? 'rgba(255,75,62,.16)' : 'rgba(98,214,255,.14)'; c.lineWidth = 1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (!vis(x, y)) continue; c.strokeRect(ox + x * cs + 0.5, oy + y * cs + 0.5, cs, cs); }
  if (hidden) { c.fillStyle = sab ? 'rgba(255,75,62,.07)' : 'rgba(98,214,255,.07)'; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (vis(x, y)) c.fillRect(ox + x * cs, oy + y * cs, cs, cs); }
  c.strokeStyle = ink; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath();
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const w = maze.walls[y][x], X = ox + x * cs, Y = oy + y * cs;
    if (hidden) {   // case visible : ses 4 côtés (les voisins cachés ne dessinent rien)
      if (!vis(x, y)) continue;
      if (w & 1) { c.moveTo(X, Y); c.lineTo(X + cs, Y); }
      if (w & 8) { c.moveTo(X, Y); c.lineTo(X, Y + cs); }
      if (w & 4) { c.moveTo(X, Y + cs); c.lineTo(X + cs, Y + cs); }
      if (w & 2) { c.moveTo(X + cs, Y); c.lineTo(X + cs, Y + cs); }
      continue;
    }
    if (w & 1) { c.moveTo(X, Y); c.lineTo(X + cs, Y); }
    if (w & 8) { c.moveTo(X, Y); c.lineTo(X, Y + cs); }
    if (y === n - 1 && (w & 4)) { c.moveTo(X, Y + cs); c.lineTo(X + cs, Y + cs); }
    if (x === n - 1 && (w & 2)) { c.moveTo(X + cs, Y); c.lineTo(X + cs, Y + cs); }   // v0.5.3 : le bord droit est vertical (c'était une diagonale)
  }
  c.stroke();
  // v0.5.3 étape 5 : les deux murs échangés brillent en ambre pendant le glitch
  if (g.step === 5 && now < (g.glitchUntil || 0) && g.glitchWalls) {
    c.strokeStyle = '#ffb02e'; c.lineWidth = 4; c.beginPath();
    for (const w of g.glitchWalls) {
      const X = ox + w.x * cs, Y = oy + w.y * cs;
      if (w.d === 'up') { c.moveTo(X, Y); c.lineTo(X + cs, Y); } else if (w.d === 'down') { c.moveTo(X, Y + cs); c.lineTo(X + cs, Y + cs); }
      else if (w.d === 'left') { c.moveTo(X, Y); c.lineTo(X, Y + cs); } else { c.moveTo(X + cs, Y); c.lineTo(X + cs, Y + cs); }
    }
    c.stroke();
    for (let k = 0; k < 6; k++) { c.fillStyle = `rgba(255,176,46,${0.15 + Math.random() * 0.3})`; c.fillRect(0, Math.random() * H, W, 1 + Math.random() * 3); }
  }
  const [gx, gy] = maze.goal, pr = cs * 0.28 + Math.sin(now / 200) * 2;
  if (vis(gx, gy)) {
    c.strokeStyle = '#36f08a'; c.lineWidth = 2; c.beginPath(); c.arc(ox + gx * cs + cs / 2, oy + gy * cs + cs / 2, pr, 0, 7); c.stroke();
    c.beginPath(); c.arc(ox + gx * cs + cs / 2, oy + gy * cs + cs / 2, 3, 0, 7); c.fillStyle = '#36f08a'; c.fill();
  } else { c.beginPath(); c.arc(ox + gx * cs + cs / 2, oy + gy * cs + cs / 2, 2, 0, 7); c.fillStyle = 'rgba(54,240,138,.4)'; c.fill(); }   // la cible reste un point pâle dans le noir
  c.fillStyle = sab ? '#ff4b3e' : '#e9f8ff'; c.shadowColor = ink; c.shadowBlur = 10;
  c.fillRect(ox + px * cs + cs * 0.3, oy + py * cs + cs * 0.3, cs * 0.4, cs * 0.4); c.shadowBlur = 0;
  if (flashing) { c.fillStyle = 'rgba(233,248,255,.10)'; c.fillRect(0, 0, W, H); }
  if (sab) { for (let k = 0; k < 8; k++) { c.fillStyle = `rgba(255,${40 + Math.random() * 80},60,${0.2 + Math.random() * 0.4})`; c.fillRect(0, Math.random() * H, W, 1 + Math.random() * 3); } }
  const scr = cv.getBoundingClientRect();
  g.mazeGeom = { ox, oy, cs, W, H, n };
  g.mazeGridCss = scr.height > 0 && cs > 0 ? {
    left: scr.left + (ox / W) * scr.width,
    top: scr.top + (oy / H) * scr.height,
    right: scr.left + ((ox + cs * n) / W) * scr.width,
    bottom: scr.top + ((oy + cs * n) / H) * scr.height,
    cell: cs, n,
  } : null;
}

// ================= déroulé =================
function cablesHome() { return !!g.cables && g.cables.every((k, i) => k.socket === i); }
function patchGo() {
  g.patchReady = true;
  const n = g.step;
  const O = objectiveId(run, n), ids = [O, ...(run.cues[n] || [])];
  const p = voice(ids, { clue: true });
  showObjective();
  if (n === 4) {
    pressure(6000, () => { const w = run.decoys.wire1; decoy('wire', w); voice(['taunt_branche', cableCue(w.cable), prise(w.socket)], { lie: true, now: true }); });
  } else if (n === 10) {
    p.then(() => { if (g.step === 10 && g.pclock && !g.pclock.t0) g.pclock.t0 = performance.now(); });
    if (run.lies.wire2False) pressure(6000, () => { const w = run.decoys.wire2; decoy('wire', w); voice(['taunt_branche', cableCue(w.cable), prise(w.socket)], { lie: true, now: true }); });
  }
}
function patchStart() {
  g.patchReady = false;
  showObjective();
  if (cablesHome()) patchGo();
  else voice('patch_repos', { clue: true });
}

function nextStep(n, { holdStrip = 0 } = {}) {
  g.step = n; g.pressure.forEach(clearTimeout); g.pressure = []; g.decoy = null; clearDecoys(); g.patchReady = false;
  if (n !== 10) g.pclock = null; g.pflash = null; g.acc = null;
  stopSimon();
  g.hint = 0; g.codeLockUntil = 0; $('#keypad')?.classList.remove('locked'); progress(); showStep();
  if (!holdStrip) showObjective();
  highlight(); hintUi();
  const O = objectiveId(run, n), C = Object.fromEntries(Object.entries(run.cues).map(([k, v]) => [k, [O, ...v]]));
  switch (n) {
    case 1: setEncMode('alpha');
      voice(C[1], { clue: true }); pressureEnc(); break;
    case 2: g.trapSel = null; g.barT0 = 0; trapSelUi();
      voice(C[2], { clue: true }).then(() => { if (g.step === 2 && !g.barT0) g.barT0 = performance.now(); });   // difficile : 5 s puis noir
      pressure(5500, () => { const w = (run.trap + 1) % 2; decoy('trap', w); voice(['taunt_trappe', color(run.trapColors[w])], { lie: true, now: true }); }); break;
    case 3: g.code = ''; startSimon(voice(C[3], { clue: true })); break;
    case 4: patchStart(); break;
    case 5: g.pos = run.maze1.start.slice(); g.swapDone = false; g.glitchUntil = 0; g.q5At = 0;   // v0.5.3 : difficile, un mur bouge 8 s après la fin de la consigne (voir la boucle)
      voice([O, 'clue_verrou'], { clue: true });
      pressure(9000, () => voice('taunt_lent', { now: true })); break;
    case 6: g.code = ''; voice(C[6], { clue: true });
      pressure(6000, () => { const i = Math.floor(Math.random() * 4); voice(['taunt_cetait', digit(run.decoys.frags[i]), 'taunt_depeche'], { lie: true, now: true }); }); break;
    case 7: { const o = (run.trap + 1) % 2; if (!g.trapOpen[o]) openTrap(o, 'keys'); }   // v0.7 (= micrologiciel game.h l.157) : l'autre trappe s'ouvre au début des clés
      $$('.lock.key .lock-btn').forEach((b) => { b.disabled = false; b.closest('.lock').classList.add('ready'); });
      g.k7 = { phase: 'wait', alerts: 0, signalAt: 0, first: 0, tok: 0, fails: [] };
      voice(C[7], { clue: true }).then(() => keysArm()); break;
    case 8: setEncMode('alpha');
      voice(C[8], { clue: true }); pressureEnc(); break;
    case 9: g.pos = run.maze2.start.slice(); g.flashes = DARK9[run.tier].flashes; g.flashUntil = 0; g.flashLog = []; g.sabT = performance.now() + 5000; g.noirPending = true;
      voice([O], { clue: true }); break;   // v0.5.3 : dans le noir ; « Je coupe la lumière. » (voix de l'appareil) vient à la fin de la consigne (voir la boucle)
    case 10:
      g.pclock = run.patch2.kind === 'logique' ? null : { total: PATCH_CLOCK[run.tier] || PATCH_CLOCK.moyen, t0: 0, expired: 0 };   // v0.7 : pas de chrono sur la baie logique   // pleine pendant la consigne (démarre à patchGo)
      patchStart(); break;
    case 11: g.code = ''; voice(C[11], { clue: true });
      pressure(7000, () => { decoy('tx'); voice('taunt_rouge', { lie: true, now: true }); }); break;
    case 12: $('#gtTx').classList.add('armed'); voice([O, 'clue_transmit'], { clue: true }); voice('taunt_sceller', { lie: true }); break;
  }
  drawCydBig(); drawCyd2();
}
// pression pendant le choix : une réplique trompeuse après la consigne (si l'étape n'est pas finie)
function pressure(ms, fn) {
  const s = g.step; let waited = false, quietFrom = 0;
  const go = () => {
    if (!(g.running && g.step === s)) return;
    if (g.shake) { g.pressure.push(setTimeout(go, 200)); return; }   // v0.5.2 : jamais de voix pendant le tremblement SG90
    // v0.5.3 (QA) : jamais de réplique trompeuse pendant une consigne / une voix (elle coupait la consigne, qui repartait du début) ;
    // si la consigne a duré plus que le délai, la réplique vient 1,5 s après la fin de la voix
    if (isSpeaking() || vqBusy || vqItems.length) { waited = true; quietFrom = 0; g.pressure.push(setTimeout(go, 200)); return; }
    if (waited) { const t = performance.now(); if (!quietFrom) quietFrom = t; if (t - quietFrom < 1500) { g.pressure.push(setTimeout(go, 150)); return; } }
    fn();
  };
  g.pressure.push(setTimeout(go, ms));
}
function pressureEnc() {
  g._encTaunted = false;
  if (run.lies.encFalse && g.step === 1) pressure(4000, () => { const tgt = curEncTarget(); g.decoy = { enc: tgt.map((d) => (d + 3) % DETENTS) }; voice(['taunt_cetait', letter(RING[g.decoy.enc[0]]), 'taunt_depeche'], { lie: true, now: true }); });
  if (run.lies.encFalse && g.step === 8) pressure(5000, () => voice(['taunt_cetait', letter(run.decoys.word), 'taunt_depeche'], { lie: true, now: true }));
}
const curEncTarget = () => (g.step === 1 ? run.enc1 : run.enc2);
// KY-040 : toujours l'anneau cryptex de 20 lettres (A-V), jamais de chiffres ; position de départ au hasard
function setEncMode() {
  g.encMode = 'alpha'; const n = DETENTS;
  g.enc = Array.from({ length: NENC }, () => Math.floor(Math.random() * n));
  g.encRaw = g.enc.slice();
  setEncVisual();
}
function decoy(kind, i) {
  clearDecoys();
  if (kind === 'trap') $(`.trap[data-i="${i}"]`)?.classList.add('decoy');
  if (kind === 'wire') { $(`#jacks .jack[data-s="${i.socket}"]`)?.classList.add('decoy'); $(`#cables .cable[data-c="${i.cable}"]`)?.classList.add('decoy'); }
  if (kind === 'tx') $('#gtTx').classList.add('decoy');
  setTimeout(clearDecoys, 3200);
}
function clearDecoys() { $$('.decoy').forEach((e) => e.classList.remove('decoy')); }

function good(nextN, fragIdx, okLine = 'outcome_ok') {
  // réussite : l'étape avance tout de suite, et la voix aussi — plus de consigne / indice / fragment de l'étape d'avant
  stopSimon();
  clearVoice();
  g.lastGoodAt = performance.now();
  sfx.confirm(); buzz(30); progress();
  flashModules('ok'); setStrip(`Étape ${g.idx}/${NSTEPS} franchie`, 'Bien.', 'ok', 900);
  g.prob = Math.max(0.3, g.prob - 7.9); showProb();
  fragIdx = g.idx >= 1 && g.idx <= 4 ? g.idx - 1 : null;   // v0.7 : fragment k dit après le k-ième rang réussi (rangs 1–4)
  if (fragIdx != null) {
    if (run.lies.fragLies.includes(fragIdx)) voice(['clue_fragment', digit(run.decoys.frags[fragIdx])], { lie: true, now: true });
    voice(['clue_fragment', digit(run.frags[fragIdx])], { clue: true, now: !run.lies.fragLies.includes(fragIdx) });
  } else voice(okLine, { now: true });
  advance();
}
// v0.7 ordre variable : rang suivant de run.flow ; le mémo « Écoute » est dit une fois, jamais rejoué par RÉÉCOUTER
function advance() {
  if (run.memo && run.memo.at === g.idx && !g.memoSaid) { g.memoSaid = true; voice(run.memo.cues, {}); simonTrace('memo', { at: g.idx }); }
  if (g.idx >= 12) return;
  g.idx++; nextStep(run.flow[g.idx], { holdStrip: 900 });
}
function bad(sec = 5, line = 'outcome_faux') {
  sfx.strike(); buzz(70);
  flashModules('ko'); setStrip('Faux', `−${sec} s`, 'ko', 2000);
  g.errors++; g.errPen += sec; g.remaining -= sec; g.prob = Math.min(99.9, g.prob + 3.2); showProb();
  document.body.classList.remove('hit'); void document.body.offsetWidth; document.body.classList.add('hit');
  eye?.setMood('angry'); setTimeout(() => !g.lieUntil && g.running && eye?.setMood('watching'), 900);
  if (line) voice(line, { now: true });
}
function input() {
  g.lastInput = performance.now();
  if (g.hesitating) { g.hesitating = false; g.rate = 1; document.body.classList.remove('hesitate'); }
}

// ================= clarté (v0.2.4 / v0.2.5) : objectif, module actif, indices, retours =================
// Bandeau « Objectif » : la même phrase que dit l'Entité (quoi faire, quel module). À l'étape 10 : la consigne de
// câblage complète (couleur / prise), pas « nouvelle consigne ». Jamais une réponse calculée (codes, sauf ?debug=1).
const cueText = (id) => cue(id)?.text ?? '';
let stripTimer = 0;
function objectiveText() {
  if (g.phase === 'idle') return t('OBJ_IDLE');
  if (g.phase === 'win') return t('OBJ_WIN');
  if (g.phase === 'boom') return t('OBJ_BOOM');
  const step = g.phase === 'play' ? g.step : 0;
  if (step === 1) return `${t('H_MOT')} ${t('RING_LINE')}`;
  if (step === 8) return `${t(run.v.word === 'ecoute' ? 'H_MEMO_WORD' : run.v.word === 'devinette' ? 'H_RIDDLE' : 'H_CRYPTEX')} ${t('RING_LINE')}`;
  if (step === 2) return t('H_TRAP');
  if (step === 3) return t('H_SIMON');
  if (step === 5) return t('H_MAZE');
  if (step === 9) return t('H_DARK');
  if (step === 6) return t('H_CODE_FIND');
  if (step === 11) return t(run.v.code2 === 'ecoute' ? 'H_CODE_MEMO' : 'H_CODE');
  if (step === 4 || step === 10) {
    if (!g.patchReady) return t('H_PATCH_REST', (g.cables || []).map((k, i) => `${t('WIRE_' + k.color)} ${i + 1}`).join(', '));
    if ((step === 4 ? run.patch1 : run.patch2).kind === 'logique') return `${t('H_PATCH_LOGIC')} ${sentence(run.cues[step].slice(1))}`;
    if (step === 10) return sentence(objectiveIds(run, 10)) || t('H_PATCH2');
    return t('H_PATCH');
  }
  return sentence(objectiveIds(run, step)) || cueText(OBJECTIVE[step]);
}
// Portrait : si le bandeau long (étape 10) ferait défiler, la mallette est légèrement zoomée
// pour tenir sous le HUD. La consigne reste entière ; le zoom est remis à 1 dès que ça tient.
let fitLock = false;
function fitPlayfield() {
  const fm = $('#face-mallette'), hud = $('.hud'), app = $('#app');
  if (!fm || !hud || fitLock) return;
  fitLock = true;
  const prev = fm.style.zoom;
  fm.style.zoom = '';
  let next = '';
  // toute orientation : si le document déborde (en hauteur OU en largeur), on réduit un peu la mallette (sans tronquer le
  // bandeau). v0.3 : itératif, et la largeur compte aussi (CI v0.2.6a : Chromium du runner, polices de repli, paysage
  // 915×412 → 4 px de trop en largeur, la fenêtre de mise en page grandissait et le test voyait 919×414).
  if (!app?.hidden) {
    const se = document.scrollingElement || document.documentElement;
    let z = 1;
    for (let k = 0; k < 5; k++) {
      const overY = se.scrollHeight - se.clientHeight, overX = Math.max(se.scrollWidth - se.clientWidth, Math.ceil(fm.getBoundingClientRect().right) - innerWidth);
      if (overY <= 0 && overX <= 0) break;
      const r = fm.getBoundingClientRect();
      let f = 1;
      if (overY > 0 && r.height > 0) f = Math.min(f, (r.height - overY - 2) / r.height);
      if (overX > 0 && r.width > 0) f = Math.min(f, (r.width - overX - 2) / r.width);
      const nz = Math.max(0.72, Math.min(1, z * f));
      if (nz >= z - 0.001) break;
      z = nz; fm.style.zoom = z.toFixed(3);
      if (z <= 0.72) break;
    }
    if (z < 0.999) next = z.toFixed(3);
  }
  fm.style.zoom = next;
  const z = parseFloat(next || '1') || 1;
  fm.style.setProperty('--fit-zoom', String(z));
  // cible tactile ≥ 44 px *après* zoom (QA v0.2.6 : 44 CSS devenait 43,38 / 42,98)
  fm.style.setProperty('--hit-min', `${(44.25 / z).toFixed(3)}px`);
  requestAnimationFrame(() => {
    fitLock = false;
    drawCydBig();
    if (next !== prev) {
      drawCables(true);
      if (g.phase === 'play' && (g.step === 5 || g.step === 9)) drawCyd2();
    }
  });
}
// v0.7.1 : le bandeau montre tout le texte (pas d'ellipse). D'abord assez de lignes, puis la police diminue (plancher 9,5 px).
function fitObjBanner() {
  const el = $('#objText');
  if (!el) return;
  el.style.fontSize = '';
  el.style.webkitLineClamp = 'unset';
  el.style.display = 'block';
  el.style.overflow = 'hidden';
  const fits = () => el.scrollHeight <= el.clientHeight + 1;
  if (!fits() && g.phase === 'play') {
    $('#objective')?.classList.add('long');
    document.body.classList.add('obj-long');
  }
  let fs = parseFloat(getComputedStyle(el).fontSize) || 12;
  for (let i = 0; i < 10 && !fits() && fs > 9.5; i++) {
    fs -= 0.5;
    el.style.fontSize = `${fs}px`;
  }
}
function showObjective() {
  clearTimeout(stripTimer);
  const o = $('#objective'); o.classList.remove('ok', 'ko', 'hint');
  const text = objectiveText();
  const long = g.phase === 'play' && (g.step === 10 || (g.step === 4 && run.patch1.kind === 'logique'));   // v0.7 : règles logiques = bandeau long
  const mid = g.phase === 'play' && (g.step === 1 || g.step === 8);
  o.classList.toggle('long', long);
  o.classList.toggle('mid', mid);
  document.body.classList.toggle('obj-long', long);
  document.body.classList.toggle('obj-mid', mid);
  $('#objLabel').textContent = g.phase === 'play' ? t('STEP_LABEL', g.idx, NSTEPS) : t('OBJ_LABEL');
  $('#objText').textContent = text;
  fitObjBanner();
  fitPlayfield();
}
// message temporaire dans le bandeau (retour Bien / Faux, indice), puis retour à l'objectif
function setStrip(label, text, kind, ms = 2200) {
  clearTimeout(stripTimer);
  const o = $('#objective'); o.classList.remove('ok', 'ko', 'hint', 'long', 'mid');
  document.body.classList.remove('obj-long', 'obj-mid');
  if (kind) o.classList.add(kind);
  $('#objLabel').textContent = g.phase === 'play' && !/^Étape|^Step /.test(label) ? `${t('STEP_LABEL', g.idx, NSTEPS)} · ${label}` : label; $('#objText').textContent = text;
  fitPlayfield();
  stripTimer = setTimeout(showObjective, ms);
}
// module(s) de l'étape : contour qui pulse (statique si mouvement réduit) ; un leurre ne brille jamais
function highlight() {
  $$('.active-mod').forEach((e) => e.classList.remove('active-mod'));
  const k = g.phase === 'play' ? g.step : g.phase === 'arm-toggle' ? 0 : null;
  if (k == null) return;
  for (const sel of MODULES[k] || []) $(sel)?.classList.add('active-mod');
}
function flashModules(kind) {
  const els = $$('.active-mod'); const cls = kind === 'ok' ? 'fx-ok' : 'fx-ko';
  els.forEach((e) => { e.classList.remove('fx-ok', 'fx-ko'); void e.offsetWidth; e.classList.add(cls); });
  setTimeout(() => els.forEach((e) => e.classList.remove(cls)), 650);
}
function progress() { g.progressT = performance.now(); }
// indices : 1 = où regarder (gratuit, automatique après 45 s sans progrès) ; 2 = la règle (−15 s) ; 3 = un morceau de la réponse dit à voix haute (−30 s)
function hintStep() { return g.phase === 'play' ? g.step : g.phase === 'arm-toggle' ? 0 : null; }
function hintUi() {
  const b = $('#btnHint'), k = hintStep(), next = g.hint + 1;
  const can = k != null && next <= 3;
  b.disabled = !can;
  const cost = !can ? '—' : (k === 0 || HINT_COST[next] === 0) ? 'gratuit' : `−${HINT_COST[next]} s`;
  $('#hintCost').textContent = cost;
  b.setAttribute('aria-label', can ? `Indice niveau ${next}, ${cost === 'gratuit' ? 'gratuit' : `coûte ${HINT_COST[next]} secondes`}` : 'Plus d’indice pour cette étape');
}
function giveHint(level, auto = false) {
  const k = hintStep(); if (k == null || level > 3 || level <= g.hint) return;
  g.hint = level; g.hintsUsed++; g.hintLv[level]++;
  const cost = k === 0 ? 0 : HINT_COST[level]; g.hintPen += cost;
  if (cost) { g.remaining -= cost; showTime(g.remaining); }
  const ids = hintCues(run, k, level, { pos: g.pos, sabotage: g.sabotage, simonRev: !!(g.simon && simonReversed(g.simon)) });
  sfx.push();
  const spoken = voice(ids, { now: true });
  // indices 1 et 2 de l'étape 3 (Simon) : rejouer le tour en cours après la voix, comme Réécouter, sans pénalité
  if (k === 3 && level <= 2) simonAfter(spoken);
  setStrip(cost ? `Indice ${level} · −${cost} s` : `Indice ${level}${auto ? ' · automatique' : ''}`, (level === 3 && (k === 1 || k === 8) ? t('HINT3_TWO_LETTERS') : hintStrip(k, level, run).replace(/^Indice : /, '')), 'hint', 7000);
  hintUi();
}
// tutoriel (première partie, ou bouton « Comment jouer ») : 5 écrans, « Passer » à tout moment
const TUTO = [
  ['Écoute l’Entité', 'Elle dicte chaque consigne à voix haute : monte le son. « Réécouter » répète l’objectif et la consigne.'],
  ['Le module qui brille', 'Le bandeau en haut dit quoi faire. Le module à utiliser pulse en bleu : c’est lui qu’il faut toucher.'],
  ['Œil rouge = mensonge', 'Quand son œil vire au rouge, ce qu’elle dit est faux. Ignore-le et garde la consigne de l’œil bleu.'],
  ['Bloqué ?', 'Un indice arrive tout seul après 45 secondes sans progrès. Le bouton « Indice » en donne plus, contre du temps sur le chrono.'],
  ['Armer, puis TRANSMIT', 'Pour commencer : lève le capot bleu et bascule le levier. À la fin : capot rouge, puis levier TRANSMIT. Chaque erreur coûte du temps.'],
];
const TUTO_KEY = 'entite-tuto-vu';
const tutoSeen = () => { try { return localStorage.getItem(TUTO_KEY) === '1'; } catch { return true; } };
let tutoI = 0, tutoDone = null;
function showTuto(then) {
  tutoI = 0; tutoDone = then || null; $('#tuto').hidden = false; tutoPaint(); $('#tutoNext').focus({ preventScroll: true });
}
function tutoPaint() {
  const [t, body] = TUTO[tutoI];
  $('#tutoNo').textContent = tutoI + 1; $('#tutoTitle').textContent = t; $('#tutoBody').textContent = body;
  $$('.tuto-dots i').forEach((d, i) => d.classList.toggle('on', i === tutoI));
  $('#tutoNext').textContent = tutoI === TUTO.length - 1 ? 'Jouer' : 'Suivant';
}
function closeTuto() {
  try { localStorage.setItem(TUTO_KEY, '1'); } catch { /* privé */ }
  $('#tuto').hidden = true; const f = tutoDone; tutoDone = null; f?.();
}

// ---------- armement ----------
function resetHardware() {
  $$('.lock.key').forEach((l) => { l.classList.remove('on', 'ready', 'inserted'); const b = $('.lock-btn', l); b.disabled = true; b.setAttribute('aria-pressed', 'false'); });
  for (const k of ['Arm', 'Tx']) {
    const t = $(`#gt${k}`); t.classList.remove('open', 'on', 'armed', 'decoy', 'snap');
    $(`#cover${k}`).setAttribute('aria-expanded', 'false'); const lv = $(`#lever${k}`); lv.disabled = true; lv.setAttribute('aria-checked', 'false');
  }
}
function startGame() {
  if (!tutoSeen() && !q.has('notuto')) { showTuto(startGame); return; }
  clearVoice(); stopJingle(); resetState(true); buildParts(); setEncVisual(); resetHardware();
  $('#intro').hidden = true; $('#app').hidden = false; $('#end').hidden = true;
  initAudio();
  // la mallette s'ouvre tout de suite : tout est à l'intérieur ; on arme avec le levier à capot bleu
  g.phase = 'arm-toggle'; showStep(); refreshView(); showObjective(); highlight(); hintUi(); progress();
  $('#face-mallette').classList.remove('opening'); void $('#face-mallette').offsetWidth; $('#face-mallette').classList.add('opening'); sfx.lidOpen();
  $('#gtArm').classList.add('armed');
  setTimeout(() => drawCables(true), 760);
  voice('intro'); voice('arm_cache', { clue: true });
  showTime(TIME_S); showProb();
  if (DEBUG) $('#seedTag').textContent = ` · graine ${run.seed} · ${run.tier}`;
  if (DEBUG) console.info('[entite] partie', run.seed, run.sig);
}
// levier à capot : 1er geste lève le capot, 2e bascule le levier (le capot se rabat si on le touche encore)
function coverTap(k) {
  input(); const key = k === 'Arm' ? 'coverArm' : 'coverTx';
  if (k === 'Arm' && g.armed) return;
  if (k === 'Tx' && g.txOn) return;
  g[key] = !g[key]; $(`#gt${k}`).classList.toggle('open', g[key]);
  $(`#cover${k}`).setAttribute('aria-expanded', String(g[key])); $(`#lever${k}`).disabled = !g[key];
  g[key] ? sfx.coverUp() : sfx.coverDown();
}
function armToggle() {
  if (g.phase !== 'arm-toggle' || !g.coverArm) return;
  g.armed = true; $('#leverArm').setAttribute('aria-checked', 'true'); $('#gtArm').classList.remove('armed'); $('#gtArm').classList.add('on');
  sfx.toggleSnap(); sfx.arm(); buzz([40, 60, 40]);
  flashModules('ok');
  g.phase = 'play'; g.running = true; g.startT = performance.now(); g.lastTick = performance.now(); g.lastInput = performance.now();
  clearVoice();
  g.lastGoodAt = performance.now();
  voice('depart', { now: true });
  startMusic();
  // jingle de victoire : chargé en arrière-plan, bien après le démarrage (jamais dans le chargement critique)
  setTimeout(() => { if (g.running) preloadJingle(); }, 20000);
  g.idx = 1; g.memoSaid = false; g.playT0 = performance.now(); nextStep(run.flow[1]);
}
// levier rouge TRANSMIT : avant l'étape 12, c'est le raccourci que pousse l'Entité (−8 s, une erreur) ; le levier retombe
function txFlip() {
  input(); if (!g.coverTx || g.txOn) return;
  const t = $('#gtTx'), lv = $('#leverTx');
  sfx.toggleSnap();
  if (g.phase !== 'play') { t.classList.add('snap'); setTimeout(() => t.classList.remove('snap'), 420); return; }
  if (g.step !== 12) { t.classList.add('snap'); setTimeout(() => t.classList.remove('snap'), 420); bad(8); return; }
  g.txOn = true; lv.setAttribute('aria-checked', 'true'); t.classList.remove('armed'); t.classList.add('on'); sfx.hold();
  g.lastGoodAt = performance.now();
  setTimeout(() => g.running && endGame(true), 450);
}

// ---------- fin ----------
function endGame(win) {
  if (g.ended) return;
  simonTrace('endGame', { win });
  g.ended = true; g.running = false; g.result = win ? 'win' : 'boom'; g.phase = win ? 'win' : 'boom'; g.endT = performance.now();
  g.pressure.forEach(clearTimeout); clearDecoys(); g.sabotage = false; clearVoice();
  showObjective(); highlight(); hintUi();
  document.body.classList.remove('hesitate', 'lying');
  $('#cyd1').classList.remove('liar');
  if (win) { stopMusic('fade'); sfx.win(); playJingle(); eye?.setMood('defused'); buzz([90, 90, 90]); voice('outcome_victoire', { now: true }); }
  else { stopMusic('cut'); sfx.boom(); batt?.dip('boom'); eye?.setMood('boom'); buzz([500, 120, 300, 120, 700]); voice('outcome_boom', { now: true }); document.body.classList.add('boom'); }
  g.endDelay = win ? 2200 : 1600; g.endShown = false;
  setTimeout(showEnd, g.endDelay);
}
// écran de fin : idempotent, appelé par le minuteur et, en filet, par la boucle d'animation (un minuteur retardé ne bloque plus la fin)
function showEnd() {
  if (!g.ended || g.endShown) return;
  g.endShown = true;
  // v0.7 écran de fin (Pascal 8:59) : vrai temps depuis ARM, indices et leur pénalité, erreurs, étape atteinte, graine
  const win = g.result === 'win', used = Math.max(0, ((g.endT || performance.now()) - (g.playT0 || g.startT || g.endT)) / 1000), mm = Math.floor(used / 60), ss = Math.floor(used % 60);
  $('#endKicker').textContent = t(win ? 'END_WIN_KICKER' : 'END_BOOM_KICKER');
  $('#endTitle').textContent = t(win ? 'END_WIN_TITLE' : 'END_BOOM_TITLE');
  $('#endSub').textContent = '';
  const rows = [
    ['time', t('END_TIME'), t('END_TIME_VAL', mm, String(ss).padStart(2, '0'))],
    ['hints', t('END_HINTS'), g.hintPen > 0 ? t('END_HINTS_VAL', g.hintsUsed, g.hintPen) : String(g.hintsUsed), g.hintsUsed ? t('END_HINTS_LV', g.hintLv[1], g.hintLv[2], g.hintLv[3]) : ''],
    ['errors', t('END_ERRORS'), g.errPen > 0 ? t('END_ERRORS_VAL', g.errors, g.errPen) : String(g.errors)],
    ['step', t('END_STEP'), `${win ? NSTEPS : Math.max(0, g.idx)}/${NSTEPS}`],
    ['seed', t('END_SEED'), String(run.seed)],
  ];
  const dl = $('#endStats'); dl.textContent = '';
  for (const [k, dt, dd, note] of rows) {
    const row = document.createElement('div'); row.className = 'end-row'; row.dataset.k = k;
    const a = document.createElement('dt'); a.textContent = dt; const b = document.createElement('dd'); b.textContent = dd;
    if (note) { const n = document.createElement('small'); n.textContent = note; b.append(n); }
    row.append(a, b); dl.append(row);
  }
  $('#btnAgain').textContent = t('END_AGAIN');
  g.endStats = { win, timeS: Math.round(used), hints: g.hintsUsed, hintPen: g.hintPen, hintLv: { ...g.hintLv }, errors: g.errors, errPen: g.errPen, step: win ? NSTEPS : g.idx, seed: run.seed };
  $('#end').hidden = false; $('#btnAgain').focus(); simonTrace('end-shown', { late: performance.now() - g.endT > g.endDelay + 400 });
}

// ================= gestes =================
function wire() {
  $('#btnStart').addEventListener('click', startGame);
  $('#btnAgain').addEventListener('click', () => { document.body.classList.remove('boom'); stopVoice(); startGame(); });
  $('#btnReplay').addEventListener('click', () => {
    if (!g.lastClue) return;
    if (g.step === 8 && g.phase === 'play' && run.tier === 'difficile') {   // v0.5.1 : Réécouter le cryptex coûte 5 s en difficile
      g.remaining -= CRYPTEX_REPLAY_COST_S; showTime(g.remaining); setStrip('Réécouter', `−${CRYPTEX_REPLAY_COST_S} s`, 'hint', 1800);
    }
    const trapRelight = g.step === 2 && g.phase === 'play';
    if (trapRelight && run.tier === 'difficile') {   // v0.5.2 : Réécouter rallume les barrettes de la trappe, −5 s
      g.remaining -= TRAP_BARS.REPLAY_COST_S; showTime(g.remaining); setStrip('Réécouter', `−${TRAP_BARS.REPLAY_COST_S} s · les barrettes se rallument`, 'hint', 1800);
    }
    if (trapRelight) g.barT0 = 0;
    const p = voice(g.lastClue, { now: true });
    if (trapRelight) p.then(() => { if (g.step === 2 && !g.barT0) g.barT0 = performance.now(); });
    if (g.step === 3 && g.phase === 'play') simonAfter(p);
  });
  $('#btnHint').addEventListener('click', () => { input(); giveHint(g.hint + 1); });
  $('#btnHelp').addEventListener('click', () => showTuto(null));
  $('#tutoSkip').addEventListener('click', closeTuto);
  $('#tutoNext').addEventListener('click', () => { if (tutoI < TUTO.length - 1) { tutoI++; tutoPaint(); } else closeTuto(); });
  const sonUi = () => { const m = isMuted(); $('#btnSon').setAttribute('aria-pressed', String(m)); $('#btnSon').setAttribute('aria-label', m ? 'Rétablir le son' : 'Couper le son'); };
  $('#btnSon').addEventListener('click', () => { setMuted(!isMuted()); sonUi(); });
  sonUi(); // état du bouton son gardé d'une session à l'autre (localStorage entite-son)

  // serrures Gebildet I, II (v0.4 : 2 serrures, base en bas à gauche sous le TM1637)
  // v0.5.2 « deux clés, deux mains » : contact sec par serrure (clé tournée = LOW). Moyen : au vert, les deux à moins
  // d'1 s ; difficile : 2 faux « Maintenant ! » (œil rouge), puis au vert, dans l'ordre du poids. Avant le vert = trop tôt.
  $$('.lock.key').forEach((l) => $('.lock-btn', l).addEventListener('click', () => keyTurnAt(+l.dataset.key)));

  // leviers à capot (base) : bleu = armement, rouge = TRANSMIT
  $('#coverArm').addEventListener('click', () => coverTap('Arm'));
  $('#leverArm').addEventListener('click', () => { input(); armToggle(); });
  $('#coverTx').addEventListener('click', () => coverTap('Tx'));
  $('#leverTx').addEventListener('click', txFlip);
  // baie banane 5x5 (couvercle ↔ base)
  wirePatchbay();

  // encodeurs KY-040 : on tourne le bouton lui-même (aucun bouton + / −)
  //  - glisser : torsion autour du centre (18° = 1 cran) ou glissé horizontal (20 px = 1 cran), choisi aux 8 premiers px
  //  - molette : haut = +1, bas = −1
  //  - toucher sans glisser : tiers gauche = −1, tiers droit = +1, centre = clic du poussoir (valider)
  //  - clavier : ←/↓ = −1, →/↑ = +1, Entrée/Espace = clic
  // délégation sur #encRow : les boutons sont reconstruits à chaque partie (buildParts)
  const er = $('#encRow');
  let kn = null, ki = 0, sx = 0, sy = 0, cx = 0, cy = 0, aAcc = 0, aPrev = 0, done = 0, mode = null;
  const angle = (x, y) => Math.atan2(y - cy, x - cx) * 180 / Math.PI;
  er.addEventListener('pointerdown', (e) => {
    kn = e.target.closest('.knob'); if (!kn) return;
    e.preventDefault();
    const r = kn.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    ki = +kn.closest('.enc').dataset.i; sx = e.clientX; sy = e.clientY; aPrev = angle(sx, sy); aAcc = 0; done = 0; mode = null;
    kn.setPointerCapture?.(e.pointerId); kn.classList.add('held');
  });
  er.addEventListener('pointermove', (e) => {
    if (!kn) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    const a = angle(e.clientX, e.clientY); let da = a - aPrev; if (da > 180) da -= 360; if (da < -180) da += 360; aPrev = a; aAcc += da;
    if (!mode) {
      if (Math.hypot(dx, dy) < 8) return;
      // départ sur le bord + geste tangent (le long du cercle) = torsion ; départ près du centre = glissé horizontal
      const rx = sx - cx, ry = sy - cy, rr = Math.hypot(rx, ry) || 1, half = kn.getBoundingClientRect().width / 2;
      const radial = Math.abs((dx * rx + dy * ry) / rr), tang = Math.abs((dx * -ry + dy * rx) / rr);
      mode = rr > half * 0.45 && tang > radial ? 'twist' : 'h';
    }
    const want = mode === 'h' ? Math.trunc(dx / 20) : Math.trunc(aAcc / (360 / DETENTS));
    while (done < want) { done++; turn(ki, 1); }
    while (done > want) { done--; turn(ki, -1); }
  });
  const endKnob = (e, cancel) => {
    if (!kn) return;
    const k = kn; kn = null; k.classList.remove('held');
    if (k.hasPointerCapture?.(e.pointerId)) k.releasePointerCapture(e.pointerId);
    if (cancel || mode) return;
    const r = k.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width;
    if (fx < 1 / 3) turn(ki, -1); else if (fx > 2 / 3) turn(ki, 1); else pushEnc(ki);
  };
  er.addEventListener('pointerup', (e) => endKnob(e, false));
  er.addEventListener('pointercancel', (e) => endKnob(e, true));
  er.addEventListener('click', (e) => { const k = e.target.closest('.knob'); if (e.detail === 0 && k) pushEnc(+k.closest('.enc').dataset.i); });
  er.addEventListener('wheel', (e) => { const k = e.target.closest('.knob'); if (!k) return; e.preventDefault(); turn(+k.closest('.enc').dataset.i, e.deltaY < 0 ? 1 : -1); }, { passive: false });
  er.addEventListener('keydown', (e) => {
    const k = e.target.closest('.knob'); if (!k) return; const i = +k.closest('.enc').dataset.i;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); turn(i, 1); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); turn(i, -1); }
  });

  // trappes SG90
  $('#traps').addEventListener('click', (e) => {
    const t = e.target.closest('.trap'); if (!t) return;
    input();
    const i = +t.dataset.i;
    const key = e.target.closest('.cle-chant');
    if (key) { takeKey(+key.dataset.k); return; }
    chooseTrap(i);
  });

  // clavier 4x4 (clavier pur)
  $('#keypad').addEventListener('pointerdown', (e) => { const k = e.target.closest('.kp-key'); if (!k) return; input(); press(k.dataset.k); });
  $('#keypad').addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.kp-key')) { e.preventDefault(); input(); press(e.target.dataset.k); } });

  // joystick : glisser le chapeau, ou toucher une direction
  const joy = $('#joy'), cap = $('#joyCap');
  let jx = 0, jy = 0, jfired = false;
  $('.joy-well', joy).addEventListener('pointerdown', (e) => { jx = e.clientX; jy = e.clientY; jfired = false; e.currentTarget.setPointerCapture(e.pointerId); });
  $('.joy-well', joy).addEventListener('pointermove', (e) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const dx = e.clientX - jx, dy = e.clientY - jy, r = Math.min(18, Math.hypot(dx, dy)), a = Math.atan2(dy, dx);
    cap.style.transform = `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r}px)`;
    if (!jfired && Math.hypot(dx, dy) > 22) { jfired = true; stick(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')); }
  });
  const release = () => { cap.style.transform = ''; };
  // v0.5.2.1 (QA) : à l'étape 2, zone d'appui 44 px de large sur toute la hauteur (haut/bas ne servent pas) ; glisser = A/B
  {
    const jp = $('.joy-press', joy); let px = 0, py = 0;
    jp.addEventListener('pointerdown', (e) => { px = e.clientX; py = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); });
    jp.addEventListener('pointerup', (e) => { const dx = e.clientX - px, dy = e.clientY - py; if (Math.abs(dx) > 22 && Math.abs(dx) > Math.abs(dy)) stick(dx > 0 ? 'right' : 'left'); else if (g.step === 9 && Math.abs(dy) > 22) stick(dy > 0 ? 'down' : 'up'); else if (Math.hypot(dx, dy) < 14) joyPress(); });
    jp.addEventListener('click', (e) => { if (e.detail === 0) joyPress(); });   // clavier / lecteur d'écran
  }
  // v0.5.2 : appui sur le chapeau (bouton SW du KY-023, actif bas) = toucher sans glisser
  $('.joy-well', joy).addEventListener('pointerup', (e) => { if (!jfired && Math.hypot(e.clientX - jx, e.clientY - jy) < 10) joyPress(); });
  $('.joy-well', joy).addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); joyPress(); } });
  $('.joy-well', joy).addEventListener('pointerup', release); $('.joy-well', joy).addEventListener('pointercancel', release);
  $$('.joy-dir', joy).forEach((b) => b.addEventListener('click', () => {
    const d = b.dataset.dir, v = DIRS[d]; cap.style.transform = `translate(${v[0] * 14}px, ${v[1] * 14}px)`; setTimeout(release, 140); stick(d);
  }));

  // clavier physique : flèches/WASD = joystick (face mallette), chiffres = clavier 4x4
  addEventListener('keydown', (e) => {
    if (!g.running || e.target.closest?.('.knob, .faces, dialog')) return;
    const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
    if (map[e.key] && face === 'mallette' && (g.step === 2 || g.step === 5 || g.step === 9)) { e.preventDefault(); input(); stick(map[e.key]); }
    else if (/^[0-9]$/.test(e.key) && face === 'mallette') { input(); press(e.key); }
  });
}

function turn(i, s) {
  input(); if (g.phase !== 'play') return;
  const n = DETENTS;
  g.encRaw[i] += s; g.enc[i] = (g.enc[i] + s + n) % n; sfx.detent(); setEncVisual(); drawCydBig();
  // pression : quand un encodeur tombe juste, l'Entité affirme le contraire (une fois par étape)
  if ((g.step === 1 || g.step === 8) && !g._encTaunted && g.enc[i] === curEncTarget()[i] && g.enc.filter((v, k) => v === curEncTarget()[k]).length >= 2) {
    g._encTaunted = true;
    const right = curEncTarget()[i], wrong = (right + 3 + Math.floor(Math.random() * 5)) % n, stepAt = g.step;
    // v0.5.4 : même garde que les autres moqueries (pressure) — jamais pendant la consigne, 1,5 s après la voix
    pressure(300, () => { if (g.running && g.step === stepAt) voice(['taunt_cetait', letter(RING[wrong]), 'taunt_depeche'], { lie: true, now: true }); });
  }
}
function pushEnc(i) {
  input(); sfx.push();
  const kn = i != null ? $(`.enc[data-i="${i}"] .knob`) : null;
  if (kn) { kn.classList.remove('press'); void kn.offsetWidth; kn.classList.add('press'); setTimeout(() => kn.classList.remove('press'), 180); }
  if (g.step !== 1 && g.step !== 8) return;
  const ok = g.enc.every((v, k) => v === curEncTarget()[k]);
  if (ok) { g.melScore = null; $$('.enc').forEach((e) => e.classList.add('locked')); setTimeout(() => $$('.enc').forEach((e) => e.classList.remove('locked')), 900); good(g.step === 1 ? 2 : 9, g.step === 1 ? 0 : null); }
  else if (g.step === 1) {
    // v0.5.0 mot mêlé : moyen = score « n/5 bien placées » et −5 s ; difficile = juste « faux » et −8 s
    if (run.v.enc1 === 'theme') g.melScore = g.enc.filter((v, k) => v === run.enc1[k]).length;
    drawCydBig(); bad(run.v.enc1 === 'theme' ? 5 : 8);
  } else bad(5);
}
function openTrap(i) {
  g.trapOpen[i] = true; sfx.servo(); batt?.dip('trap');
  const t = $(`.trap[data-i="${i}"]`); t.classList.add('open'); t.classList.remove('sel');
  // v0.5.2 (Impression 3D) : une clé par trappe, debout sur la tranche dans une fente à gauche ; on la prend par le haut
  const k = KEYS7.keyTrap.indexOf(i);
  $('.trap-well', t).innerHTML = k < 0 || g.keyIn[k] ? '<span class="cle-fente" aria-hidden="true"></span>'
    : `<button class="cle-chant" type="button" data-k="${k}" aria-label="Prendre la clé ${ROMAN[k]}"><span class="cle-fente"><i class="cle"></i></span><span class="cle-n">${ROMAN[k]}</span></button>`;
}
const ROMAN = ['I', 'II'];
function trapSelUi() { const j = $('#joy'); j?.classList.toggle('press-mode', g.phase === 'play' && (g.step === 2 || g.step === 9)); j?.classList.toggle('press4', g.phase === 'play' && g.step === 9); trapSelUi2(); }   // v0.5.3 : l'appui sert aussi à l'étape 9 (éclair)
function trapSelUi2() { $$('.trap').forEach((t) => t.classList.toggle('sel', g.phase === 'play' && g.step === 2 && +t.dataset.i === g.trapSel && !t.classList.contains('open'))); }
function joyPress() {
  input(); if (g.phase !== 'play') return;
  sfx.push(); $('#joy').classList.remove('pressed'); void $('#joy').offsetWidth; $('#joy').classList.add('pressed');
  if (g.step === 9) { darkFlash(); return; }
  if (g.step === 2) { if (g.trapSel == null) setStrip('Joystick', 'Gauche = A, droite = B, puis appuie', 'hint', 2400); else chooseTrap(g.trapSel); }
}
function chooseTrap(i) {
  const t = $(`.trap[data-i="${i}"]`); if (!t || g.shake) return;   // une porte à la fois : le servo occupé ignore
  if (g.step !== 2 || g.phase !== 'play' || g.trapOpen[i]) { sfx.wall(); t.classList.add('wiggle'); setTimeout(() => t.classList.remove('wiggle'), 400); return; }
  if (i === run.trap) { openTrap(i); good(3); return; }
  trapShake(i);
}
// v0.5.2 : mauvaise trappe = le SG90 secoue la porte (±6°, 3 cycles, 100 ms par pas), puis s'arrête porte fermée.
// Pendant le tremblement : voix coupée, aucune réplique, barrettes à 30 % max. L'erreur (son, flash, −5 s) vient après.
function trapShake(i) {
  const S = SERVO_SHAKE, t = $(`.trap[data-i="${i}"]`), door = $('.trap-door', t);
  clearVoice(); g.trapSel = i; trapSelUi();
  g.shake = { i, t0: performance.now(), ledMax: 0, speaking: false };
  const kf = [0]; for (let c = 0; c < S.cycles; c++) kf.push(S.deg, -S.deg); kf.push(0);
  // v0.5.2.1 (QA) : l'easing « steps » va sur CHAQUE image clé (pas sur tout l'effet, sinon la porte reste à 0°)
  door.animate(kf.map((d, k) => ({ transform: `perspective(200px) rotateX(${d}deg) translateY(${d / 3}px)`,   // ±2 px : vu de dessus, 6° se voit à peine
     offset: k / (kf.length - 1), easing: 'step-end' })), { duration: (kf.length - 1) * S.stepMs, easing: 'linear' });
  t.classList.add('shaking'); sfx.jitter(S.cycles, S.stepMs);
  setTimeout(() => {
    const sh = g.shake; g.shake = null; t.classList.remove('shaking');
    g.shakeLog.push({ i, deg: S.deg, cycles: S.cycles, stepMs: S.stepMs, ms: Math.round(performance.now() - sh.t0), ledMax: +sh.ledMax.toFixed(2), speaking: sh.speaking, open: g.trapOpen[i] });
    if (g.running && g.step === 2) { batt?.dip('servo'); bad(5); }
  }, (kf.length - 1) * S.stepMs);
}
function takeKey(k) {
  input(); if (g.keyIn[k] || g.phase !== 'play') return;
  g.keyIn[k] = true; sfx.plugIn();
  const tr = $(`.trap[data-i="${KEYS7.keyTrap[k]}"] .trap-well`); if (tr) tr.innerHTML = '<span class="cle-fente" aria-hidden="true"></span>';
  const l = $(`.lock.key[data-key="${k}"]`); l?.classList.add('inserted');
  setStrip(`Clé ${ROMAN[k]}`, `Dans la serrure ${ROMAN[k]}`, 'ok', 1200);
}
// ---- étape 7 : signal vert (5 barrettes vertes + bip), fausses alertes en difficile
function keysArm() {
  const K = g.k7; if (!K || g.step !== 7 || !g.running) return;
  const tok = ++K.tok, want = KEYS7.falseAlerts[run.tier] || 0;
  let t = 0;
  const at = (ms, fn) => pressure(ms, () => { if (g.k7 === K && K.tok === tok) fn(); });
  for (let a = K.alerts; a < want; a++) { t += 1600 + Math.random() * 1200; at(t, () => { K.alerts++; voice('cles_maintenant', { lie: true, now: true }); }); }
  t += 1800 + Math.random() * 1400;
  at(t, () => { K.phase = 'go'; K.signalAt = performance.now(); sfx.bip(); });
}
function keyTurnAt(k) {
  input(); if (g.step !== 7 || g.phase !== 'play') return;
  const K = g.k7; if (!K || g.keysTurned.includes(k)) return;
  if (!g.keyIn[k]) { sfx.wall(); setStrip('Pas de clé', `Prends la clé ${ROMAN[k]} dans la trappe ${'AB'[KEYS7.keyTrap[k]]}`, 'hint', 2400); return; }
  sfx.keyTurn();
  const l = $(`.lock.key[data-key="${k}"]`); l.classList.add('on'); $('.lock-btn', l).setAttribute('aria-pressed', 'true');
  if (K.phase !== 'go') return keysFail('tot');
  if (run.v.keys !== 'ensemble' && k !== run.keyOrder[g.keysTurned.length]) return keysFail('ordre');
  const now = performance.now();
  g.keysTurned.push(k); progress();
  if (g.keysTurned.length === 1) { K.first = now; return; }
  K.dt = Math.round(now - K.first);
  if (run.v.keys === 'ensemble' && K.dt > KEYS7.windowMs) return keysFail('ensemble');
  K.phase = 'done'; good(8, null, run.v.keys === 'ensemble' ? 'cles_ensemble' : 'outcome_ok');
}
function keysFail(why) {
  const K = g.k7; K.fails.push(why); K.phase = 'wait'; K.first = 0; K.tok++;
  setTimeout(() => { g.keysTurned = []; $$('.lock.key').forEach((x) => { x.classList.remove('on'); $('.lock-btn', x).setAttribute('aria-pressed', 'false'); }); }, 250);
  g.keysTurned = [0, 1];   // bloqué pendant le retour des clés
  bad(KEYS7.PENALTY_S, { tot: 'cles_trop_tot', ensemble: 'cles_pas_ensemble', ordre: 'outcome_faux' }[why]);
  setStrip({ tot: 'Trop tôt', ensemble: 'Pas ensemble', ordre: 'Faux' }[why], `−${KEYS7.PENALTY_S} s · ${why === 'ensemble' ? 'moins d’une seconde entre les deux clés' : why === 'tot' ? 'attends le vert, pas la voix' : 'mauvais ordre'}`, 'ko', 2400);
  pressure(1800, () => { if (g.k7 === K) keysArm(); });
}
// ================= Simon (étape 3, v0.3) =================
// Série de barrettes tirée par graine (run.simon.seq). Tours : moyen 2→5, difficile 3→6 (plus rapide à chaque tour).
// Lecture : effet K2000 sur la barrette (aller-retour + traînée) puis pause noire. Saisie : toucher les prises dans l'ordre.
// Faux ou trop lent : 2 flashs rouges, −8 s, on rejoue le tour en cours. Réécouter / indices 1-2 : on rejoue, sans pénalité.
// Pendant la lecture, toucher une prise ne compte pas. Aucune fausse série : l'Entité ne taquine que pendant la saisie.
// ?debug=1&simon=rapide (tests seulement) : lecture 4× plus rapide ; les fenêtres de saisie restent réelles.
const simonTrace = (ev, extra) => { if (DEBUG) (window.__simonTrace ||= []).push({ t: Math.round(performance.now()), ev, ...extra }); };
const SIMON_SPEED = DEBUG && q.get('simon') === 'rapide' ? 0.25 : 1;
const simonActive = () => !!(g.simon && g.phase === 'play' && g.step === 3 && g.running);
function stopSimon() { if (g.simon) { g.simon.gen++; g.simon.phase = 'off'; } }
function startSimon(p) {
  g.simon = { len: run.simon.start, round: 0, phase: 'wait', t0: 0, tm: null, input: [], deadline: 0, gen: 0, flash: null,
    plays: 0, errors: 0, timeouts: 0, ignored: 0, taunted: false, rounds: [] };
  simonAfter(p);
}
// après une voix (consigne, Réécouter, indice) : la saisie s'efface, puis le tour en cours se rejoue. Un nouvel appel annule le précédent.
function simonAfter(p) {
  const S = g.simon; if (!S || S.phase === 'off' || S.phase === 'done') return;
  const gen = ++S.gen; S.phase = 'wait'; S.input = [];
  simonTrace('after', { gen, round: S.round });
  drawCydBig();
  // filet : si la voix ne rend jamais la main (synthèse qui ne signale pas sa fin), le tour se rejoue quand même après 20 s
  Promise.race([Promise.resolve(p), new Promise((r) => setTimeout(() => r('délai'), 20000))]).then((v) => { const ok = S.gen === gen && g.simon === S && simonActive(); simonTrace('after-then', { gen, now: S.gen, ok, v, act: simonActive() }); if (ok) simonPlay(); });
}
// v0.5.3 : fin de lecture, idempotente. Le minuteur de fin ET le filet de la boucle passent par ici : quel que soit celui qui arrive
// en premier (un à-coup du fil principal peut inverser leur ordre), la saisie s'ouvre et la moquerie est programmée une seule fois.
const SIMON_WATCHDOG_MS = 600;
const simonWatchdogDue = (S, now) => S.phase === 'play' && !!S.tm && !!S.t0 && now - S.t0 > S.len * (beatMs(S.tm) + S.tm.gap) + SIMON_WATCHDOG_MS;
function simonEndPlay(S, gen) {
  if (S.gen !== gen || S.phase !== 'play' || !simonActive()) return false;
  S.phase = 'input'; S.deadline = performance.now() + run.simon.first;
  // l'Entité taquine une fois, pendant la saisie seulement (jamais une fausse série)
  if (!S.taunted) { S.taunted = true; pressure(1500, () => { if (g.simon === S && S.phase === 'input') voice('taunt_regarde', { lie: true, now: true }); }); }
  drawCydBig();
  return true;
}
function simonPlay() {
  simonTrace('play', { gen: g.simon?.gen, ph: g.simon?.phase });
  const S = g.simon, base = simonTiming(run.tier, S.round);
  S.tm = { step: base.step * SIMON_SPEED, gap: base.gap * SIMON_SPEED, real: base };
  S.phase = 'play'; S.t0 = performance.now(); S.input = []; S.plays++; S.played = [];
  const gen = S.gen, beat = beatMs(S.tm), per = beat + S.tm.gap, seq = run.simon.seq.slice(0, S.len);
  if (!S.rounds[S.round]) S.rounds[S.round] = { len: S.len, step: base.step, gap: base.gap, plays: 0 };
  S.rounds[S.round].plays++;
  seq.forEach((k, i) => setTimeout(() => { if (S.gen === gen && S.phase === 'play') { S.played.push(k); sfx.simon(k); } }, i * per));
  setTimeout(() => { simonTrace('play-end', { gen, now: S.gen, ph: S.phase, act: simonActive(), run: g.running, st: g.step, gp: g.phase }); simonEndPlay(S, gen); }, seq.length * per);
  drawCydBig();
}
function simonTouch(s) {
  input();
  const S = g.simon; if (!simonActive()) return;
  const el = $(`#jacks .jack[data-s="${s}"]`); el?.classList.remove('wiggle'); void el?.offsetWidth; el?.classList.add('wiggle');
  if (S.phase !== 'input') { S.ignored++; sfx.plugIn(); return; }   // pendant la lecture : ne compte pas
  const now = performance.now();
  if (s !== simonWant(S)[S.input.length]) { simonFail(s); return; }
  S.input.push(s); S.flash = { s, t0: now, kind: 'ok' }; sfx.simon(s); buzz(12); progress();
  if (S.input.length < S.len) { S.deadline = now + run.simon.between; return; }
  if (S.len >= run.simon.target) { S.phase = 'done'; S.gen++; good(4, 1); return; }
  // tour réussi : une lumière de plus, on rejoue depuis le début (un petit son, pas de voix)
  S.len++; S.round++; S.phase = 'wait'; const gen = ++S.gen;
  setTimeout(() => sfx.confirm(), 160);
  drawCydBig();
  simonTrace('advance', { gen, round: S.round });
  // v0.5.1 difficile : dernier tour à l'envers ; l'Entité l'annonce, puis le tour se joue (dans l'ordre, on répond à l'envers)
  if (simonReversed(S)) { setTimeout(() => { if (S.gen !== gen || !simonActive()) return; setStrip(t('SIMON_REVERSE_TITLE'), t('SIMON_REVERSE_BODY'), 'hint', 5000); simonAfter(voice('simon_envers', { now: true })); }, 700); return; }
  setTimeout(() => { const ok = S.gen === gen && simonActive(); simonTrace('advance-timer', { gen, now: S.gen, ok, act: simonActive(), ph: g.phase, st: g.step, run: g.running }); if (ok) simonPlay(); }, 700);
}
// v0.5.1 : série attendue au toucher (à l'envers au dernier tour en difficile)
const simonReversed = (S) => !!run.simon.reversedLen && S.len === run.simon.reversedLen;   // v0.7 Simon piège (moyen)
function simonWant(S) { const q = run.simon.seq.slice(0, S.len); return simonReversed(S) ? q.reverse() : q; }
function simonFail(s) {
  simonTrace('fail', { s, gen: g.simon?.gen, ph: g.simon?.phase });
  const S = g.simon; S.errors++; S.flash = { s, t0: performance.now(), kind: 'err' };
  S.phase = 'wait'; S.input = []; const gen = ++S.gen;
  bad(SIMON.PENALTY_S);
  setTimeout(() => { const ok = S.gen === gen && simonActive(); simonTrace('fail-timer', { gen, now: S.gen, ok, act: simonActive(), ph: S.phase }); if (ok) simonPlay(); }, 1400);
}
// v0.5.1 « barrettes vivantes » (étapes 4 et 10) : la barrette au-dessus d'une prise prend la couleur du câble branché
// (état, jamais la réponse) ; une fiche fautive = éclair rouge sur sa barrette ; à l'étape 10 la barrette 1 est le chrono.
const STICK_OF_WIRE = { noir: STICK_COLORS[0], bleu: STICK_COLORS[1], vert: STICK_COLORS[2], rouge: STICK_COLORS[3], jaune: STICK_COLORS[4] };  // noir → violet (une LED ne fait pas de noir)
function patchClockLeft(now = performance.now()) { const c = g.pclock; if (!c) return null; return c.t0 ? Math.max(0, c.total - (now - c.t0)) : c.total; }
function patchLeds(now) {
  const L = SIMON.LEDS, out = Array(SIMON.STICKS * L).fill(null);
  for (let s = 0; s < SIMON.STICKS; s++) {
    const c = cableOf(s); if (c < 0) continue;
    const col = STICK_OF_WIRE[g.cables[c].color] || LED.cyan;
    for (let i = 0; i < L; i++) out[s * L + i] = [col, 0.7];
  }
  if (g.step === 10 && g.pclock) {
    const left = patchClockLeft(now), n = Math.ceil(left / g.pclock.total * L), low = left < g.pclock.total / 4;
    for (let i = 0; i < L; i++) out[i] = i < n ? [low ? LED.rouge : LED.ambre, low && Math.floor(now / 200) % 2 ? 0.5 : 1] : null;
  }
  const f = g.pflash;
  if (f) { const t = now - f.t0; if (t < 650) { if (t % 250 < 150) for (let i = 0; i < L; i++) out[f.s * L + i] = [LED.rouge, 1]; } else g.pflash = null; }
  return out;
}
// v0.5.1 cryptex (étape 8, moyen) : à chaque lettre épelée, la barrette n s'allume (molette n) ; à l'envers, l'ordre aussi
function cryptexLeds(now) {
  const L = SIMON.LEDS, out = Array(SIMON.STICKS * L).fill(null), a = g.acc;
  if (a && a.k >= 0 && (a.k < NENC - 1 || now - a.t < 1400)) { const s = run.v.word === 'envers' ? NENC - 1 - a.k : a.k; for (let i = 0; i < L; i++) out[s * L + i] = [LED.cyan, 1]; }
  return out;
}
function onCue(id) {
  if (g.phase !== 'play' || g.step !== 8 || run.tier !== 'moyen') return;
  if (/^clue_mot_/.test(id)) { g.acc = { on: true, k: -1, t: 0 }; return; }
  if (g.acc?.on && /^lettre_/.test(id)) {
    g.acc.k++; g.acc.t = performance.now();
    g.accLog.push(run.v.word === 'envers' ? NENC - 1 - g.acc.k : g.acc.k);
    if (g.acc.k >= NENC - 1) g.acc.on = false;
    return;
  }
  if (g.acc?.on && !/^obj_/.test(id)) g.acc.on = false;
}
// image des 40 LED pendant l'étape 3
function simonLeds(now) {
  const S = g.simon, out = Array(SIMON.STICKS * SIMON.LEDS).fill(null);
  if (!S) return out;
  const put = (k, frame, col) => frame.forEach((v, i) => { if (v) out[k * SIMON.LEDS + i] = [col, v / 255]; });
  if (S.phase === 'play' && S.tm) {
    const beat = beatMs(S.tm), per = beat + S.tm.gap, t = now - S.t0, k = Math.floor(t / per), w = t - k * per;
    if (k >= 0 && k < S.len && w < beat) put(run.simon.seq[k], scannerFrame(w, S.tm), STICK_COLORS[run.simon.seq[k]]);
  }
  const f = S.flash;
  if (f) {
    const t = now - f.t0;
    if (f.kind === 'ok') { const tm = { step: SIMON.INPUT_STEP_MS }; if (t < SIMON.LEDS * tm.step) put(f.s, scannerFrame(t, tm, 1), STICK_COLORS[f.s]); else S.flash = null; }
    else {
      const per = SIMON.ERROR_ON_MS + SIMON.ERROR_OFF_MS;
      if (t < per * SIMON.ERROR_FLASHES) { if (t % per < SIMON.ERROR_ON_MS) for (let k = 0; k < SIMON.STICKS; k++) if (f.s == null || f.s === k) put(k, Array(SIMON.LEDS).fill(SIMON.ERROR_LEVEL), '#ff2a1f'); }
      else S.flash = null;
    }
  }
  return out;
}
function press(k) {
  // v0.5.3 : après une erreur, le clavier est bloqué 3 s (bip bas, les touches ne répondent plus, le chrono tourne)
  const locked = (g.step === 6 || g.step === 11) && g.phase === 'play' && performance.now() < (g.codeLockUntil || 0);
  if (locked) { sfx.bipBas(); g.lockedPresses = (g.lockedPresses || 0) + 1; return; }
  sfx.keypad();
  const kp = $(`.kp-key[data-k="${k}"]`); kp?.classList.add('down'); setTimeout(() => kp?.classList.remove('down'), 110);
  if (g.step !== 6 && g.step !== 11) return;
  if (!/^[0-9]$/.test(k)) { if (k === '*') { g.code = ''; drawCydBig(); } return; }
  g.code += k; drawCydBig();
  if (g.code.length < 4) return;
  const want = g.step === 6 ? run.code1 : run.code2, step = g.step;
  if (g.code === want) {
    g.code = ''; drawCydBig();
    if (step === 6) {
      clearVoice();
      g.lastGoodAt = performance.now();
      sfx.confirm(); g.prob = Math.max(0.3, g.prob - 7.9); showProb(); flashModules('ok'); setStrip(`Étape ${g.idx}/${NSTEPS} franchie`, 'Bien.', 'ok', 900);
      voice('taunt_fini', { lie: true, now: true }); voice('taunt_couche2');
      advance();
    } else good();
  } else {
    g.code = ''; bad(8);
    g.codeLockUntil = performance.now() + KEYPAD_LOCK_MS; g.lockLog = (g.lockLog || 0) + 1; $('#keypad')?.classList.add('locked');
    if (g.running) voice('code_bloque', {});
    drawCydBig();
    setTimeout(() => { if (performance.now() >= g.codeLockUntil - 20) { $('#keypad')?.classList.remove('locked'); drawCydBig(); } }, KEYPAD_LOCK_MS + 30);
  }
}
function stick(dir) {
  input(); sfx.joy();
  if (g.step === 2 && g.phase === 'play') { if (dir === 'left' || dir === 'right') { g.trapSel = dir === 'left' ? 0 : 1; trapSelUi(); } return; }   // v0.5.2 : gauche = A, droite = B
  if (g.step !== 5 && g.step !== 9) return;
  const inv = { up: 'down', down: 'up', left: 'right', right: 'left' };
  const d = g.sabotage ? inv[dir] : dir;
  const maze = g.step === 5 ? run.maze1 : run.maze2;
  if (!canMove(maze, g.pos, d)) { sfx.wall(); $('.cyd2').classList.remove('bump'); void $('.cyd2').offsetWidth; $('.cyd2').classList.add('bump'); drawCyd2(); return; }
  g.pos = [g.pos[0] + DIRS[d][0], g.pos[1] + DIRS[d][1]];
  { const key = g.pos.join(','); g.seen = g.seen || new Set(); if (!g.seen.has(g.step + ':' + key)) { g.seen.add(g.step + ':' + key); progress(); } }
  drawCyd2();
  if (g.pos[0] === maze.goal[0] && g.pos[1] === maze.goal[1]) {
    if (g.sabotage) endSabotage();
    good(g.step === 5 ? 6 : 10, g.step === 5 ? 3 : null);
  }
}
function startSabotage() { g.sabotage = true; g.sabEnd = performance.now() + (DARK9[run.tier]?.sabMs || 5500); $('.cyd2').classList.add('sab'); voice('sabotage_joystick', { lie: true, now: true }); sfx.glitch(); batt?.dip('sabotage'); }
function endSabotage() { g.sabotage = false; $('.cyd2').classList.remove('sab'); g.sabT = performance.now() + 7000; if (g.running && g.step === 9) voice('sabotage_fin', { now: true }); }
// v0.5.3 : étape 5 difficile, un mur apparaît et un autre disparaît (le labyrinthe reste résoluble de toute case)
function swapWalls() {
  const w = run.swap5; if (!w || g.swapDone || !g.running || g.step !== 5) return;
  g.swapDone = true;
  setWall(run.maze1, w.close.x, w.close.y, w.close.d, true); setWall(run.maze1, w.open.x, w.open.y, w.open.d, false);
  g.glitchUntil = performance.now() + 900; g.glitchWalls = [w.close, w.open];
  sfx.glitch(); setStrip('Le labyrinthe change', 'Un mur a bougé', 'hint', 2400); drawCyd2();
}
// v0.5.3 : étape 9 dans le noir, appui sur le joystick = éclair d'une seconde qui montre tout (−5 s, 2 en moyen, 1 en difficile)
function darkFlash() {
  const now = performance.now();
  if (g.step !== 9 || g.phase !== 'play' || now < (g.flashUntil || 0)) return;
  if (g.flashes <= 0) { sfx.wall(); setStrip('Éclair', 'Plus d’éclair', 'hint', 1600); return; }
  g.flashes--; g.flashUntil = now + DARK9.flashMs; g.flashLog.push({ t: now, left: g.flashes });
  g.remaining -= DARK9.FLASH_COST_S; showTime(g.remaining);
  setStrip('Éclair', `−${DARK9.FLASH_COST_S} s · il en reste ${g.flashes}`, 'hint', 1800);
  sfx.flash(); batt?.dip('sabotage');
  // v0.6.1 : toujours dire « Un éclair. Une seule fois. » en difficile. Avant, on sautait la réplique si une consigne jouait encore (voix réelle). now:true ne coupe pas une autre consigne (garde v0.5.4) : elle s'ajoute après.
  if (run.tier === 'difficile') voice('noir_eclair', { now: true });
  drawCyd2();
}
// ================= batterie 3S (CYD 2, coin haut droit) =================
// Mspalocell 12 V 5600 mAh Li-ion 3S : % + tension (courbe de décharge réelle), vidange lente, alerte < 15 %.
let batt = null;
function battInit() {
  const f = DEBUG && q.has('batt') ? Number(q.get('batt')) : null;
  batt = openBattery({ force: Number.isFinite(f) ? f : null });
  battShow(true);
}
function battShow(force) {
  const el = $('#batt'); if (!el || !batt) return;
  const pct = Math.round(batt.pct), v = batt.volts.toFixed(1).replace('.', ',');
  if (!force && el.dataset.pct === String(pct) && el.dataset.v === v) return;
  el.dataset.pct = pct; el.dataset.v = v; el.dataset.level = batt.level;
  el.style.setProperty('--fill', `${Math.max(4, batt.pct)}%`);
  $('#battPct').textContent = `${pct} %`; $('#battV').textContent = `${v} V`;
  el.setAttribute('aria-label', `Batterie ${pct} %, ${v} volts${batt.low ? ', faible' : ''}`);
  el.classList.toggle('low', batt.low);
}
function battTick(now) {
  if (!batt) return;
  const dt = Math.min(1, (now - (battTick.t || now)) / 1000); battTick.t = now;
  if (!$('#app').hidden) batt.tick(dt, g.running);
  if (!$('#app').hidden && batt.takeWarning()) { sfx.lowBatt(); battTick.warnings = (battTick.warnings || 0) + 1; }
  if (now - (battTick.s || 0) > 500) { battTick.s = now; battShow(); }
}

// ================= boucle =================
let eye = null;
const spkEl = document.getElementById('face-mallette');
function loop(now) {
  requestAnimationFrame(loop);
  if (g.ended && !g.endShown && now - g.endT > g.endDelay + 250) showEnd();
  battTick(now);
  // CYD 2 : le labyrinthe (étapes 5 et 9) pulse à ~30 i/s ; hors labyrinthe le n° est en HTML, pas d'animation ECG
  if (now - (loop.cydT || 0) > 32 && g.phase === 'play' && (g.step === 5 || g.step === 9) && !$('#app').hidden) { loop.cydT = now; drawCyd2(); }
  const vl = voiceLevel(); if (vl !== loop.vl) { loop.vl = vl; spkEl.style.setProperty('--vl', vl.toFixed(3)); } // haut-parleurs du couvercle
  if (eye) { eye.setVoice(vl); eye.lookAt(Math.sin(now / 2300) * 0.5, Math.sin(now / 3100) * 0.35); }
  if (g.running) {
    const dt = (now - g.lastTick) / 1000; g.lastTick = now;
    g.remaining -= dt * g.rate;
    showTime(g.remaining);
    const sec = Math.ceil(g.remaining);
    if (sec !== g.lastSec) {
      g.lastSec = sec;
      if (sec > 0) sfx.tick(sec <= 10 || g.hesitating);
      if (g.hesitating) sfx.joy();
      if (sec <= 30 && !g.said30) { g.said30 = true; sfx.alarm(); voice('outcome_trente', { now: true }); }
      if (sec <= 10 && !g.said10) { g.said10 = true; voice('outcome_dix', { now: true }); }
    }
    if (g.remaining <= 0) { showTime(0); endGame(false); return; }
    // indice 1 automatique après 45 s sans progrès sur l'étape (gratuit)
    if (g.hint === 0 && g.step !== 3 && now - g.progressT > AUTO_HINT_MS) giveHint(1, true);
    // hésitation : 15 s sans geste → le temps accélère jusqu'au prochain geste
    // v0.5.2.1 (QA) : jamais pendant une voix (consigne longue) ; les 15 s comptent depuis la fin de la voix
    if (isSpeaking() || vqBusy || vqItems.length) g.quietAt = now;
    if (!g.hesitating && now - Math.max(g.lastInput, g.quietAt || 0) > 15000) { g.hesitating = true; g.rate = 1.6; document.body.classList.add('hesitate'); voice('taunt_hesite', { now: true }); }
    // v0.5.3 : étape 5 difficile, échange de mur 8 s après la fin de la consigne ; étape 9, « Je coupe la lumière. » après la consigne
    { const quiet = !(isSpeaking() || vqBusy || vqItems.length);
      if (g.step === 5 && run.swap5 && !g.swapDone) { if (quiet && !g.q5At) g.q5At = now; if (g.q5At && now - g.q5At >= MAZE5.swapAfterMs) swapWalls(); }
      if (g.step === 9 && g.noirPending && quiet) { g.noirPending = false; sfx.glitch(); voice('noir_coupe'); } }
    // sabotage du joystick (étape 9) : fenêtres de 5,5 s, axes inversés, œil rouge
    if (g.step === 9) {
      if (!g.sabotage && now > g.sabT && !(isSpeaking() || vqBusy || vqItems.length)) startSabotage();   // v0.5.3 : jamais pendant la consigne
      else if (g.sabotage && now > g.sabEnd) endSabotage();
    }
    if (!g.lieUntil && eye && !g.ended) eye.setMood(g.remaining <= 30 ? 'angry' : 'watching');
    setMusicIntensity(Math.pow(Math.min(1, Math.max(0, 1 - g.remaining / TIME_S)), 1.8));
    // v0.5.1 étape 10 : la barrette 1 est vide → −8 s, une erreur, elle se recharge
    if (g.step === 10 && g.pclock?.t0 && now - g.pclock.t0 >= g.pclock.total) {
      g.pclock.t0 = now; g.pclock.expired++;
      bad(PATCH_CLOCK.PENALTY_S, null); setStrip('Trop lent', `−${PATCH_CLOCK.PENALTY_S} s · la barrette 1 se recharge`, 'ko', 2200);
    }
    // v0.5.2 : étape 7 moyen, une seule clé tournée depuis plus d'1 s = pas ensemble
    if (g.step === 7 && g.k7?.phase === 'go' && run.v.keys === 'ensemble' && g.keysTurned.length === 1 && g.k7.first && now - g.k7.first > KEYS7.windowMs) keysFail('ensemble');
    // Simon : trop lent entre deux touchers (ou pour le premier) = faux, on rejoue le tour
    const S = g.simon;
    if (g.step === 3 && S) {
      if (simonWatchdogDue(S, now)) {
        // filet pour un minuteur perdu ou étranglé seulement (onglet en arrière-plan) ; 600 ms de marge, pas 80 : un à-coup de 100 ms ne doit jamais le déclencher
        simonTrace('watchdog', { gen: S.gen, ph: S.phase, plays: S.plays }); S.wd = (S.wd || 0) + 1;
        simonEndPlay(S, S.gen);
      }
      if (S.phase === 'input' && now > S.deadline) { S.timeouts++; simonFail(null); }
    }
  }
  // 5 barrettes WS2812B (40 LED). Étape 3 : Simon à chaque image (K2000 à 36 ms) ; sinon ~12 i/s.
  const simonNow = g.phase === 'play' && g.step === 3;
  if (simonNow || now - (loop.t || 0) > 80) {
    const slow = now - (loop.t || 0) > 80; if (slow) loop.t = now;
    const N = SIMON.STICKS * SIMON.LEDS, H = SIMON.LEDS / 2;
    let leds;
    if (simonNow) leds = simonLeds(now);
    // étape 2 : 10 moitiés de 4 LED (bar[0] = moitié gauche de la barrette 1)
    else if (g.phase === 'play' && g.step === 2) {   // v0.5.2 difficile : noir 5 s après la consigne (Réécouter rallume, −5 s)
      const dark = run.tier === 'difficile' && g.barT0 && now - g.barT0 > TRAP_BARS.darkMs;
      leds = Array.from({ length: N }, (_, i) => (dark ? null : [LED[run.bar[Math.floor(i / H)]], 1]));
    }
    else if (g.phase === 'play' && g.step === 7 && g.k7?.phase === 'go') leds = Array(N).fill([LED.vert, 1]);   // v0.5.2 : le vrai signal
    else if (g.phase === 'play' && (g.step === 4 || g.step === 10)) leds = patchLeds(now);
    else if (g.phase === 'play' && g.step === 8 && run.tier === 'moyen') leds = cryptexLeds(now);
    else if (g.phase === 'play') { const done = Math.round((g.idx - 1) / NSTEPS * N); leds = Array.from({ length: N }, (_, i) => (i < done ? [LED.cyan, 0.45] : i === done && Math.floor(now / 300) % 2 ? [LED.ambre, 1] : null)); }
    else if (g.phase === 'win') { const a = Math.floor(((Math.sin(now / 500) + 1) / 2) * N); leds = Array.from({ length: N }, (_, i) => (i <= a ? [LED.cyan, 0.8] : null)); }
    else if (g.phase === 'boom') leds = Array.from({ length: N }, () => (Math.floor(now / 90) % 2 ? [LED.rouge, 1] : null));
    else { const k = Math.floor(now / 900) % SIMON.STICKS; leds = Array(N).fill(null); scannerFrame(now % 900, { step: 900 / 16 }).forEach((v, i) => { if (v) leds[k * SIMON.LEDS + i] = ['#3d8bff', v / 255]; }); }
    // mensonge : grésillement rouge, jamais pendant Simon (la série ne ment pas)
    if (g.shake) {   // v0.5.2 : pendant le tremblement SG90, barrettes à 30 % max (pas de DEL vives), et aucune voix
      leds = leds.map((c) => (c ? [c[0], Math.min(c[1], SERVO_SHAKE.ledMax)] : c));
      g.shake.ledMax = Math.max(g.shake.ledMax, ...leds.map((c) => (c ? c[1] : 0)));
      if (isSpeaking()) g.shake.speaking = true;
    }
    g.lastLeds = leds;   // image voulue (avant le grésillement du mensonge), lue par ?debug=1
    if (!simonNow && !g.shake && performance.now() < g.lieUntil) leds = leds.map((c) => (Math.random() < 0.35 ? [LED.rouge, 1] : c));
    setSticks(leds);
    if (slow && face === 'mallette') { drawCyd2(); drawCydBig(); }
  }
}

// ================= démarrage =================
function bootDone() {
  const el = document.getElementById('boot'), b = window.__boot;
  if (b) { b.ready = true; b.code = 1; b.asset = 1; b.paint(); }
  if (!el || el.hidden) return;
  el.classList.add('gone'); setTimeout(() => { el.hidden = true; }, 380);
}
function runBoot(onReady) {
  const b = window.__boot || { paint() {}, problem() {} };
  b.ready = true; b.code = 1; b.paint();
  const $id = (id) => document.getElementById(id);
  let finished = false;
  const finish = () => { if (finished) return; finished = true; clearTimeout(slow); bootDone(); onReady(); };
  const start = () => {
    $id('bootErr').hidden = true; $id('bootActions').hidden = true; $id('bootSub').textContent = 'musique et voix';
    preloadAll((f, done, n) => { b.asset = f; b.paint(); $id('bootSub').textContent = `musique, voix et polices · ${done}/${n}`; })
      .then(({ failed }) => {
        if (finished) return;
        if (!failed.length) { finish(); return; }
        b.problem(`${failed.length} fichier(s) n’ont pas pu être chargés. Tu peux réessayer, ou jouer sans.`, true);
      });
  };
  $id('bootRetry').onclick = () => { b.asset = 0; start(); };
  $id('bootSkip').onclick = finish;
  const slow = setTimeout(() => { if (!finished && $id('bootActions').hidden) { $id('bootSkip').textContent = 'Ouvrir sans attendre'; b.problem('Réseau lent : le chargement continue.', true); $id('bootRetry').hidden = true; } }, 8000);
  start();
}
// indicateur « ↓ COMMANDES » : seulement si la page déborde (écrans très courts) et tant qu'on n'est pas en bas
function initScrollPill() {
  const pill = $('#scrollPill'), se = document.scrollingElement || document.documentElement;
  const check = () => {
    const over = se.scrollHeight > se.clientHeight + 8;
    const atEnd = se.scrollTop + se.clientHeight >= se.scrollHeight - 24;
    const hide = $('#app').hidden || !over || atEnd;
    if (pill.hidden !== hide) pill.hidden = hide; // n'écrire que si ça change (sinon boucle avec le MutationObserver)
  };
  pill.addEventListener('click', () => scrollBy({ top: se.clientHeight * 0.7, behavior: 'smooth' }));
  addEventListener('scroll', check, { passive: true }); addEventListener('resize', check);
  new ResizeObserver(check).observe(document.body);
  new MutationObserver(check).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  check();
}
function initFullscreen() {
  const ok = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled), btn = $('#btnFs');
  if (!ok) return;
  btn.hidden = false;
  const active = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  btn.addEventListener('click', async () => {
    try { if (active()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document); else await (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen).call(document.documentElement); } catch { /* refusé */ }
  });
  document.addEventListener('fullscreenchange', () => btn.setAttribute('aria-pressed', String(active())));
}
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const hadController = !!navigator.serviceWorker.controller;
  const go = async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
      reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) w.postMessage('SKIP_WAITING'); }); });
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadController || reloaded || g.running) return; reloaded = true; location.reload(); });
    } catch { /* hors ligne non disponible */ }
  };
  if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
}

function init() {
  $('#ver').textContent = VERSION;
  if (DEBUG && SEED_Q != null) { $('#seedTag').hidden = false; $('#seedTag').textContent = ` · graine ${SEED_Q}`; }
  resetState();
  battInit();
  if (DEBUG && q.get('voix') === 'rapide') setVoiceFast(true);
  loadManifest().then(showObjective);
  setCueHook(onCue);   // v0.5.1 : barrettes qui accompagnent le cryptex
  // secours silencieux : sous-titre seulement si la synthèse vocale manque (ou son coupé)
  setCaptionHandler((text, lie) => { const c = $('#caption'); c.textContent = text; c.classList.toggle('show', !!text); c.classList.toggle('lie', !!lie); });
  eye = createEye($('#eye'), { config: deepMerge(EYE, { radiusOfMin: 0.3, center: { x: 0.5, y: 0.5 } }), reducedMotion: reduced });
  eye.start();
  wire(); initFullscreen(); initScrollPill();
  new ResizeObserver(() => { fitPlayfield(); drawCables(true); drawCyd2(); }).observe($('#face-mallette'));
  new ResizeObserver(fitPlayfield).observe($('.hud'));
  addEventListener('resize', () => { fitPlayfield(); drawCables(true); drawCyd2(); });
  showTime(TIME_S); showProb();
  requestAnimationFrame(loop);
  runBoot(() => { $('#btnStart').disabled = false; $('#btnStart').focus({ preventScroll: true }); registerSW(); });
  if (DEBUG) {
    window.__entiteDebug = {
      version: VERSION,
      get run() { return run; }, get state() { return g; }, get face() { return face; },
      voiceLog, voiceStats, musicStats, ttsAvailable,
      mazeGeom: () => g.mazeGeom, cutLog: () => (g.cutLog || []).slice(), darkInfo: () => ({ flashes: g.flashes, flashUntil: g.flashUntil || 0, flashLog: (g.flashLog || []).slice(), sabMs: DARK9[run.tier]?.sabMs }), swapDone: () => !!g.swapDone, swapNow() { swapWalls(); }, DARK9, MAZE5, KEYPAD_LOCK_MS,
      simonDog: () => { const S = g.simon; if (!S?.tm) return null; const end = S.t0 + S.len * (beatMs(S.tm) + S.tm.gap); return { margin: SIMON_WATCHDOG_MS, at150: simonWatchdogDue({ ...S, phase: 'play' }, end + 150), at300: simonWatchdogDue({ ...S, phase: 'play' }, end + 300), atMargin: simonWatchdogDue({ ...S, phase: 'play' }, end + SIMON_WATCHDOG_MS + 20), taunted: !!S.taunted, endAgain: simonEndPlay(S, S.gen), phase: S.phase }; },
      cutGuard: () => {
        const n0 = (g.cutLog || []).length;
        const held = { ids: ['obj_mot_melange'], clue: true, lie: false, resolve() {}, requeued: false };
        const saveCur = vqCur, saveBusy = vqBusy;
        vqCur = held; vqBusy = true;
        voice(['taunt_cetait', 'taunt_depeche'], { lie: true, now: true });
        const cuts = (g.cutLog || []).slice(n0);
        const heldOk = vqCur === held;
        const q = vqItems.filter((x) => x.ids && x.ids[0] === 'taunt_cetait');
        q.forEach((x) => x.resolve(false));
        for (let i = vqItems.length - 1; i >= 0; i--) if (q.includes(vqItems[i])) vqItems.splice(i, 1);
        vqCur = saveCur; vqBusy = saveBusy;
        return { ok: cuts.length === 0 && heldOk && q.length === 1, cuts, held: heldOk, queued: q.length };
      },
      skipTo(n) { if (q.get('debug') !== '1' && q.get('debug') !== '') return false; if (!g.running) return false; g.pressure.forEach(clearTimeout); g.pressure = []; clearVoice(); g.idx = run.pos[n] ?? g.idx; nextStep(n); return true; },
      cablesHome, get patchReady() { return !!g.patchReady; }, straightCables() { straightCables(); },
      lockInfo: () => ({ until: g.codeLockUntil || 0, left: Math.max(0, (g.codeLockUntil || 0) - performance.now()), n: g.lockLog || 0, blockedPresses: g.lockedPresses || 0 }),
      forceSabotage(on) { if (on) startSabotage(); else endSabotage(); },
      idle(ms) { g.lastInput = performance.now() - ms; g.quietAt = performance.now() - ms; },
      turn(i, s) { turn(i, s); }, pushEnc(i) { pushEnc(i); }, press(k) { press(k); }, stick(d) { stick(d); },
      audio: () => audioGraph(), DUCK, setVolume, getVolume, speak: (ids) => voice(ids, { now: true }),
      battery: () => ({ warnings: battTick.warnings || 0, pct: +batt.pct.toFixed(2), volts: +batt.volts.toFixed(2), level: batt.level, low: batt.low, why: batt.why, pack: PACK.name }), setBattery(p) { batt.set(p); battShow(true); }, battDip(k) { batt.dip(k); battShow(true); },
      sigDiff, lastSig, hint(l) { giveHint(l ?? g.hint + 1); }, ageStep(ms) { g.progressT -= ms; }, objective: () => ({ label: $('#objLabel').textContent, text: $('#objText').textContent, kind: $('#objective').className }),
      active: () => { const k = hintStep(); return k == null ? [] : MODULES[k].filter((sel) => $(sel)?.classList.contains('active-mod')); }, showTuto() { showTuto(null); },
      goto(n) { if (g.phase === 'play') { g.idx = run.pos[n] ?? g.idx; nextStep(n); } },
      patchClock: () => (g.pclock ? { total: g.pclock.total, left: Math.round(patchClockLeft()), started: !!g.pclock.t0, expired: g.pclock.expired } : null),
      agePatchClock(ms) { if (g.pclock?.t0) g.pclock.t0 -= ms; },
      shakeLog: () => g.shakeLog.slice(), get shaking() { return !!g.shake; }, ageBars(ms) { if (g.barT0) g.barT0 -= ms; }, barsStarted: () => !!g.barT0,
      k7: () => (g.k7 ? { ...g.k7, fails: g.k7.fails.slice() } : null), keyIn: () => g.keyIn.slice(), joyPress() { joyPress(); }, SERVO_SHAKE, KEYS7, TRAP_BARS, accLog: () => g.accLog.slice(), stickColors: () => (g.lastLeds ? Array.from({ length: SIMON.STICKS }, (_, k) => { const seg = g.lastLeds.slice(k * SIMON.LEDS, (k + 1) * SIMON.LEDS).filter(Boolean); return seg.length ? { col: seg[0][0], n: seg.length } : null; }) : null),
      clearVoice, SIMON, STICK_COLORS, simonTiming, simonTouch(s) { simonTouch(s); }, get simon() { return g.simon; },
      simonSpeed: SIMON_SPEED, cydBig: () => cydBigState(), jingle: () => ({ ...jingleStats }),
      cables: () => cableGeom.map((c) => ({ ...c })), mazeGrid: () => g.mazeGridCss, get drag() { return drag; }, RING, DETENTS,
    };
  }
}
init();
