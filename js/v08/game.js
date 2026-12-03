// Entité v0.8 — the full game: the 12 v0.8 épreuves chained, one shared clock, built on the v0.7.5 game rules:
//  · ARM first (blue cover, then the lever) starts the clock; TRANSMIT is for the very end (before the last épreuve it is
//    a trap: −8 s, like v0.7). The last épreuve (Final Handshake) contains the real TRANSMIT pull.
//  · ONE clock for the whole run (TIME_S, same 8 min as v0.7.5); every épreuve's penalties come off that clock.
//  · Hints as in v0.7.5: level 1 = where to look (free, automatic after 45 s with no progress), level 2 = the rule (−15 s),
//    level 3 = a piece of the answer (−30 s). One ladder per épreuve.
//  · End screen as in v0.7.5: real time since ARM, hints (+ penalty, per level), errors (+ penalty), step reached, seed.
// All player text: strings/en.json. Logic + exhaustive solvers: ep-*.js. Views: views.js (shared with the sandbox).
import { loadStrings, loadEnVoices, t, h, G, audio, say, wait, stopSpeech, speechToken, eyeSvg, speaker, fmt, sfx, setMsg, announce, mood, shake } from './core.js';
import { EPS, VIEWS } from './views.js';
import { fitLandscape } from './fit.js';

export const VERSION = '0.8.0';
export const TIME_S = 480;                                   // v0.7.5 game.js TIME_S (8 min)
export const HINT_COST = { 1: 0, 2: 15, 3: 30 }, AUTO_HINT_MS = 45000, TX_TRAP_S = 8, RETRY_S = 10;
// approved round-3 order (Pascal: "Oui, échange Safecracker et Simon")
export const ORDER = ['codebreaker', 'nextinline', 'jacklogic', 'wordlock', 'barflip', 'safecracker', 'simon', 'gaze', 'clocklock', 'lastcut', 'handshake'];  // 11 trials; Liar kept in code, out of the default order (Pascal 2 Dec 19:55)
export const NSTEPS = ORDER.length;

const q = new URLSearchParams(location.search);
const DEBUG = q.get('debug') === '1';
const R = {   // run state
  seed: 0, idx: -1, phase: 'intro', armT: 0, endT: 0, result: null, retry: 0,
  hint: 0, hintsUsed: 0, hintLv: { 1: 0, 2: 0, 3: 0 }, hintPen: 0, progressT: 0, txTraps: 0, coverArm: false, coverTx: false,
};
const newSeed = () => (q.has('seed') ? Math.max(0, parseInt(q.get('seed'), 10) || 0) : Math.floor(Math.random() * 1e6));
const col = (c) => t('colour.' + c);

// ---------- level-3 hints: one piece of the answer (never the whole answer when there is more than one piece) ----------
const PIECE = {
  codebreaker: (p) => ({ d: p.answer[0] }),
  liar: (p) => ({ s: t(p.liar === 'L' ? 'game.leftVoice' : 'game.rightVoice') }),
  nextinline: (p) => ({ c: col(p.answer.colour) }),
  jacklogic: (p) => ({ c: col(EPS.jacklogic.COLOURS[p.answer[0]]) }),
  wordlock: (p) => ({ l: p.answer[0].toUpperCase() }),
  barflip: (p) => { const j = p.answer.findIndex((x) => x > 0); return { j: j + 1, n: p.answer[j] }; },
  safecracker: (p) => ({ n: p.target[0] + 1 }),
  simon: (p) => ({ j: EPS.simon.expected(p.rounds[0])[0] + 1 }),
  gaze: (p) => ({ d: p.answer[0] }),
  clocklock: (p) => ({ n: p.answer }),
  lastcut: (p) => ({ j: p.answer.jack + 1 }),
  handshake: (p) => ({ a: t('handshake.short.' + p.answer[0]) }),
};
export function hintText(ep, p, level) { return t(`hint.${ep}.${level}`, level === 3 ? PIECE[ep](p) : {}); }

// ---------- shell ----------
function header() {
  const ep = ORDER[R.idx];
  return h('header', { class: 'top' },
    h('span', { class: 'tag', id: 'stepTag' }, R.idx < 0 ? t('game.armTag') : t('game.step', { n: R.idx + 1, of: NSTEPS })),
    h('h1', {}, R.idx < 0 ? t('game.title') : t(ep + '.title')),
    DEBUG ? h('span', { class: 'seed' }, t('app.seed', { seed: R.seed })) : null,
    DEBUG && R.idx >= 0 ? h('p', { class: 'dbg', id: 'dbg' }, t('app.debugAnswer', { a: VIEWS[ep].answerText(G.p) })) : null,
    h('span', { class: 'tm1637', id: 'tm', role: 'timer', 'aria-label': t('app.timer') }, fmt(R.armT ? timeLeft() : TIME_S)));
}
const timeLeft = () => (G.deadline - performance.now()) / 1000;
function lid(screen, voiceText) {
  return h('section', { class: 'lid', 'aria-label': t('app.lid') }, speaker('L'),
    h('div', { class: 'screens' }, h('div', { class: 'cyd1' }, eyeSvg(), h('p', { class: 'voice', id: 'voiceLine' }, voiceText)),
      h('div', { class: 'cyd2', 'aria-label': t('app.cyd2') }, screen)), speaker('R'));
}
function lever(kind) {   // v0.7 covered lever: 1st tap lifts the cover, 2nd flips the lever
  const b = h('button', { class: `glever ${kind}`, type: 'button', id: kind === 'arm' ? 'gtArm' : 'gtTx', 'aria-label': t(`game.${kind}Aria`) },
    h('span', { class: 'cover', 'aria-hidden': 'true' }), h('b', {}, kind === 'arm' ? 'ARM' : 'TRANSMIT'));
  b.addEventListener('click', () => (kind === 'arm' ? armTap(b) : txTap(b)));
  return b;
}
function actions() {
  const last = R.idx === NSTEPS - 1;
  return h('nav', { class: 'actions', 'aria-label': t('app.actions') },
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', type: 'button', id: 'btnHint', onclick: () => { audio(); giveHint(R.hint + 1); } }, hintLabel()),
      h('button', { class: 'btn ghost', type: 'button', id: 'btnReplay', 'aria-label': t('app.replayAria'), onclick: () => { audio(); if (G.done) return; if (G.view.replay) G.view.replay(); else playIntro(); } }, t('app.replay')),
      last ? null : lever('tx')));
}
function hintLabel() {
  const next = R.hint + 1;
  if (next > 3) return t('game.hintNone');
  return HINT_COST[next] ? t('game.hintCost', { n: next, s: HINT_COST[next] }) : t('game.hintFree', { n: next });
}
function paintHint() { const b = document.getElementById('btnHint'); if (b) { b.textContent = hintLabel(); b.disabled = R.hint >= 3; } }

async function playIntro() {
  stopSpeech(); const my = speechToken();
  for (const line of G.view.intro(G.p)) {
    if (my !== speechToken() || G.done) return;
    if (line.act) { line.act(); await wait(line.pause || 0); continue; }
    await say(line.text, line.side || null, line.b || line.side || null);
  }
}

// ---------- step 0: ARM ----------
function renderArm() {
  R.phase = 'arm'; R.idx = -1;
  const app = document.getElementById('app'); app.replaceChildren();
  document.title = t('game.title');
  app.append(header(), h('div', { class: 'case ep-arm' },
    lid(h('div', {}, h('p', { class: 'panel-label' }, t('game.armPanel')), h('p', {}, t('game.armScreen', { m: TIME_S / 60, n: NSTEPS }))), t('game.armVoice')),
    h('section', { class: 'rulebox', 'aria-label': t('app.rules') }, h('p', { class: 'rule' }, t('game.armRule'))),
    h('section', { class: 'base', 'aria-label': t('app.base') }, h('div', { class: 'levers' }, lever('arm')), h('p', { class: 'msg', id: 'msg' }, ''))));
  fitLandscape();
  say(t('game.armVoice'));
}
function armTap(b) {
  audio();
  if (R.phase !== 'arm') return;
  if (!R.coverArm) { R.coverArm = true; b.classList.add('open'); sfx.key(); setMsg(t('game.coverUp')); return; }
  b.classList.add('on'); sfx.good();
  R.armT = performance.now(); G.deadline = R.armT + TIME_S * 1000; R.phase = 'play';
  G.mistakes = 0; G.errPen = 0;
  tick();
  stopSpeech(); playClip('voix/depart.mp3', t('game.depart'));   // v0.7 French "départ" voice line (kept, no new recording)
  setTimeout(() => showPuzzle(0), 900);
}
function txTap(b) {
  audio();
  if (R.phase !== 'play' || G.done) return;
  if (!R.coverTx) { R.coverTx = true; b.classList.add('open'); sfx.key(); return; }
  // v0.7 rule: TRANSMIT before the last épreuve is the Entity's shortcut trap: −8 s, one error, the lever snaps back
  R.txTraps++; G.mistakes++; G.errPen += TX_TRAP_S; G.deadline -= TX_TRAP_S * 1000; sfx.bad(); mood('angry'); setTimeout(() => mood('calm'), 1500);
  b.classList.add('snap'); setTimeout(() => b.classList.remove('snap', 'open'), 450); R.coverTx = false;
  const m = t('game.txTrap', { s: TX_TRAP_S }); setMsg(m, 'bad'); announce(m); shake(b);
}

function playClip(src, fallback) {
  try { const a = new Audio(src); a.play().catch(() => say(fallback)); } catch { say(fallback); }
}

// ---------- the 12 épreuves ----------
function showPuzzle(i, keepHints = false) {
  const ep = ORDER[i], V = VIEWS[ep];
  R.idx = i; R.phase = 'play'; R.coverTx = false;
  if (!keepHints) { R.hint = 0; R.retry = 0; }
  R.progressT = performance.now();
  // same run seed for all 12 (each épreuve salts its own generator); a retry after a lost épreuve gets a fresh puzzle
  const p = EPS[ep].generate(R.seed + R.retry * 100003);
  Object.assign(G, { ep, seed: R.seed, debug: DEBUG, view: V, p, done: false, cleanups: [], bay: null });
  document.title = `${t(ep + '.title')} — ${t('game.title')}`;
  const app = document.getElementById('app'); app.replaceChildren();
  const scr = V.screen(p);                                   // screen first: some views' controls use what it built (Word Lock)
  const ctl = [V.controls(p)].flat(Infinity);
  const info = ctl.filter((n) => n.classList?.contains('rule') || n.classList?.contains('hp'));
  app.append(header(), h('div', { class: 'case ep-' + ep },
    lid(scr, t(ep + '.voice')),
    h('section', { class: 'rulebox', 'aria-label': t('app.rules') }, info),
    h('section', { class: 'base', 'aria-label': t('app.base') }, ctl.filter((n) => !info.includes(n)), h('p', { class: 'msg', id: 'msg' }, '')),
    actions()));
  paintHint(); fitLandscape();
  V.onStart?.(p); playIntro();
}
function onFinish(win) {
  if (R.phase !== 'play') return;
  if (timeLeft() <= 0) return endGame(false);
  if (!win) {   // an épreuve can be lost (Safecracker out of listens): −10 s and a fresh puzzle of the same épreuve
    G.mistakes++; G.errPen += RETRY_S; G.deadline -= RETRY_S * 1000; sfx.bad();
    setMsg(t('game.retry', { s: RETRY_S }), 'bad'); announce(t('game.retry', { s: RETRY_S }));
    R.retry++; R.phase = 'between'; setTimeout(() => { R.phase = 'play'; showPuzzle(R.idx, true); }, 1400);
    return;
  }
  sfx.good(); mood('pleased');
  const m = t('game.stepDone', { n: R.idx + 1, of: NSTEPS }); setMsg(m, 'good'); announce(m);
  if (R.idx === NSTEPS - 1) return endGame(true);
  R.phase = 'between'; setTimeout(() => { if (R.phase === 'between') showPuzzle(R.idx + 1); }, 1100);
}

// ---------- hints ----------
function giveHint(level, auto = false) {
  if (R.phase !== 'play' || G.done || level > 3 || level <= R.hint) return;
  const ep = ORDER[R.idx]; R.hint = level; R.hintsUsed++; R.hintLv[level]++;
  const cost = HINT_COST[level]; R.hintPen += cost; if (cost) G.deadline -= cost * 1000;
  const txt = hintText(ep, G.p, level);
  setMsg(`${auto ? t('game.hintAuto') : t('game.hintN', { n: level, s: cost })} ${txt}`, 'hint'); announce(txt);
  stopSpeech(); say(txt);
  R.progressT = performance.now(); paintHint();
}

// ---------- clock ----------
function tick() {
  if (R.phase === 'end') return;
  const left = timeLeft(), el = document.getElementById('tm');
  if (el) { el.textContent = fmt(left); el.classList.toggle('blink', left <= 30); }
  if (left <= 0) return endGame(false);
  if (R.phase === 'play' && !G.done && R.hint === 0 && performance.now() - R.progressT > AUTO_HINT_MS) giveHint(1, true);
  G.raf = requestAnimationFrame(tick);
}

// ---------- end screen (v0.7.5 rows) ----------
function endGame(win) {
  if (R.phase === 'end') return;
  R.phase = 'end'; R.result = win ? 'win' : 'boom'; R.endT = performance.now();
  if (!G.done) { G.done = true; stopSpeech(); for (const fn of G.cleanups.splice(0)) { try { fn(); } catch {} } }
  cancelAnimationFrame(G.raf);
  mood(win ? 'pleased' : 'angry'); (win ? sfx.good : sfx.bad)();
  const used = Math.max(0, (R.endT - R.armT) / 1000), mm = Math.floor(used / 60), ss = Math.floor(used % 60);
  const step = win ? NSTEPS : R.idx + 1;   // the step the player was on (0 = still at ARM)
  const rows = [
    ['time', t('game.endTime'), `${mm}:${String(ss).padStart(2, '0')}`],
    ['hints', t('game.endHints'), R.hintPen ? t('game.endHintsVal', { n: R.hintsUsed, s: R.hintPen }) : String(R.hintsUsed), R.hintsUsed ? t('game.endHintsLv', { a: R.hintLv[1], b: R.hintLv[2], c: R.hintLv[3] }) : ''],
    ['errors', t('game.endErrors'), G.errPen ? t('game.endErrorsVal', { n: G.mistakes, s: G.errPen }) : String(G.mistakes)],
    ['step', t('game.endStep'), `${step}/${NSTEPS}`],
    ['seed', t('game.endSeed'), String(R.seed)],
  ];
  R.endStats = { win, timeS: Math.round(used), hints: R.hintsUsed, hintPen: R.hintPen, hintLv: { ...R.hintLv }, errors: G.mistakes, errPen: G.errPen, step, seed: R.seed, txTraps: R.txTraps };
  const card = h('div', { class: 'card end ' + (win ? 'win' : 'lose'), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'end-h' },
    h('p', { class: 'panel-label' }, t(win ? 'game.endWinKicker' : 'game.endBoomKicker')),
    h('h2', { id: 'end-h' }, t(win ? 'game.endWinTitle' : 'game.endBoomTitle')),
    h('dl', { class: 'end-stats', id: 'endStats' }, rows.map(([k, dt, dd, note]) => h('div', { class: 'end-row', 'data-k': k }, h('dt', {}, dt), h('dd', {}, dd, note ? h('small', {}, note) : null)))),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', id: 'btnAgain', onclick: () => { document.getElementById('end')?.remove(); startRun(); } }, t('game.again'))));
  setTimeout(() => { document.body.append(h('div', { class: 'overlay', id: 'end' }, card)); document.getElementById('btnAgain').focus(); announce(card.textContent); }, win ? 1200 : 900);
  say(t(win ? 'game.outcomeWin' : 'game.outcomeBoom'));
}

// ---------- start ----------
function startRun() {
  Object.assign(R, { seed: newSeed(), idx: -1, phase: 'arm', armT: 0, endT: 0, result: null, retry: 0, hint: 0, hintsUsed: 0, hintLv: { 1: 0, 2: 0, 3: 0 }, hintPen: 0, txTraps: 0, coverArm: false, coverTx: false });
  G.deadline = 0; G.mistakes = 0; G.errPen = 0; G.done = true;
  renderArm();
}
function renderIntro() {
  const app = document.getElementById('app'); app.replaceChildren();
  app.append(h('header', { class: 'top' }, h('span', { class: 'tag' }, 'v' + VERSION), h('h1', {}, t('game.title'))),
    h('div', { class: 'intro' },
      h('div', { class: 'cyd1 big' }, eyeSvg()),
      h('p', { class: 'lead' }, t('game.lead', { n: NSTEPS, m: TIME_S / 60 })),
      h('ul', { class: 'intro-list' }, ['game.how1', 'game.how2', 'game.how3', 'game.how4'].map((k) => h('li', {}, t(k, { a: HINT_COST[2], b: HINT_COST[3] })))),
      h('p', { class: 'hp' }, t('app.headphones')),
      h('button', { class: 'btn primary', type: 'button', id: 'btnStart', onclick: () => { audio(); startRun(); } }, t('game.start'))));
}
async function main() {
  await loadStrings(); await loadEnVoices();
  G.campaign = onFinish;
  renderIntro();
  // QA hook (read-only use + skipTo for tests)
  window.__entite08 = { G, R, ORDER, VERSION, TIME_S, hintText, skipTo: (i) => { if (R.phase === 'play' || R.phase === 'between') { G.done = true; stopSpeech(); for (const fn of G.cleanups.splice(0)) { try { fn(); } catch {} } showPuzzle(i); } } };
  registerSW();
}
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const had = !!navigator.serviceWorker.controller; let reloaded = false;
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) w.postMessage('SKIP_WAITING'); }); });
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had || reloaded || R.phase === 'play' || R.phase === 'between') return; reloaded = true; location.reload(); });
}
main();
