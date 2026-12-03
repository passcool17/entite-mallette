// Web-vs-firmware parity driver (v0.9). Runs APP's JS engine (the reference) over many seeds and scripted / random
// event runs, and writes ONE text file: input lines ('>') + every effect, state digest and view digest.
// tools/parity_v09/replay.cpp reads only the '>' lines, drives the C++ port (EntiteV09Engine.h) and must print the
// same file byte for byte.  Usage: node driver.mjs <APP worktree> <out.txt> [seeds=600]
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [, , APP, OUT, NSEEDS = '600'] = process.argv;
const E = await import(pathToFileURL(`${APP}/js/v09/engine.js`).href);
const CLOCK_S = 720;                       // Pascal 3:45 PM: 12:00, narration included (clock never pauses)
E.C.CLOCK_S = CLOCK_S;                     // JS 65bf319 still says 600: same rule, longer clock
const SHAKE = E.C.J8_MISS_SHAKE ?? true;   // 65bf319 shakes both hatches on a J8 miss; APP's next push: constant, default none
const out = [];
const w = (s) => out.push(s);
const N = +NSEEDS;

// ---------- canonical formats (mirrored in EntiteV09Engine.h)
const fmtV = (v) => v == null ? 'null' : '{' + Object.keys(v).sort().map((k) => `${k}:${v[k]}`).join(',') + '}';
function fmtFx(f) {
  switch (f.t) {
    case 'say': return `say id=${f.id} vars=${fmtV(f.vars)}`;
    case 'tone': return `tone k=${f.k}`;
    case 'vibe': return `vibe ms=${f.ms}`;
    case 'penalty': return `penalty s=${f.s}`;
    case 'note': return `note n=${f.n}`;
    case 'blink': return `blink scr=${f.scr}`;
    case 'hatch': return `hatch act=${f.act} h=${f.h}`;
    default: return f.t;
  }
}
const CN = (c) => c ?? 'off';
function viewDigest(v) {
  const c1 = v.cyd1, c2 = v.cyd2;
  let s = `v tm=${v.tm.text}${v.tm.blink ? '!' : ''}${v.tm.colon ? ':' : ''} bars=` + v.bars.map((b) => `${b.n}${b.c}${b.blink ? '*' : ''}`).join(',');
  const lk = c1.look || { x: 0, y: 0 };
  s += ` c1=${c1.mode}/${c1.mood} look=${Math.round(lk.x * 100)},${Math.round(lk.y * 100)}`;
  if (c1.mode === 'letter') s += ` ch=${c1.ch || '-'}`;
  if (c1.mode === 'eq') s += ' eq=' + c1.cols.map((c) => `${c.lvl}/${c.target ?? -1}${c.ok ? '+' : ''}`).join('') + ` noise=${Math.round(c1.noise * 1000)}`;
  if (c1.mode === 'cross') s += ` al=${c1.aligned ? 1 : 0}`;
  if (c1.twin) s += ' twin'; if (c1.tremble) s += ' tremble'; if (c1.beat) s += ' beat';
  s += ` c2=${c2.mode}${c2.hint ? '?' : ''}`;
  switch (c2.mode) {
    case 'letters': case 'cal': s += ` ${c2.letters.join('')}${c2.done ? ' done' : ''}`; break;
    case 'frag': s += ` ${c2.digit}${c2.colour}`; break;
    case 'rings': s += ' ' + c2.fill.map(CN).join(','); break;
    case 'dots': s += ` ${c2.filled}/${c2.n} r${c2.round || 0}`; break;
    case 'maze': case 'map': s += ` pos=${c2.pos} exit=${c2.exit}`; break;
    case 'boxes': s += ` [${c2.entry}]${c2.locked ? ' locked' : ''}`; break;
    case 'digits': s += ' ' + c2.digits.map((d) => `${d.d}${d.c}${d.red ? 'R' : ''}${d.gone ? 'G' : ''}${d.fake ? 'F' : ''}`).join(','); if (c2.entry != null) s += ` e${c2.entry}`; break;
    case 'eye2': if (c2.pupil) s += ` pupil${c2.holding ? ' hold' : ''}${c2.sealWait ? ' seal' : ''}`; break;
    case 'trace': s += ` v${c2.got.v ? 1 : 0} h${c2.got.h ? 1 : 0}`; break;
    case 'end': s += ` ${c2.time} b${c2.bulbs} ${c2.won ? 'won' : 'lost'}`; break;
  }
  s += ` hatch=${v.hatch.A === 'open' ? 'A' : '-'}${v.hatch.B === 'open' ? 'B' : '-'}${v.hatch.shakeA ? ' sA' : ''}${v.hatch.shakeB ? ' sB' : ''}`;
  return s;
}
function stateDigest(S) {
  return `s ${S.phase} ${S.game ?? 'null'} ${S.stage ?? 'null'} ${S.stepIdx} pen=${S.penalty} hints=${S.hintsUsed} vp=${S.voicePending} enc=${S.enc.join('.')} jacks=${S.jacks.map((p) => p ?? '-').join('')} keys=${+S.keys[0]}${+S.keys[1]} tx=${+S.tx} eye2=${+S.eye2}`;
}
function puzzleDigest(P) {
  return `P ${P.seed} j1=${P.j1.order.join('')} j2=${P.j2.counts.join('')} j3=${P.j3.rounds[0].join('')}/${P.j3.rounds[1].join('')} j4=${P.j4.cells.map((c) => c.toString(16)).join('')}:${P.j4.start}>${P.j4.exit} `
    + `j5=${P.j5.missing}/${P.j5.bars.join(',')}/${P.j5.counts.join('')} code5=${E.j5Code(P)} frags=${P.frags.join('')}+${P.j9.fake} j9=${P.j9.barCols.join('')}/${P.j9.screen.join('')}/${P.j9.dieOrder.join('')} code9=${E.j9Code(P)} j7=${P.j7.order.join('')}`;
}

// ---------- recorded driver
function makeRun(seed, { flags = {}, startAt = null, voiceMs = 0, tag = '' } = {}) {
  const eng = E.createEngine({ seed, flags, startAt });
  const S = eng.state; let now = 1000; const due = [];
  w(`> run seed=${seed} flags=${+!!flags.crystal}${+!!flags.lights}${+!!flags.vibe} start=${startAt ?? '-'} clock=${CLOCK_S} shake=${+SHAKE} tag=${tag}`);
  const after = (dig) => {
    const fx = eng.drain(); let done = 0;
    for (const f of fx) { w('  ' + fmtFx(f)); if (f.t === 'say') { if (voiceMs) due.push(now + voiceMs); else done++; } if (f.t === 'stopVoice') due.length = 0; }
    if (dig || fx.length) { w('  ' + stateDigest(S)); w('  ' + viewDigest(E.view(S, now))); }
    while (done--) call({ type: 'VOICE_DONE' });   // voice ends at once (like APP's tests) or voiceMs later
  };
  function call(ev) {
    const args = Object.entries(ev).filter(([k]) => k !== 'type').map(([k, v]) => `${k}=${typeof v === 'boolean' ? +v : v}`).join(' ');
    w(`> e ${now} ${ev.type}${args ? ' ' + args : ''}`); eng.send(ev, now); after(true);
  }
  function tick() {
    while (due.length && due[0] <= now) { due.shift(); call({ type: 'VOICE_DONE' }); }
    w(`> t ${now}`); eng.tick(now); after(now % 1000 === 0);
  }
  const R = {
    S, P: S.P, get now() { return now; },
    send: (type, extra = {}) => call({ type, ...extra }),
    wait: (ms, step = 50) => { const end = now + ms; while (now < end) { now = Math.min(end, now + step); tick(); } },
    until: (pred, max = 60000, step = 50) => { const end = now + max; while (!pred() && now < end) { now += step; tick(); } return pred(); },
  };
  return R;
}
const ALPHA = E.ALPHA;
const setKnobs = (D, word) => { for (let i = 0; i < 5; i++) { const want = ALPHA.indexOf(word[i]); let d = (want - D.S.enc[i] + 20) % 20; const dir = d > 10 ? -1 : 1; if (d > 10) d = 20 - d; while (d--) D.send('ENC_TURN', { i, d: dir }); } };
const inPlay = (D, g) => () => D.S.game === g && D.S.stage === 'play';
const tap = (D, x, y) => { D.send('TOUCH2_DOWN', { x, y }); D.send('TOUCH2_UP', { x, y }); };
const stroke = (D, x0, y0, x1, y1) => { D.send('TOUCH2_DOWN', { x: x0, y: y0 }); for (let k = 1; k <= 4; k++) D.send('TOUCH2_MOVE', { x: Math.round(x0 + (x1 - x0) * k / 4), y: Math.round(y0 + (y1 - y0) * k / 4) }); D.send('TOUCH2_UP', { x: x1, y: y1 }); };

function perfect(seed, opts) {
  const D = makeRun(seed, opts); const P = D.P, S = D.S;
  D.send('START'); D.send('ARM_ON'); D.wait(300); D.send('ENC_PRESS', { i: 4 });
  const step = (g, fn) => { if (D.until(inPlay(D, g))) fn(); };
  step('j1', () => { setKnobs(D, P.j1.word); D.send('ENC_PRESS', { i: 4 }); });
  step('j2', () => { for (let j = 0; j < 5; j++) D.send('JACK_IN', { jack: j, port: P.j2.counts[j] - 1 }); });
  step('j3', () => { for (let r = 0; r < 2; r++) { D.until(() => S.g.sub === 'input' && S.g.round === r); for (const n of P.j3.rounds[r]) { D.send('ENC_PRESS', { i: n }); D.wait(200); } } });
  step('j4', () => { for (const dir of E.mazePath(P.j4)) { D.send('JOY_DIR', { dir }); D.wait(100); } });
  step('j5', () => { D.wait(1500); for (const k of E.j5Code(P)) D.send('KEYPAD', { key: k }); D.send('KEYPAD', { key: '#' }); });
  step('j6', () => { setKnobs(D, 'ROGUE'); });
  step('j7', () => { D.until(() => S.g.sub === 'input'); for (const j of P.j7.order) { D.send('JACK_OUT', { jack: j }); D.wait(100); } });
  D.until(() => S.game === 'j8');
  step('j8', () => {
    stroke(D, 160, 20, 160, 225); stroke(D, 20, 120, 300, 120);
    for (let k = 0; k < 3 && S.game === 'j8'; k++) {
      if (!D.until(() => S.g.sub === 'turns' && S.g.armed && E.crossAligned(S, D.now), 20000, 10)) break;
      D.send('KEY', { k: 0, on: true }); D.wait(120, 10); D.send('KEY', { k: 1, on: true }); D.wait(300);
      D.send('KEY', { k: 0, on: false }); D.send('KEY', { k: 1, on: false });
    }
  });
  step('j9', () => { const i = P.j9.screen.indexOf(4); const r = E.C.J9_DIGIT_RECTS[i]; tap(D, r[0] + r[2] / 2, r[1] + r[3] / 2); D.wait(500); for (const k of E.j9Code(P)) D.send('KEYPAD', { key: k }); D.send('KEYPAD', { key: '#' }); });
  step('j10', () => {
    setKnobs(D, 'EUGOR'); D.send('ENC_PRESS', { i: 4 });
    D.send('TOUCH2_DOWN', { x: 160, y: 132 }); D.wait(400); D.send('TX_ON');
    if (opts.flags?.crystal) { D.send('CRYSTAL', { on: false }); D.send('CRYSTAL', { on: true }); }
  });
  D.wait(10000, 500);
  w(`= perfect ${seed} ${S.phase} pen=${S.penalty}`);
  return S.phase;
}

function traps(seed) {
  const H = [E.C.HINT_RECT[0] + 20, E.C.HINT_RECT[1] + 20];
  { const D = makeRun(seed, { startAt: 'j1', tag: 'tx' }); D.until(inPlay(D, 'j1')); D.send('TX_ON'); D.send('TX_OFF'); for (let k = 0; k < 4; k++) tap(D, ...H); D.send('TOUCH1_TAP', { x: 160, y: 120 }); D.send('TOUCH1_TAP', { x: 170, y: 130 }); D.wait(21000, 500); D.send('TOUCH1_TAP', { x: 160, y: 120 }); }
  { const D = makeRun(seed, { startAt: 'call', tag: 'call' }); D.until(inPlay(D, 'call')); D.wait(seed % 7000); D.send('TX_ON'); D.send('TX_OFF'); D.until(() => D.S.game === 'j8'); }
  { const D = makeRun(seed, { startAt: 'j2', tag: 'j2' }); D.until(inPlay(D, 'j2')); const P = D.P; D.send('JACK_IN', { jack: 0, port: P.j2.counts[0] % 5 }); D.wait(600); tap(D, ...H); tap(D, ...H); tap(D, ...H); D.send('JACK_OUT', { jack: 0 }); for (let j = 0; j < 5; j++) D.send('JACK_IN', { jack: j, port: P.j2.counts[j] - 1 }); D.until(() => D.S.game === 'j3'); }
  { const D = makeRun(seed, { startAt: 'j3', tag: 'j3' }); D.until(() => D.S.g?.sub === 'input'); const P = D.P; D.send('ENC_PRESS', { i: (P.j3.rounds[0][0] + 1) % 5 }); tap(D, ...H); tap(D, ...H); tap(D, ...H); D.wait(5000); }
  { const D = makeRun(seed, { startAt: 'j4', tag: 'j4' }); D.until(inPlay(D, 'j4')); for (const d of ['up', 'left', 'down', 'right', 'up']) D.send('JOY_DIR', { dir: d }); D.send('JOY_PRESS'); D.wait(1100); D.send('JOY_PRESS'); D.send('JOY_PRESS'); for (let k = 0; k < 3; k++) tap(D, ...H); D.wait(2500); }
  { const D = makeRun(seed, { startAt: 'j5', tag: 'j5' }); D.until(inPlay(D, 'j5')); const code = E.j5Code(D.P); for (const c of code) D.send('KEYPAD', { key: String((+c + 1) % 10) }); D.send('KEYPAD', { key: '#' }); for (const k of code) D.send('KEYPAD', { key: k }); D.send('KEYPAD', { key: '#' }); D.wait(3100); D.send('KEYPAD', { key: '1' }); D.send('KEYPAD', { key: '*' }); for (let k = 0; k < 3; k++) tap(D, ...H); for (const k of code) D.send('KEYPAD', { key: k }); D.send('KEYPAD', { key: '#' }); D.wait(5000, 250); }
  { const D = makeRun(seed, { startAt: 'j6', tag: 'j6' }); D.until(inPlay(D, 'j6')); D.send('ENC_SET', { i: 0, v: 3 }); D.send('ENC_TURN', { i: 2, d: -1 }); D.wait(500); for (let k = 0; k < 3; k++) tap(D, ...H); setKnobs(D, 'ROGUE'); D.wait(5000, 250); }
  { const D = makeRun(seed, { startAt: 'j7', tag: 'j7' }); D.until(inPlay(D, 'j7')); const P = D.P;
    for (let j = 0; j < 5; j++) D.send('JACK_IN', { jack: j, port: P.j2.counts[j] - 1 }); D.until(() => D.S.g.sub === 'input');
    const wrongJ = P.j7.order[1]; D.send('JACK_OUT', { jack: wrongJ }); D.send('JACK_OUT', { jack: P.j7.order[0] });
    D.send('JACK_IN', { jack: P.j7.order[0], port: P.j2.counts[P.j7.order[0]] - 1 }); D.send('JACK_IN', { jack: wrongJ, port: P.j2.counts[wrongJ] - 1 });
    D.send('JOY_PRESS'); for (let k = 0; k < 3; k++) tap(D, ...H); D.until(() => D.S.g.sub === 'input'); for (const j of P.j7.order) D.send('JACK_OUT', { jack: j }); D.wait(3000); }
  { const D = makeRun(seed, { startAt: 'j8', tag: 'j8' }); D.until(inPlay(D, 'j8')); stroke(D, 160, 20, 200, 150); tap(D, 100, 100); stroke(D, 160, 20, 160, 225); stroke(D, 20, 120, 300, 120);
    D.until(() => !E.crossAligned(D.S, D.now) && D.S.g.armed && (D.now - D.S.g.phase0) > 500); D.send('KEY', { k: 0, on: true }); D.send('KEY', { k: 1, on: true });
    D.send('KEY', { k: 0, on: false }); D.send('KEY', { k: 1, on: false }); D.until(() => !E.crossAligned(D.S, D.now)); D.send('KEY', { k: 0, on: true }); D.wait(1200); D.send('KEY', { k: 0, on: false });
    for (let k = 0; k < 3; k++) tap(D, ...H); D.wait(seed % 3000); }
  { const D = makeRun(seed, { startAt: 'j9', tag: 'j9' }); D.until(inPlay(D, 'j9')); const P = D.P; const i = P.j9.screen.findIndex((x) => x !== 4); const r = E.C.J9_DIGIT_RECTS[i]; tap(D, r[0] + 30, r[1] + 30);
    const f = P.j9.screen.indexOf(4), rf = E.C.J9_DIGIT_RECTS[f]; tap(D, rf[0] + 30, rf[1] + 30); D.send('KEYPAD', { key: '9' }); D.send('KEYPAD', { key: '#' }); D.wait(6000 * 4 + 200, 500); tap(D, ...H); tap(D, ...H); D.wait(1000); }
  { const D = makeRun(seed, { startAt: 'j10', tag: 'j10', flags: seed % 2 ? { crystal: true, vibe: true, lights: true } : {} }); D.until(inPlay(D, 'j10')); setKnobs(D, 'ROGUE'); D.send('ENC_PRESS', { i: 4 }); setKnobs(D, 'EUGOR'); D.send('ENC_PRESS', { i: 4 });
    D.send('TX_ON'); D.send('TX_OFF'); D.send('TOUCH2_DOWN', { x: 160, y: 132 }); D.send('TOUCH2_UP', { x: 160, y: 132 }); D.send('TOUCH2_DOWN', { x: 190, y: 132 }); D.send('TX_ON'); D.send('CRYSTAL', { on: false }); D.send('CRYSTAL', { on: true }); D.wait(2000); }
  { const D = makeRun(seed, { startAt: 'j1', tag: 'clock' }); D.until(inPlay(D, 'j1')); D.wait(CLOCK_S * 1000 + 500, 1000); D.send('JOY_PRESS'); D.send('ARM_ON'); }
}

// random play: every event type, filtered only where JS 65bf319 routes an event to the wrong game handler (reported to APP)
function monkey(seed) {
  let a = (seed * 2654435761) >>> 0; const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const ri = (n) => Math.floor(r() * n);
  const ORDER = ['j1', 'j2', 'j3', 'j4', 'j5', 'j6', 'j7', 'call', 'j8', 'j9', 'j10'];
  const startAt = seed % 3 ? ORDER[seed % 11] : null;
  const D = makeRun(seed, { startAt, tag: 'monkey', voiceMs: seed % 2 ? 900 : 0, flags: seed % 5 === 0 ? { crystal: true, lights: true, vibe: true } : {} });
  if (!startAt) { D.send('START'); D.send('ARM_ON'); D.wait(500); D.send('ENC_PRESS', { i: 4 }); }
  const S = D.S;
  for (let n = 0; n < 400 && S.phase === 'play'; n++) {
    const k = ri(16); const ip = S.phase === 'play' && S.stage === 'play';
    switch (k) {
      case 0: D.send('ENC_TURN', { i: ri(5), d: r() < 0.5 ? 1 : -1 }); break;
      case 1: D.send('ENC_PRESS', { i: ri(5) }); break;
      case 2: D.send('JACK_IN', { jack: ri(5), port: r() < 0.6 ? S.P.j2.counts[ri(5)] - 1 : ri(5) }); break;
      case 3: D.send('JACK_OUT', { jack: ri(5) }); break;
      case 4: if (!(ip && (S.game === 'j5' || S.game === 'j9'))) D.send('KEY', { k: ri(2), on: r() < 0.5 }); break;
      case 5: if (!(ip && S.game === 'j8')) D.send('KEYPAD', { key: '0123456789*#'[ri(12)] }); break;
      case 6: D.send('JOY_DIR', { dir: ['up', 'right', 'down', 'left'][ri(4)] }); break;
      case 7: D.send('JOY_PRESS'); break;
      case 8: D.send(r() < 0.5 ? 'TX_ON' : 'TX_OFF'); break;
      case 9: D.send('TOUCH1_TAP', { x: ri(320), y: ri(240) }); break;
      case 10: { const x = ri(320), y = ri(240); tap(D, x, y); break; }
      case 11: { const x = r() < 0.3 ? 280 : ri(320), y = r() < 0.3 ? 20 : ri(240); D.send('TOUCH2_DOWN', { x, y }); if (r() < 0.5) D.send('TOUCH2_MOVE', { x: ri(320), y: ri(240) }); D.wait(ri(600)); D.send('TOUCH2_UP', { x: r() < 0.5 ? x : ri(320), y: r() < 0.5 ? y : ri(240) }); break; }
      case 12: D.send('CRYSTAL', { on: r() < 0.5 }); break;
      case 13: tap(D, 270 + ri(40), 10 + ri(40)); break;
      default: D.wait(ri(3000)); break;
    }
    D.wait(ri(400));
  }
  D.wait(2000, 250);
}

for (let s = 0; s < Math.max(N * 4, 2000); s++) w(puzzleDigest(E.generate(s)));
for (const s of [0xffffffff, 0x80000000, 123456789, 4294967295]) w(puzzleDigest(E.generate(s)));
let won = 0;
for (let s = 0; s < N; s++) {
  if (perfect(s, { voiceMs: s % 5 === 1 ? 1500 : 0, flags: s % 10 === 3 ? { crystal: true, lights: true, vibe: true } : {}, tag: 'perfect' }) === 'won') won++;
  if (s % 6 === 0) traps(s);
  monkey(s);
}
writeFileSync(OUT, out.join('\n') + '\n');
console.log(`driver: ${N} seeds, perfect won ${won}/${N}, ${out.length} lines, clock ${CLOCK_S}s, j8 shake ${SHAKE}`);
