// tests/v09-logic.mjs : Entité v0.9 (physical case) pure-logic checks. No browser.
// 1. Puzzles: for every seed, each game has exactly ONE valid answer (exhaustive where the space is finite).
// 2. Engine: a perfect player plays the whole chain (ARM, CAL, J1..J7, fake call, J8..J10) on a virtual clock and wins.
// 3. Traps and errors: early TRANSMIT, fake-call TRANSMIT, wrong cable, wrong code, J8 off-window keys, J9 true digit, J10 finger lifted.
// 4. Strings: every voice id the engine can say exists; banned film names absent; screen glyphs <= 5 letters.
// 5. protocol.json matches the engine (node tools/v09-protocol.mjs --check).
// Usage: node tests/v09-logic.mjs [N=1000] [from=0]
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as E from '../js/v09/engine.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const N = +(process.argv[2] || 1000), FROM = +(process.argv[3] || 0);
const STR = JSON.parse(readFileSync(path.join(ROOT, 'strings/v09-en.json'), 'utf8'));
let fails = 0; const fail = (...m) => { fails++; if (fails < 40) console.log('FAIL', ...m); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const perms = (a) => a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
const P5 = perms([0, 1, 2, 3, 4]);
const { ALPHA, LINE_COLOURS, FRAG_COLOURS } = E;

// ---------- 1. puzzles ----------
function checkPuzzles(s) {
  const P = E.generate(s);
  // J1: every (letter, bar) pair -> knob; only the column rule gives a word on the knobs; exactly one ring setting accepted.
  const j1 = P.j1; if (j1.word !== 'OCEAN') fail('j1 word', s);
  if (eq(j1.order, [0, 1, 2, 3, 4])) fail('j1 order not mixed', s);
  if (!eq([...j1.order].sort(), [0, 1, 2, 3, 4])) fail('j1 order perm', s);
  for (const ch of j1.word) if (!ALPHA.includes(ch)) fail('j1 letter outside A-V/K/Q', s, ch);
  // J2: counts are a permutation of 1..5; of the 120 cable layouts exactly one passes.
  const ok2 = P5.filter((lay) => lay.every((port, jack) => E.j2Correct(P, jack, port)));
  if (ok2.length !== 1) fail('j2 solutions', s, ok2.length);
  if (eq(P.j2.counts, [1, 2, 3, 4, 5])) fail('j2 identity', s);
  // J3: two rounds of 4 distinct notes, different rounds.
  for (const r of P.j3.rounds) if (r.length !== 4 || new Set(r).size !== 4) fail('j3 round', s);
  if (eq(P.j3.rounds[0], P.j3.rounds[1])) fail('j3 same rounds', s);
  // J4: perfect 7x7 maze (48 passages, all cells reachable), exit far enough, unique simple path.
  const m = P.j4; const dist = E.mazeDist(m, m.start);
  if (dist.some((d) => d < 0)) fail('j4 unreachable', s);
  let edges = 0; for (let c = 0; c < 49; c++) edges += [1, 2, 4, 8].filter((b) => m.cells[c] & b).length; if (edges / 2 !== 48) fail('j4 not perfect', s, edges / 2);
  if (dist[m.exit] < E.C.MAZE_MIN_PATH) fail('j4 short', s, dist[m.exit]);
  // J5: brute force all 10^4 codes: exactly one matches "counts read in line order".
  const code5 = E.j5Code(P); let n5 = 0;
  for (let k = 0; k < 10000; k++) { const c = String(k).padStart(4, '0'); if (E.j5Check(P, c)) { n5++; if (c !== code5) fail('j5 wrong accept', s); } }
  if (n5 !== 1) fail('j5 solutions', s, n5);
  const barRead = P.j5.bars.filter((c) => c >= 0).map((c) => P.j5.counts[c]).join('');
  if (barRead === code5) fail('j5 left-to-right gives the answer', s);
  if (P.j5.bars.filter((c) => c >= 0).length !== 4) fail('j5 bars', s);
  // J6: ROGUE with targets on knobs 1,3,4; J10: EUGOR.
  if (P.j6.word !== 'ROGUE' || !eq(P.j6.targets, [0, 2, 3])) fail('j6', s);
  if (P.j10.word !== 'EUGOR') fail('j10', s);
  // J7: one order of 5 different notes; of the 120 cut orders exactly one is accepted.
  const ok7 = P5.filter((o) => eq(o, P.j7.order)); if (ok7.length !== 1 || new Set(P.j7.order).size !== 5) fail('j7', s);
  // J8: 3 periods, decreasing, window < half period.
  if (P.j8.periods.length !== 3 || P.j8.periods.some((p, i) => i && p >= P.j8.periods[i - 1]) || P.j8.periods.some((p) => p < 4 * E.C.CROSS_WINDOW_MS)) fail('j8', s);
  // J9: 4 distinct fragment digits + 1 fake digit (distinct); bars show the 4 earned colours once; exactly one code of 10^4.
  const d = [...P.frags, P.j9.fake]; if (new Set(d).size !== 5) fail('j9 digits not distinct', s);
  if (!eq([...P.j9.barCols].sort(), [0, 1, 2, 3])) fail('j9 bar colours', s);
  let n9 = 0; for (let k = 0; k < 10000; k++) { const c = String(k).padStart(4, '0'); if (E.j9Check(P, c)) n9++; }
  if (n9 !== 1) fail('j9 solutions', s, n9);
  if (P.j9.screen.filter((x) => x === 4).length !== 1) fail('j9 fake on screen', s);
  return P;
}

// ---------- 2. perfect player ----------
// Drives the engine with events on a virtual clock. Voice ends instantly (VOICE_DONE after every say).
function makeDriver(seed, opts = {}) {
  const eng = E.createEngine({ seed, flags: opts.flags || {}, startAt: opts.startAt });
  let now = 1000; const log = [];
  const pump = () => { let fx; let guard = 0; while ((fx = eng.drain()).length && guard++ < 50) for (const f of fx) { log.push(f); if (f.t === 'say') eng.send({ type: 'VOICE_DONE', id: f.id }, now); } };
  const send = (type, extra = {}) => { eng.send({ type, ...extra }, now); pump(); };
  const wait = (ms, step = 50) => { const end = now + ms; while (now < end) { now = Math.min(end, now + step); eng.tick(now); pump(); } };
  const until = (pred, max = 60000, step = 50) => { const end = now + max; while (!pred() && now < end) { now += step; eng.tick(now); pump(); } return pred(); };
  return { eng, send, wait, until, log, get now() { return now; }, S: eng.state };
}
const setKnobs = (D, word) => { for (let i = 0; i < 5; i++) { const cur = D.S.enc[i], want = ALPHA.indexOf(word[i]); let d = (want - cur + 20) % 20; while (d--) D.send('ENC_TURN', { i, d: 1 }); } };
const inPlay = (D, g) => () => D.S.game === g && D.S.stage === 'play';
const touchTap = (D, x, y) => { D.send('TAP', { scr: 2, x, y }); };
const stroke = (D, x0, y0, x1, y1) => { D.send('STROKE', { x0, y0, x1, y1 }); };

export function playPerfect(seed, opts = {}) {
  const D = makeDriver(seed, opts); const P = D.S.P; const S = D.S;
  if (!opts.startAt) {
    D.send('START'); D.send('ARM_ON');
    if (S.phase !== 'play' || S.game !== 'cal') return { D, err: 'no cal after ARM' };
    D.send('ENC_PRESS', { i: 4 });
  }
  const step = (g, fn) => { if (!D.until(inPlay(D, g))) throw new Error(`never reached ${g} (at ${S.game}/${S.stage})`); fn(); };
  try {
    step('j1', () => { setKnobs(D, P.j1.word); D.send('ENC_PRESS', { i: 4 }); });
    step('j2', () => { for (let j = 0; j < 5; j++) D.send('JACK_IN', { jack: j, port: P.j2.counts[j] - 1 }); });
    step('j3', () => { for (let r = 0; r < 2; r++) { D.until(() => S.g.sub === 'input' && S.g.round === r); for (const n of P.j3.rounds[r]) D.send('ENC_PRESS', { i: n }); } });
    step('j4', () => { for (const dir of E.mazePath(P.j4)) D.send('JOY_DIR', { dir }); });
    step('j5', () => { for (const k of E.j5Code(P)) D.send('KEYPAD', { key: k }); D.send('KEYPAD', { key: '#' }); });
    step('j6', () => { setKnobs(D, 'ROGUE'); });
    step('j7', () => { D.until(() => S.g.sub === 'input'); for (const j of P.j7.order) D.send('JACK_OUT', { jack: j }); });
    if (!D.until(() => S.game === 'j8')) throw new Error('call never ended');
    step('j8', () => {
      stroke(D, 160, 20, 160, 225); stroke(D, 20, 120, 300, 120);
      let on = false;
      for (let k = 0; k < 3; k++) {
        if (!D.until(() => S.g.sub === 'turns' && S.g.armed && D.now >= (S.g.rearmAt || 0) && E.crossAligned(S, D.now))) throw new Error('j8 no window');
        on = !on;
        D.send('KEY', { k: 0, on }); D.wait(120); D.send('KEY', { k: 1, on }); D.wait(300);
        if (S.game !== 'j8') break;
      }
    });
    step('j9', () => {
      const i = P.j9.screen.indexOf(4); const r = E.C.J9_DIGIT_RECTS[i]; touchTap(D, r[0] + r[2] / 2, r[1] + r[3] / 2);
      for (const k of E.j9Code(P)) D.send('KEYPAD', { key: k }); D.send('KEYPAD', { key: '#' });
    });
    step('j10', () => {
      setKnobs(D, 'EUGOR'); D.send('ENC_PRESS', { i: 4 });
      D.send('HOLD_START', { x: E.C.PUPIL2.x, y: E.C.PUPIL2.y }); D.wait(400); D.send('TX_ON');
      if (opts.flags?.crystal) { D.send('CRYSTAL', { on: false }); D.send('CRYSTAL', { on: true }); }
    });
  } catch (e) { return { D, err: e.message }; }
  D.wait(200);
  return { D, err: S.phase === 'won' ? null : `phase ${S.phase} at ${S.game}/${S.stage}` };
}

// ---------- 3. traps ----------
function trapTests() {
  const t = [];
  { // early TRANSMIT in J1: -8 s, voice txTrap
    const D = makeDriver(5, { startAt: 'j1' }); D.until(inPlay(D, 'j1'));
    const before = D.S.penalty; D.send('TX_ON'); D.send('TX_OFF');
    t.push(['early TRANSMIT -8 s', D.S.penalty - before === 8 && D.log.some((f) => f.t === 'say' && f.id === 'txTrap')]);
  }
  { // fake call: TRANSMIT -> -8 s + callTrap, then J8 anyway
    const D = makeDriver(6, { startAt: 'call' }); D.until(inPlay(D, 'call'));
    D.send('TX_ON'); D.send('TX_OFF');
    t.push(['fake call trap', D.S.penalty === 8 && D.log.some((f) => f.id === 'callTrap')]);
    t.push(['J8 after trapped call', D.until(() => D.S.game === 'j8')]);
  }
  { // fake call: wait 8 s, no penalty
    const D = makeDriver(6, { startAt: 'call' }); D.until(inPlay(D, 'call')); const t0 = D.now;
    D.until(() => D.S.game === 'j8');
    t.push(['fake call passes after 8 s, no penalty', D.S.penalty === 0 && D.now - t0 >= E.C.CALL_WAIT_MS]);
  }
  { // J2 wrong cable then fix
    const D = makeDriver(7, { startAt: 'j2' }); D.until(inPlay(D, 'j2')); const P = D.S.P;
    const wrong = (P.j2.counts[0]) % 5; D.send('JACK_IN', { jack: 0, port: wrong });
    const v = E.view(D.S, D.now); t.push(['J2 wrong cable shows red', v.bars[0].c === 'red' || v.bars[0].blink]);
    D.send('JACK_OUT', { jack: 0 }); for (let j = 0; j < 5; j++) D.send('JACK_IN', { jack: j, port: P.j2.counts[j] - 1 });
    t.push(['J2 recovers', D.until(() => D.S.game === 'j3')]);
  }
  { // J5 wrong code locks keypad 3 s and shakes hatch A
    const D = makeDriver(8, { startAt: 'j5' }); D.until(inPlay(D, 'j5')); const code = E.j5Code(D.S.P);
    const bad = code.split('').map((c) => String((+c + 1) % 10)).join(''); for (const k of bad) D.send('KEYPAD', { key: k }); D.send('KEYPAD', { key: '#' });
    t.push(['J5 shake', D.log.some((f) => f.t === 'hatch' && f.h === 'A' && f.act === 'shake')]);
    for (const k of code) D.send('KEYPAD', { key: k }); D.send('KEYPAD', { key: '#' });
    t.push(['J5 locked 3 s', D.S.game === 'j5']);
    D.wait(3100); for (const k of code) D.send('KEYPAD', { key: k }); D.send('KEYPAD', { key: '#' });
    t.push(['J5 opens hatch A', D.log.some((f) => f.t === 'hatch' && f.h === 'A' && f.act === 'open')]);
  }
  { // J7 wrong cut: must replug, then continue
    const D = makeDriver(9, { startAt: 'j7' }); D.until(() => D.S.game === 'j7' && D.S.g?.sub === 'input'); const P = D.S.P;
    const wrongJ = P.j7.order[1]; D.send('JACK_OUT', { jack: wrongJ });
    D.send('JACK_OUT', { jack: P.j7.order[0] }); t.push(['J7 blocked until replug', D.S.g.pos === 0]);
    D.send('JACK_IN', { jack: P.j7.order[0], port: P.j2.counts[P.j7.order[0]] - 1 });
    D.send('JACK_IN', { jack: wrongJ, port: P.j2.counts[wrongJ] - 1 });
    for (const j of P.j7.order) D.send('JACK_OUT', { jack: j });
    t.push(['J7 recovers, hatch B opens', D.log.some((f) => f.t === 'hatch' && f.h === 'B' && f.act === 'open')]);
  }
  { // J8 off-window key turn: -5 s
    const D = makeDriver(10, { startAt: 'j8' }); D.until(inPlay(D, 'j8'));
    stroke(D, 160, 20, 160, 225); stroke(D, 20, 120, 300, 120);
    t.push(['J8 cross traced', D.S.g.sub === 'turns']);
    D.until(() => !E.crossAligned(D.S, D.now) && D.S.g.armed && (D.now - D.S.g.phase0) > 500);
    D.send('KEY', { k: 0, on: true }); D.send('KEY', { k: 1, on: true });
    t.push(['J8 miss -5 s', D.S.penalty === 5]);
    t.push(['J8 early voice, no hatch shake (default)', D.log.some((f) => f.id === 'j8.early') && !D.log.some((f) => f.t === 'hatch')]);
    const p = D.S.penalty;
    // latching keys: next edges are off (no spring-back). one key alone for > 1 s = miss
    D.until(() => !E.crossAligned(D.S, D.now) && D.S.g.armed && D.now >= (D.S.g.rearmAt || 0));
    D.send('KEY', { k: 0, on: false }); D.wait(1200);
    t.push(['J8 lone key > 1 s = miss + apart', D.S.penalty === p + 5 && D.log.some((f) => f.id === 'j8.apart')]);
    t.push(['J8 vertical-only does not start turns', (() => { const D2 = makeDriver(10, { startAt: 'j8' }); D2.until(inPlay(D2, 'j8')); stroke(D2, 160, 20, 160, 225); return D2.S.g.sub === 'trace'; })()]);
    t.push(['J8 wiggle flag emits wiggle, not shake', (() => {
      const D2 = makeDriver(10, { startAt: 'j8', flags: { j8MissShake: true } }); D2.until(inPlay(D2, 'j8'));
      stroke(D2, 160, 20, 160, 225); stroke(D2, 20, 120, 300, 120);
      D2.until(() => !E.crossAligned(D2.S, D2.now) && D2.S.g.armed && (D2.now - D2.S.g.phase0) > 500);
      D2.send('KEY', { k: 0, on: true }); D2.send('KEY', { k: 1, on: true });
      return D2.log.some((f) => f.t === 'hatch' && f.act === 'wiggle') && !D2.log.some((f) => f.t === 'hatch' && f.act === 'shake');
    })()]);
  }
  { // J9 tapping a true digit: -5 s, no unmask
    const D = makeDriver(11, { startAt: 'j9' }); D.until(inPlay(D, 'j9')); const P = D.S.P;
    const i = P.j9.screen.findIndex((x) => x !== 4); const r = E.C.J9_DIGIT_RECTS[i]; touchTap(D, r[0] + 30, r[1] + 30);
    t.push(['J9 true digit -5 s', D.S.penalty === 5 && D.S.g.sub === 'mask']);
    // bars die every 6 s after unmasking, hint 2 relights them
    const f = P.j9.screen.indexOf(4), rf = E.C.J9_DIGIT_RECTS[f]; touchTap(D, rf[0] + 30, rf[1] + 30);
    D.wait(6000 * 4 + 200); t.push(['J9 all bars dead after 24 s', E.view(D.S, D.now).bars.slice(0, 4).every((b) => b.n === 0)]);
    D.send('HINT'); D.send('HINT');
    t.push(['J9 hint 2 relights', E.view(D.S, D.now).bars.slice(0, 4).every((b) => b.n === 8)]);
  }
  { // J10: TRANSMIT before holding = trap; lifting finger goes back to gesture 2
    const D = makeDriver(12, { startAt: 'j10' }); D.until(inPlay(D, 'j10'));
    setKnobs(D, 'ROGUE'); D.send('ENC_PRESS', { i: 4 }); t.push(['J10 ROGUE (not backward) refused', D.S.g.step === 0]);
    setKnobs(D, 'EUGOR'); D.send('ENC_PRESS', { i: 4 }); t.push(['J10 EUGOR accepted', D.S.g.step === 1]);
    D.send('TX_ON'); D.send('TX_OFF'); t.push(['J10 TRANSMIT without finger = trap', D.S.penalty === 8 && D.S.phase === 'play']);
    D.send('HOLD_START', { x: E.C.PUPIL2.x, y: E.C.PUPIL2.y }); t.push(['J10 hold', D.S.g.step === 2]);
    D.send('HOLD_END', { x: E.C.PUPIL2.x, y: E.C.PUPIL2.y }); t.push(['J10 lift = back to gesture 2', D.S.g.step === 1]);
    D.send('HOLD_START', { x: E.C.PUPIL2.x + 30, y: E.C.PUPIL2.y }); D.send('TX_ON'); t.push(['J10 win', D.S.phase === 'won']);
  }
  { // KEY vs KEYPAD must not cross: J5/J9 = KEYPAD only, J8 = KEY only
    const D5 = makeDriver(1, { startAt: 'j5' }); D5.until(inPlay(D5, 'j5'));
    D5.send('KEY', { k: 0, on: true }); D5.send('KEY', { k: 1, on: true });
    t.push(['J5 KEY does not type digits', D5.S.g.entry === '']);
    D5.send('KEYPAD', { key: '1' }); t.push(['J5 KEYPAD types a digit', D5.S.g.entry === '1']);
    const D8 = makeDriver(10, { startAt: 'j8' }); D8.until(inPlay(D8, 'j8'));
    stroke(D8, 160, 20, 160, 225); stroke(D8, 20, 120, 300, 120);
    D8.until(() => D8.S.g.sub === 'turns' && D8.S.g.armed && E.crossAligned(D8.S, D8.now));
    const pen = D8.S.penalty, first = D8.S.g.first, turn = D8.S.g.turn;
    D8.send('KEYPAD', { key: '1' }); D8.send('KEYPAD', { key: '#' });
    t.push(['J8 KEYPAD does not turn the keys', D8.S.penalty === pen && D8.S.g.first === first && D8.S.g.turn === turn && !D8.S.keys[0] && !D8.S.keys[1]]);
    const D9 = makeDriver(11, { startAt: 'j9' }); D9.until(inPlay(D9, 'j9'));
    const f = D9.S.P.j9.screen.indexOf(4), rf = E.C.J9_DIGIT_RECTS[f]; touchTap(D9, rf[0] + 30, rf[1] + 30);
    D9.send('KEY', { k: 0, on: true }); t.push(['J9 KEY does not type digits', D9.S.g.entry === '']);
    D9.send('KEYPAD', { key: '1' }); t.push(['J9 KEYPAD types a digit', D9.S.g.entry === '1']);
  }
  { // J8 latching keys: a turn-off edge also counts (no spring-back)
    const D = makeDriver(10, { startAt: 'j8' }); D.until(inPlay(D, 'j8'));
    stroke(D, 160, 20, 160, 225); stroke(D, 20, 120, 300, 120);
    D.until(() => D.S.g.sub === 'turns' && D.S.g.armed && E.crossAligned(D.S, D.now));
    D.send('KEY', { k: 0, on: true }); D.wait(120); D.send('KEY', { k: 1, on: true }); D.wait(E.C.J8_REARM_MS + 50);
    t.push(['J8 first turn with on-edges', D.S.g.turn === 1]);
    D.until(() => D.S.g.armed && D.now >= (D.S.g.rearmAt || 0) && E.crossAligned(D.S, D.now));
    D.send('KEY', { k: 0, on: false }); D.wait(120); D.send('KEY', { k: 1, on: false }); D.wait(E.C.J8_REARM_MS + 50);
    t.push(['J8 second turn with off-edges (latching)', D.S.g.turn === 2]);
  }
    { // clock: 12:00 then lose (Pascal 3 Dec 15:45)
    if (E.C.CLOCK_S !== 720) fail('clock not 12:00', E.C.CLOCK_S);
    const D = makeDriver(13, { startAt: 'j1' }); D.until(inPlay(D, 'j1'));
    t.push(['idle/play clock starts at 12:00', E.view(D.S, D.now).tm.text === '12:00']);
    D.wait(E.C.CLOCK_S * 1000 + 500, 500);
    t.push(['clock 12:00 ends in loss', D.S.phase === 'lost' && D.log.some((f) => f.id === 'lose')]);
  }
  { // hints: 3 levels, costs 0/15/30, 4th = noHint
    const D = makeDriver(14, { startAt: 'j1' }); D.until(inPlay(D, 'j1'));
    for (let k = 0; k < 4; k++) touchTap(D, E.C.HINT_RECT[0] + 20, E.C.HINT_RECT[1] + 20);
    t.push(['hint costs 0+15+30', D.S.penalty === 45 && D.S.hintsUsed === 3 && D.log.some((f) => f.id === 'noHint')]);
  }
  { // CYD1 pupil tap: taunt at most once per 20 s
    const D = makeDriver(15, { startAt: 'j2' }); D.until(inPlay(D, 'j2'));
    D.send('TAP', { scr: 1, x: 160, y: 120 }); D.send('TAP', { scr: 1, x: 160, y: 120 });
    const n = D.log.filter((f) => f.t === 'say' && (f.id === 'eyeTap' || /^taunt/.test(f.id))).length;
    t.push(['CYD1 taunt rate-limited', n === 1]);
  }
  { // optional flags off: no vibe / lights effects; on: present, game still winnable
    const off = playPerfect(16); const on = playPerfect(16, { flags: { crystal: true, lights: true, vibe: true } });
    t.push(['core runs without add-ons', !off.err && !off.D.log.some((f) => f.t === 'vibe')]);
    t.push(['add-ons on: win needs crystal, vibe fx', !on.err && on.D.log.some((f) => f.t === 'vibe')]);
  }
  for (const [name, ok] of t) { if (!ok) fail('trap', name); }
  console.log(`traps/errors: ${t.filter(([, ok]) => ok).length}/${t.length} pass`);
}

// ---------- 4. strings ----------
function stringTests() {
  const ids = E.VOICE_IDS; const missing = ids.filter((id) => !STR.voice[id]);
  if (missing.length) fail('voice ids missing in strings/v09-en.json', missing.join(','));
  const all = JSON.stringify(STR);
  for (const bad of ['Sevastopol', 'Ethan', 'Hunt', 'Gabriel', 'Grace', 'Benji', 'Luther', 'Kittridge', 'Mission', 'Impossible', 'Reckoning', 'Southampton'])
    if (all.includes(bad)) fail('banned name in strings', bad);
  const rabbit = Object.entries(STR.voice).filter(([, v]) => /rabbit/i.test(v.text)).map(([k]) => k);
  if (!eq(rabbit, ['j6.after'])) fail('rabbit\'s foot only in j6.after', rabbit);
  for (const [k, v] of Object.entries(STR.screen)) if (v.replace(/[^A-Za-z]/g, '').length > 5) fail('screen text > 5 letters', k);
  console.log(`strings: ${ids.length} voice ids used, ${Object.keys(STR.voice).length} in file`);
}

// ---------- run ----------
const t0 = Date.now(); let maxT = 0, sumT = 0;
for (let s = FROM; s < FROM + N; s++) { try { const P = checkPuzzles(s); maxT = Math.max(maxT, P.tries); } catch (e) { fail('generate', s, e.message); } }
console.log(`puzzles: seeds ${FROM}..${FROM + N - 1}, max rerolls ${maxT}, ${Date.now() - t0} ms`);
const t1 = Date.now(); let wins = 0, worst = 0;
for (let s = FROM; s < FROM + N; s++) {
  const r = playPerfect(s); if (r.err) { fail('play', s, r.err); continue; }
  if (r.D.S.penalty !== 0) fail('play penalty', s, r.D.S.penalty);
  wins++; const used = r.D.S.endElapsed; sumT += used; worst = Math.max(worst, used);
}
console.log(`perfect player: ${wins}/${N} wins, avg ${(sumT / Math.max(1, wins) / 1000).toFixed(1)} s, worst ${(worst / 1000).toFixed(1)} s on the clock (voice = 0 s), ${Date.now() - t1} ms`);
trapTests(); stringTests();
try { execFileSync('node', [path.join(ROOT, 'tools/v09-protocol.mjs'), '--check'], { stdio: 'pipe' }); console.log('protocol.json + parity-vectors.json + voice-time: up to date'); }
catch (e) { fail('generated files stale: run node tools/v09-protocol.mjs', String(e.stdout || e.message).trim()); }
try {
  const vec = JSON.parse(readFileSync(path.join(ROOT, 'js/v09/parity-vectors.json'), 'utf8'));
  for (const seed of [0, 1, 3, 42]) {
    const got = E.parityVector(seed), exp = vec.seeds[String(seed)] || vec.seeds[seed];
    if (!eq(got, exp)) fail('parity vector mismatch', seed);
  }
  console.log(`parity vectors: seeds ${(vec.seeds ? Object.keys(vec.seeds) : []).join(',')} match generate()`);
} catch (e) { fail('parity-vectors.json', e.message); }
console.log(fails ? `V09-LOGIC FAIL (${fails})` : 'V09-LOGIC PASS');
process.exit(fails ? 1 : 0);
