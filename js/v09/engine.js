// Entité v0.9 (physical case) : pure game engine. No DOM, no audio, no strings.
// The same engine drives the web simulator (case09.html) and is the reference the firmware mirrors
// (docs/v09-protocol.md, js/v09/protocol.json). Inputs = events (send), time = tick(now ms), outputs =
// effects (drain) + view(state, now). Integer PRNG (mulberry32) so C++ gets the same puzzles per seed.
import { makeRng } from '../v08/rng.js';

export const VERSION = '0.9.2';
export const ALPHA = 'ABCDEFGHIJLMNOPRSTUV';            // 20 detents of a KY-040 ring: A..V without K and Q
export const LINE_COLOURS = ['black', 'blue', 'green', 'red', 'yellow'];   // cable of port B1..B5 (spec J2/J5)
export const BAR_OF_LINE = ['violet', 'blue', 'green', 'red', 'yellow'];   // a bar cannot show black: violet
export const FRAG_COLOURS = ['violet', 'blue', 'green', 'red'];            // fragment 1..4 (J2, J4, J6, J8); yellow is never earned
export const NOTES_HZ = [261.63, 293.66, 329.63, 392.0, 440.0];             // bar/knob 1..5 = C D E G A (do ré mi sol la)
export const ORDER = ['j1', 'j2', 'j3', 'j4', 'j5', 'j6', 'j7', 'call', 'j8', 'j9', 'j10'];
export const GAMES = ORDER.filter((g) => g !== 'call');

// Logical screen coordinates: both CYDs are used in LANDSCAPE, 320 x 240 (spec: 70 x 50 mm windows).
export const C = {
  CLOCK_S: 720,  /* Pascal 3 Dec 15:45: 12:00, narration included, no pause */ TX_TRAP_S: 8, CALL_TRAP_S: 8, CALL_WAIT_MS: 8000, MISS_S: 5, MAP_S: 5, MAP_MS: 1000, MAP_MAX: 2, HINT3_MAP_MS: 2000,
  HINT_COST: [0, 15, 30], TAUNT_GAP_MS: 20000, FRAG_MS: 4000, VOICE_SAFETY_MS: 20000,
  J8_MISS_SHAKE: false,  /* if true, a J8 miss wiggles the already-open hatches (never a full shake: that would close the servos) */
  J8_REARM_MS: 150,      /* debounce / ignore edges this long after a J8 hit or miss (latching keys do not spring back) */
  SCREEN: { w: 320, h: 240 },
  CYD_ROTATION: 3,       /* TFT rotation 3: USB west, both CYDs, landscape 320×240 */
  HINT_RECT: [256, 0, 64, 64],                          // CYD2 '?' icon (logical landscape)
  PUPIL1: { x: 160, y: 120, r: 50 },                    // CYD1 optional tap target
  PUPIL2: { x: 160, y: 132, r: 40 },                    // CYD2 J10 hold target (80 px)
  J9_DIGIT_RECTS: [0, 1, 2, 3, 4].map((i) => [2 + i * 64, 70, 60, 100]),   // 5 tap targets, 60 x 100
  LETTER_MS: 2200, LETTER_GAP_MS: 400, J1_FEEDBACK_MS: 2000,
  PING_GAP_MS: 900, PING_LEAD_MS: 700, PING_LIT_MS: 500, PRESS_LIT_MS: 300, J3_ROUND_GAP_MS: 1200,
  MAZE_W: 7, MAZE_H: 7, MAZE_MIN_PATH: 14,
  BEAT_ON_MS: 400, BEAT_OFF_MS: 350, BEAT_BAR_GAP_MS: 1200, BEAT_CYCLE_GAP_MS: 2200, KEYPAD_LOCK_MS: 3000,
  J7_PING_GAP_MS: 1000,
  STROKE_MIN_V: 140, STROKE_MIN_H: 180, STROKE_SLANT: 0.35,
  CROSS_PERIODS_MS: [4000, 3200, 2500], CROSS_WINDOW_MS: 300, KEYS_SYNC_MS: 1000, HINT3_SLOW: 1.5,
  BAR_DIE_MS: 6000,
  WIN_TEAL_MS: 3000,
};

// ---------------- puzzles ----------------
// Neighbour order MUST stay up, right, down, left (object insertion order). C++ uses this same sequence.
export const MAZE_DIRS = { up: [0, -1, 1, 4], right: [1, 0, 2, 8], down: [0, 1, 4, 1], left: [-1, 0, 8, 2] }; // dx, dy, wall bit here, wall bit there
export const PUZZLE_SALTS = { j1: 0x9101, j2: 0x9102, j3: 0x9103, j4: 0x9104, j5: 0x9105, j7: 0x9107, frags: 0x9109, j9: 0x910a };
const dirs = MAZE_DIRS;
function genMaze(g) {
  const W = C.MAZE_W, H = C.MAZE_H, cells = new Array(W * H).fill(0), seen = new Array(W * H).fill(false);
  const start = (H - 1) * W;                              // bottom-left
  const stack = [start]; seen[start] = true;
  while (stack.length) {
    const c = stack[stack.length - 1], x = c % W, y = (c / W) | 0;
    const opts = Object.values(dirs).filter(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < W && ny < H && !seen[ny * W + nx]; });
    if (!opts.length) { stack.pop(); continue; }
    const [dx, dy, b, ob] = opts[g.int(opts.length)], n = (y + dy) * W + x + dx;
    cells[c] |= b; cells[n] |= ob; seen[n] = true; stack.push(n);
  }
  const m = { w: W, h: H, cells, start, exit: -1 };
  const dist = mazeDist(m, start); let far = 0; for (let c = 0; c < W * H; c++) if (dist[c] > dist[far]) far = c;
  m.exit = far;
  return dist[far] >= C.MAZE_MIN_PATH ? m : null;
}
export function mazeDist(m, from) {
  const d = new Array(m.w * m.h).fill(-1), q = [from]; d[from] = 0;
  while (q.length) { const c = q.shift(), x = c % m.w, y = (c / m.w) | 0; for (const [dx, dy, b] of Object.values(dirs)) if (m.cells[c] & b) { const n = (y + dy) * m.w + x + dx; if (d[n] < 0) { d[n] = d[c] + 1; q.push(n); } } }
  return d;
}
export function mazePath(m, from = m.start) {
  const d = mazeDist(m, m.exit), out = []; let c = from;
  while (c !== m.exit) { const x = c % m.w, y = (c / m.w) | 0; for (const [name, [dx, dy, b]] of Object.entries(dirs)) { const n = (y + dy) * m.w + x + dx; if ((m.cells[c] & b) && d[n] === d[c] - 1) { out.push(name); c = n; break; } } }
  return out;
}
export function mazeMove(m, c, dir) { const [dx, dy, b] = dirs[dir]; return (m.cells[c] & b) ? c + dy * m.w + dx : -1; }

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
export function generate(seed) {
  seed >>>= 0; let tries = 0;
  const reroll = (salt, build) => { const g = makeRng(seed, salt); for (let k = 0; k < 500; k++) { const p = build(g); if (p) { tries = Math.max(tries, k + 1); return p; } } throw new Error(`no puzzle ${salt} seed ${seed}`); };
  const ID = [0, 1, 2, 3, 4];
  const j1 = reroll(0x9101, (g) => { const order = g.shuffle(ID); return same(order, ID) ? null : { word: 'OCEAN', order }; });
  const j2 = reroll(0x9102, (g) => { const counts = g.shuffle([1, 2, 3, 4, 5]); return same(counts, [1, 2, 3, 4, 5]) ? null : { counts }; });
  const j3 = reroll(0x9103, (g) => { const a = g.shuffle(ID).slice(0, 4), b = g.shuffle(ID).slice(0, 4); return same(a, b) ? null : { rounds: [a, b] }; });
  const j4 = reroll(0x9104, genMaze);
  const j5 = reroll(0x9105, (g) => {
    const missing = g.int(5), unused = g.int(5), lines = g.shuffle(ID.filter((c) => c !== missing));
    const bars = []; let k = 0; for (let b = 0; b < 5; b++) bars.push(b === unused ? -1 : lines[k++]);
    const counts = [0, 0, 0, 0, 0].map((_, c) => (c === missing ? 0 : 1 + g.int(9)));
    const p = { missing, bars, counts };
    const byBar = bars.filter((c) => c >= 0).map((c) => counts[c]).join('');
    return byBar === j5Code({ j5: p }) ? null : p;
  });
  const frags = reroll(0x9109, (g) => { const d = g.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]); return d.slice(0, 5); });
  const j9 = reroll(0x910a, (g) => {
    const barCols = g.shuffle([0, 1, 2, 3]), screen = g.shuffle(ID), dieOrder = g.shuffle([0, 1, 2, 3]);
    return same(barCols, [0, 1, 2, 3]) ? null : { fake: frags[4], barCols, screen, dieOrder };
  });
  const j7 = reroll(0x9107, (g) => { const order = g.shuffle(ID); return same(order, ID) ? null : { order }; });
  return {
    seed, j1, j2, j3, j4, j5, j6: { word: 'ROGUE', targets: [0, 2, 3] }, j7, j8: { periods: C.CROSS_PERIODS_MS.slice() },
    j9, j10: { word: 'EUGOR' }, frags: frags.slice(0, 4), tries,
  };
}
export const j2Correct = (P, jack, port) => port === P.j2.counts[jack] - 1;
export const j5Code = (P) => [0, 1, 2, 3, 4].filter((c) => c !== P.j5.missing).map((c) => P.j5.counts[c]).join('');
export const j5Check = (P, s) => s === j5Code(P);
export const j9Code = (P) => P.j9.barCols.map((c) => P.frags[c]).join('');
export const j9Check = (P, s) => s === j9Code(P);
const wordAt = (enc) => enc.map((i) => ALPHA[i]).join('');

// Every voice id the engine can emit (strings/v09-en.json must define each).
export const VOICE_IDS = ['brief', 'armCue', 'arm', 'calib', 'twist', 'call', 'callTrap', 'txTrap', 'win', 'lose', 'noHint', 'eyeTap', 'taunt1', 'taunt2', 'taunt3',
  'j3.round2', 'j7.wrong', 'j8.core', 'j8.early', 'j8.apart', 'j10.holdCue', 'j10.hold', 'j10.lost',
  ...GAMES.flatMap((g) => [`${g}.intro`, ...(g === 'j10' ? [] : [`${g}.after`]), `${g}.h1`, `${g}.h2`, `${g}.h3`])];
// Hub I2S path: /v/<id>.mp3, or with vars /v/<id>-<v1>[-<v2>].mp3 in sorted key order (e.g. j2.h3-3-5). Fallback: /v/<id>.mp3.
export function voiceFile(id, vars) {
  const keys = vars && typeof vars === 'object' ? Object.keys(vars).sort() : [];
  if (keys.length) return `/v/${id}-${keys.map((k) => vars[k]).join('-')}.mp3`;
  return `/v/${id}.mp3`;
}
export const VOICE_FILE = voiceFile;

// Firmware ids (EntiteV09 proposal) → engine ids. Engine ids are the protocol names.
export const VOICE_ALIAS = {
  v9_brief: 'brief', v9_arm_cue: 'armCue', v9_arm: 'arm', v9_calib: 'calib', v9_twist: 'twist',
  v9_fakecall: 'call', v9_fakecall_pulled: 'callTrap', v9_tx_early: 'txTrap', v9_lose: 'lose', v9_eye_tap: 'eyeTap',
  v9_j3_round2: 'j3.round2', v9_j7_wrong: 'j7.wrong', v9_j8_core: 'j8.core', v9_j8_early: 'j8.early', v9_j8_apart: 'j8.apart',
  v9_j10_hold_cue: 'j10.holdCue', v9_j10_hold: 'j10.hold', v9_j10_lost: 'j10.lost',
};
for (const g of GAMES) {
  VOICE_ALIAS[`v9_${g}_intro`] = `${g}.intro`;
  if (g !== 'j10') VOICE_ALIAS[`v9_${g}_after`] = `${g}.after`;
  for (const n of [1, 2, 3]) VOICE_ALIAS[`v9_${g}_h${n}`] = `${g}.h${n}`;
}

/** Placeholder-TTS duration estimate (sim rates: entity 0.86, handler 1.05). 400 ms pad + 400 ms/word at rate 1.0. Real mp3 length replaces this once recorded. */
export function estimateVoiceMs(text, who = 'entity') {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
  const rate = who === 'handler' ? 1.05 : 0.86;
  return Math.round(400 + words * (400 / rate));
}

/** Frozen puzzle fields for a seed, for a web-vs-firmware parity test. */
export function parityVector(seed) {
  const P = generate(seed);
  return {
    seed: P.seed, tries: P.tries,
    j1: { word: P.j1.word, order: P.j1.order },
    j2: { counts: P.j2.counts },
    j3: { rounds: P.j3.rounds },
    j4: { w: P.j4.w, h: P.j4.h, start: P.j4.start, exit: P.j4.exit, pathLen: mazeDist(P.j4, P.j4.start)[P.j4.exit], cells: P.j4.cells },
    j5: { missing: P.j5.missing, bars: P.j5.bars, counts: P.j5.counts, code: j5Code(P) },
    j6: { word: P.j6.word, targets: P.j6.targets },
    j7: { order: P.j7.order },
    j8: { periods: P.j8.periods },
    frags: P.frags,
    j9: { fake: P.j9.fake, barCols: P.j9.barCols, screen: P.j9.screen, dieOrder: P.j9.dieOrder, code: j9Code(P) },
    j10: { word: P.j10.word },
  };
}

// ---------------- engine ----------------
export function createEngine({ seed = 0, flags = {}, startAt = null } = {}) {
  const P = generate(seed);
  const S = {
    P, seed: P.seed, flags: { crystal: !!flags.crystal, lights: !!flags.lights, vibe: !!flags.vibe, j8MissShake: !!flags.j8MissShake || flags.j8EarlyFeedback === 'wiggle' },
    phase: 'idle', game: null, stage: null, stepIdx: -1, g: {}, stageT: 0,
    armAt: 0, penalty: 0, hintsUsed: 0, hintLv: {}, endElapsed: 0, endAt: 0,
    enc: [0, 0, 0, 0, 0], jacks: [null, null, null, null, null], keys: [false, false], tx: false, arm: false, crystal: false,
    hatch: { A: 'closed', B: 'closed' }, shakeUntil: { A: 0, B: 0 }, wiggleUntil: { A: 0, B: 0 }, eye2: false, briefed: false,
    voiceQueue: [], voicePending: 0, lastSayAt: 0, tauntAt: -1e9, tauntN: 0, angryUntil: 0, blink1At: -1e9, armCued: false,
    touch: null, fragShow: null, mood: 'idle', startAt,
  };
  const fx = [];
  const emit = (f) => fx.push(f);
  const clearVoice = () => { S.voiceQueue.length = 0; S.voicePending = 0; };
  const say = (id, vars, now) => { S.voiceQueue.push(id); S.voicePending = S.voiceQueue.length; S.lastSayAt = now; emit({ t: 'say', id, vars: vars || null, file: voiceFile(id, vars) }); };
  const voiceDone = (id) => {
    if (!id) { clearVoice(); return; }   // hub: VOICE_DONE with no id = its play queue is empty
    const i = S.voiceQueue.lastIndexOf(id); if (i >= 0) S.voiceQueue.splice(i, 1); else if (S.voiceQueue.length) S.voiceQueue.shift();
    S.voicePending = S.voiceQueue.length;
  };
  const tone = (k) => emit({ t: 'tone', k });
  const vibe = (ms) => { if (S.flags.vibe) emit({ t: 'vibe', ms }); };
  const penal = (s) => { if (s > 0) { S.penalty += s; emit({ t: 'penalty', s }); } };
  const angry = (now, ms = 2000) => { S.angryUntil = Math.max(S.angryUntil, now + ms); };
  const timeLeftMs = (now) => S.armAt ? S.armAt + C.CLOCK_S * 1000 - S.penalty * 1000 - now : C.CLOCK_S * 1000;

  function begin(now) {   // clock starts (ARM, or a debug start)
    S.armAt = now; S.phase = 'play'; S.arm = true;
  }
  function enter(idx, now) {
    S.stepIdx = idx; S.game = ORDER[idx]; S.stage = 'intro'; S.stageT = now; S.g = {}; S.fragShow = null;
    const G = GAMES_IMPL[S.game]; G.init?.(now);
    say(S.game === 'call' ? 'call' : `${S.game}.intro`, null, now);
    if (S.game === 'call') { angry(now, 1e9); vibe(400); }
  }
  function startPlay(now) { S.stage = 'play'; S.stageT = now; GAMES_IMPL[S.game].start?.(now); }
  function win(now) {
    const id = S.game, G = GAMES_IMPL[id];
    S.stage = 'after'; S.stageT = now;
    if (id === 'call') return;
    tone('win'); vibe(250);
    G.reward?.(now);
    if (id === 'j10') return finish(true, now);
    say(`${id}.after`, null, now);
    if (id === 'j6') { say('twist', null, now); S.eye2 = true; angry(now, 9000); vibe(800); }
  }
  function next(now) { if (S.stepIdx + 1 < ORDER.length) enter(S.stepIdx + 1, now); }
  function finish(won, now) {
    S.phase = won ? 'won' : 'lost'; S.stage = 'end'; S.endAt = now; S.endElapsed = Math.min(C.CLOCK_S * 1000, now - S.armAt + S.penalty * 1000);
    clearVoice(); emit({ t: 'stopVoice' }); say(won ? 'win' : 'lose', null, now); vibe(won ? 600 : 1500);
  }
  function hint(now) {
    const id = S.game; if (!GAMES_IMPL[id]?.hint) return;
    const lv = (S.hintLv[id] || 0) + 1;
    if (lv > 3) { say('noHint', null, now); return; }
    S.hintLv[id] = lv; S.hintsUsed++; penal(C.HINT_COST[lv - 1]);
    const vars = GAMES_IMPL[id].hint(lv, now) || null;
    say(`${id}.h${lv}`, vars, now);
  }
  const inPlay = () => S.phase === 'play' && S.stage === 'play';

  // ----- games -----
  const GAMES_IMPL = {
    cal: {},
    j1: {
      start(now) { S.g = { t0: now, fbUntil: 0, fb: null }; },
      press(i, now) {
        if (i !== 4) return;
        const fb = P.j1.word.split('').map((ch, k) => ALPHA[S.enc[k]] === ch);
        S.g.fb = fb; S.g.fbUntil = now + C.J1_FEEDBACK_MS;
        if (fb.every(Boolean)) win(now); else { tone('ko'); vibe(150); }
      },
      hint(lv) { if (lv === 3) return { a: P.j1.word[0], b: P.j1.word[1] }; },
    },
    j2: {
      start() { S.g = { last: 2, redUntil: [0, 0, 0, 0, 0] }; },
      jackIn(j, p, now) {
        S.g.last = j;
        if (j2Correct(P, j, p)) { tone('ok'); if (S.jacks.every((pp, jj) => pp != null && j2Correct(P, jj, pp))) win(now); }
        else { tone('ko'); vibe(150); S.g.redUntil[j] = now + 1200; }
      },
      jackOut(j) { S.g.last = j; },
      reward() { S.fragShow = 0; },
      hint(lv) { if (lv === 3) { const j = [0, 1, 2, 3, 4].find((jj) => !(S.jacks[jj] != null && j2Correct(P, jj, S.jacks[jj]))) ?? 0; return { j: j + 1, p: P.j2.counts[j] }; } },
    },
    j3: {
      start(now) { S.g = { round: 0, sub: 'demo', pos: 0, demoT0: now + C.PING_LEAD_MS, pinged: 0, lights: true, lit: [0, 0, 0, 0, 0], blips: [] }; },
      demo(now, lights) { if (!lights) say('j3.round2', null, now); Object.assign(S.g, { sub: 'demo', pos: 0, demoT0: now + C.PING_LEAD_MS, pinged: 0, lights }); },
      tick(now) {
        const g = S.g; if (g.sub !== 'demo') return;
        const seq = P.j3.rounds[g.round];
        while (g.pinged < 4 && now >= g.demoT0 + g.pinged * C.PING_GAP_MS) {
          const n = seq[g.pinged]; emit({ t: 'note', n }); g.blips.push({ at: now, a: (g.round * 97 + g.pinged * 151 + n * 37) % 360 });
          if (g.lights) g.lit[n] = now + C.PING_LIT_MS; g.pinged++;
        }
        if (g.pinged === 4 && now >= g.demoT0 + 3 * C.PING_GAP_MS + 600) g.sub = 'input';
      },
      press(i, now) {
        const g = S.g; emit({ t: 'note', n: i }); g.lit[i] = now + C.PRESS_LIT_MS;
        if (g.sub !== 'input') return;
        const seq = P.j3.rounds[g.round];
        if (seq[g.pos] === i) { g.pos++; if (g.pos === 4) { g.round++; if (g.round === 2) return win(now); tone('ok'); GAMES_IMPL.j3.demo(now + C.J3_ROUND_GAP_MS, false); } }
        else { tone('ko'); vibe(150); GAMES_IMPL.j3.demo(now + 800, g.round === 0 || g.lights); }
      },
      hint(lv, now) {
        if (lv === 2) GAMES_IMPL.j3.demo(now + 2000, true);
        if (lv === 3) { const n = P.j3.rounds[S.g.round][0]; S.g.lit[n] = now + 2500; return { n: n + 1 }; }
      },
    },
    j4: {
      start() { S.g = { pos: P.j4.start, maps: 0, mapUntil: 0, showExit: false }; },
      dir(d, now) { const n = mazeMove(P.j4, S.g.pos, d); if (n < 0) { tone('bump'); return; } S.g.pos = n; tone('step'); if (n === P.j4.exit) win(now); },
      joyPress(now) { if (S.g.maps >= C.MAP_MAX) { tone('ko'); return; } S.g.maps++; S.g.mapUntil = now + C.MAP_MS; penal(C.MAP_S); },
      reward() { S.fragShow = 1; },
      hint(lv, now) { if (lv === 3) S.g.mapUntil = now + C.HINT3_MAP_MS; },
    },
    j5: {
      start(now) { S.g = { t0: now, entry: '', lockUntil: 0, lastBeat: -1 }; },
      keypad(k, now) {
        const g = S.g; if (now < g.lockUntil) return;
        if (/^[0-9]$/.test(k)) { if (g.entry.length < 4) { g.entry += k; tone('key'); } }
        else if (k === '*') { g.entry = ''; tone('key'); }
        else if (k === '#') {
          if (j5Check(P, g.entry)) return win(now);
          g.entry = ''; g.lockUntil = now + C.KEYPAD_LOCK_MS; tone('ko'); vibe(300); angry(now);
          S.shakeUntil.A = now + 1200; emit({ t: 'hatch', h: 'A', act: 'shake' });
        }
      },
      tick(now) { const b = beatAtS(S, now); if (b && b.on && b.id !== S.g.lastBeat) { S.g.lastBeat = b.id; emit({ t: 'pulse' }); vibe(80); } },
      reward() { S.hatch.A = 'open'; emit({ t: 'hatch', h: 'A', act: 'open' }); },
      hint(lv) { if (lv === 3) return { d: j5Code(P)[0] }; },
    },
    j6: {
      start() { S.g = {}; },
      turned(now) { if (wordAt(S.enc) === P.j6.word) win(now); },
      reward() { S.fragShow = 2; },
      hint(lv) { if (lv === 3) return { n: 2, l: P.j6.word[1] }; },
    },
    j7: {
      // If a cable is missing or wrong when J7 starts, the J2 lines must be restored first (sub 'restore').
      start(now) { S.g = { sub: 'restore', pos: 0, cut: [false, false, false, false, false], replug: new Set(), pingT0: 0, pinged: 0 }; GAMES_IMPL.j7.check(now); },
      check(now) { const g = S.g; if (g.sub === 'restore' && S.jacks.every((p, j) => p != null && j2Correct(P, j, p))) GAMES_IMPL.j7.pings(now); },
      pings(now) { Object.assign(S.g, { sub: 'pings', pingT0: now + C.PING_LEAD_MS, pinged: 0 }); },
      tick(now) {
        const g = S.g; if (g.sub !== 'pings') return;
        const rest = P.j7.order.slice(g.pos);
        while (g.pinged < rest.length && now >= g.pingT0 + g.pinged * C.J7_PING_GAP_MS) { emit({ t: 'note', n: rest[g.pinged] }); g.pinged++; }
        if (g.pinged === rest.length && now >= g.pingT0 + (rest.length - 1) * C.J7_PING_GAP_MS + 500) g.sub = 'input';
      },
      jackOut(j, now) {
        const g = S.g; if (g.sub === 'restore') return;
        if (g.cut[j]) return;
        if (g.replug.size || g.sub !== 'input' || P.j7.order[g.pos] !== j) { g.replug.add(j); g.redUntil = now + 1200; g.red = j; tone('ko'); vibe(200); angry(now); say('j7.wrong', null, now); return; }
        g.cut[j] = true; g.pos++; emit({ t: 'blink', scr: 1 }); S.blink1At = now; tone('cut');
        if (g.pos === 5) win(now);
      },
      jackIn(j, p, now) {
        const g = S.g; if (g.sub === 'restore') return GAMES_IMPL.j7.check(now);
        if (g.replug.has(j) && j2Correct(P, j, p)) g.replug.delete(j);
      },
      press(i) { emit({ t: 'note', n: i }); },
      joyPress(now) { if (S.g.sub === 'input' || S.g.sub === 'pings') { penal(C.MAP_S); GAMES_IMPL.j7.pings(now); } },
      reward() { S.hatch.B = 'open'; emit({ t: 'hatch', h: 'B', act: 'open' }); },
      hint(lv) { if (lv === 3) return { j: P.j7.order[S.g.pos] + 1 }; },
    },
    call: {
      start(now) { S.g = { until: now + C.CALL_WAIT_MS }; },
      tick(now) { if (now >= S.g.until) { S.angryUntil = now; win(now); } },
      tx(now) { penal(C.CALL_TRAP_S); say('callTrap', null, now); S.angryUntil = now + 3000; S.stage = 'after'; S.stageT = now; tone('ko'); vibe(500); },
    },
    j8: {
      start() { S.g = { sub: 'trace', strokes: [], got: { v: false, h: false }, turn: 0, slow: 1, armed: true, keyAt: [0, 0], first: -1, phase0: 0, period: 0, flashUntil: 0 }; },
      stroke(pts, now) {
        const g = S.g; if (g.sub !== 'trace') return;
        const a = pts[0], b = pts[pts.length - 1], dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
        g.strokes.push(pts);
        if (dy >= C.STROKE_MIN_V && dx <= C.STROKE_SLANT * dy) g.got.v = true;
        else if (dx >= C.STROKE_MIN_H && dy <= C.STROKE_SLANT * dx) g.got.h = true;
        else { tone('bump'); return; }
        tone('ok');
        if (g.got.v && g.got.h) { g.sub = 'turns'; GAMES_IMPL.j8.rephase(now); g.armed = true; g.rearmAt = now; g.first = -1; g.edgeK = -1; say('j8.core', null, now); }
      },
      rephase(now) { const g = S.g; g.period = Math.round(P.j8.periods[Math.min(g.turn, 2)] * g.slow); g.phase0 = now; },
      // Real key switches latch: any edge (on or off) counts. Do not wait for a spring-back.
      key(k, on, now) {
        const g = S.g; if (g.sub !== 'turns') return;
        if (!g.armed || now < (g.rearmAt || 0)) return;
        if (g.first < 0) { g.first = now; g.edgeK = k; return; }
        if (k === g.edgeK) { g.first = now; return; }
        const ok = now - g.first <= C.KEYS_SYNC_MS && crossAligned(S, now);
        g.armed = false; g.first = -1; g.edgeK = -1;
        if (ok) { g.turn++; tone('cross'); vibe(200); if (g.turn === 3) return win(now); GAMES_IMPL.j8.rephase(now); g.armed = true; g.rearmAt = now + C.J8_REARM_MS; }
        else GAMES_IMPL.j8.miss(now, 'early');
      },
      miss(now, kind = 'early') {
        penal(C.MISS_S); tone('ko'); vibe(300); angry(now); say(kind === 'apart' ? 'j8.apart' : 'j8.early', null, now);
        // Hatches A and B are already OPEN at J8. A full shake would close the servos. J8_MISS_SHAKE (default false) = wiggle around open only.
        if (C.J8_MISS_SHAKE || S.flags.j8MissShake || S.flags.j8EarlyFeedback === 'wiggle') { S.wiggleUntil.A = now + 600; S.wiggleUntil.B = now + 600; emit({ t: 'hatch', h: 'A', act: 'wiggle' }); emit({ t: 'hatch', h: 'B', act: 'wiggle' }); }
        const g = S.g; g.armed = true; g.first = -1; g.edgeK = -1; g.rearmAt = now + C.J8_REARM_MS;
      },
      tick(now) { const g = S.g; if (g.sub === 'turns' && g.armed && now >= (g.rearmAt || 0) && g.first >= 0 && now - g.first > C.KEYS_SYNC_MS) GAMES_IMPL.j8.miss(now, 'apart'); },
      reward() { S.fragShow = 3; },
      hint(lv, now) { if (lv === 3) { S.g.slow = C.HINT3_SLOW; if (S.g.sub === 'turns') GAMES_IMPL.j8.rephase(now); } },
    },
    j9: {
      start() { S.g = { sub: 'mask', entry: '', redIdx: -1, redUntil: 0, shatterAt: 0, dieT0: 0 }; },
      down(x, y, now) {
        const g = S.g; if (g.sub !== 'mask') return;
        const i = C.J9_DIGIT_RECTS.findIndex(([rx, ry, rw, rh]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh); if (i < 0) return;
        if (P.j9.screen[i] === 4) { g.sub = 'code'; g.shatterAt = now; g.dieT0 = now; tone('shatter'); vibe(150); }
        else { g.redIdx = i; g.redUntil = now + 800; penal(C.MISS_S); tone('ko'); vibe(150); angry(now); }
      },
      keypad(k, now) {
        const g = S.g; if (g.sub !== 'code') return;
        if (/^[0-9]$/.test(k)) { if (g.entry.length < 4) { g.entry += k; tone('key'); } }
        else if (k === '*') { g.entry = ''; tone('key'); }
        else if (k === '#') { if (j9Check(P, g.entry)) return win(now); g.entry = ''; tone('ko'); vibe(150); angry(now); }
      },
      reward() { },
      hint(lv, now) { if (lv === 2 && S.g.sub === 'code') S.g.dieT0 = now; },
    },
    j10: {
      start() { S.g = { step: 0, holding: false, sealWait: false }; },
      press(i, now) { if (i !== 4 || S.g.step !== 0) return; if (wordAt(S.enc) === P.j10.word) { S.g.step = 1; tone('ok'); say('j10.holdCue', null, now); } else { tone('ko'); vibe(150); } },
      down(x, y, now) { const g = S.g; if (g.step === 1 && Math.hypot(x - C.PUPIL2.x, y - C.PUPIL2.y) <= C.PUPIL2.r) { g.step = 2; g.holding = true; tone('hold'); vibe(100); say('j10.hold', null, now); } },
      up(now) { const g = S.g; if (g.step === 2 && !g.sealWait) { g.step = 1; g.holding = false; say('j10.lost', null, now); } },
      tx(now) {
        const g = S.g;
        if (g.step === 2 && g.holding) { g.step = 3; if (S.flags.crystal) { g.sealWait = true; tone('ok'); } else win(now); return true; }
        return false;
      },
      crystal(on, now) { const g = S.g; if (g.sealWait) { if (!on) g.lifted = true; else if (g.lifted) win(now); } },
      hint(lv) { if (lv === 3) return { a: P.j10.word[0], b: P.j10.word[1] }; },
    },
  };

  function txTrap(now) { penal(C.TX_TRAP_S); say('txTrap', null, now); angry(now, 3000); tone('ko'); vibe(500); }

  function send(ev, now) {
    if (S.startAt && !S.armAt) debugStart(now);
    const G = GAMES_IMPL[S.game] || {};
    switch (ev.type) {
      case 'VOICE_DONE': voiceDone(ev.id); return;
      case 'START': if (S.phase === 'idle' && !S.briefed) { S.briefed = true; say('brief', null, now); } return;
      case 'CRYSTAL': S.crystal = !!ev.on; if (S.game === 'j10' && inPlay()) G.crystal?.(S.crystal, now); return;
      case 'ARM_ON':
        if (S.phase !== 'idle') return;
        clearVoice(); emit({ t: 'stopVoice' });
        begin(now); S.game = 'cal'; S.stage = 'play'; S.stepIdx = -1; say('arm', null, now); say('calib', null, now); vibe(300); return;
      case 'TX_ON':
        if (S.tx) return; S.tx = true;
        if (S.phase !== 'play') return;
        if (S.game === 'call' && S.stage === 'play') return G.tx(now);
        if (S.game === 'j10' && inPlay() && G.tx(now)) return;
        return txTrap(now);
      case 'TX_OFF': S.tx = false; return;
      case 'ENC_TURN': S.enc[ev.i] = (S.enc[ev.i] + (ev.d > 0 ? 1 : 19)) % 20; if (inPlay()) G.turned?.(now); return;
      case 'ENC_SET': S.enc[ev.i] = ((ev.v % 20) + 20) % 20; if (inPlay()) G.turned?.(now); return;
      case 'ENC_PRESS':
        if (S.phase === 'play' && S.game === 'cal' && ev.i === 4) { S.enc = [0, 0, 0, 0, 0]; tone('ok'); S.g = { calDone: true }; return; }
        if (inPlay()) G.press?.(ev.i, now); return;
      case 'JACK_IN': S.jacks[ev.jack] = ev.port; if (inPlay()) G.jackIn?.(ev.jack, ev.port, now); return;
      case 'JACK_OUT': S.jacks[ev.jack] = null; if (inPlay()) G.jackOut?.(ev.jack, now); return;
      case 'KEY': if (S.keys[ev.k] === !!ev.on) return; S.keys[ev.k] = !!ev.on; if (inPlay()) G.key?.(ev.k, !!ev.on, now); return;   // J8 only
      case 'KEYPAD': if (inPlay()) G.keypad?.(String(ev.key), now); return;   // J5 / J9 digit input only
      case 'JOY_DIR': if (inPlay()) G.dir?.(ev.dir, now); return;
      case 'JOY_PRESS': if (inPlay()) G.joyPress?.(now); return;
      // One packet per CYD2 gesture (logical 320×240 landscape, rotation 3, USB west). Hit tests + thresholds stay in the engine.
      case 'HINT': if (inPlay() && hintable()) hint(now); return;
      case 'STROKE': if (inPlay()) G.stroke?.([{ x: ev.x0, y: ev.y0 }, { x: ev.x1, y: ev.y1 }], now); return;
      case 'HOLD_START': if (inPlay()) G.down?.(ev.x, ev.y, now); return;
      case 'HOLD_END': if (inPlay()) G.up?.(now); return;
      case 'TAP': {
        const scr = ev.scr ?? 2, x = ev.x, y = ev.y;
        if (scr === 1) {
          if (S.phase !== 'play' || Math.hypot(x - C.PUPIL1.x, y - C.PUPIL1.y) > C.PUPIL1.r || view(S, now).cyd1.mode !== 'eye') return;
          if (now - S.tauntAt < C.TAUNT_GAP_MS || S.voicePending > 0) return;
          S.tauntAt = now; S.blink1At = now; emit({ t: 'blink', scr: 1 }); say((['eyeTap', 'taunt2', 'taunt3'][S.tauntN++ % 3]), null, now); return;
        }
        if (S.phase === 'idle') { if (!S.briefed) { S.briefed = true; say('brief', null, now); } return; }   // CYD2 '▶' = START (brief), then armCue after it ends
        if (inRect(x, y, C.HINT_RECT)) { if (inPlay() && hintable()) hint(now); return; }
        if (inPlay()) G.down?.(x, y, now); return;
      }
      default: return;
    }
  }
  const hintable = () => GAMES.includes(S.game);
  const inRect = (x, y, [rx, ry, rw, rh]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh;

  function debugStart(now) {   // ?ep=jN : the clock starts at once and the case is set as if the earlier games were won
    const idx = ORDER.indexOf(S.startAt); if (idx < 0) { S.startAt = null; return; }
    S.briefed = true; begin(now);
    if (idx > ORDER.indexOf('j2')) S.jacks = P.j2.counts.map((c) => c - 1);
    if (idx > ORDER.indexOf('j5')) S.hatch.A = 'open';
    if (idx > ORDER.indexOf('j6')) { S.eye2 = true; S.enc = P.j6.word.split('').map((ch) => ALPHA.indexOf(ch)); }
    if (idx > ORDER.indexOf('j7')) { S.hatch.B = 'open'; S.jacks = [null, null, null, null, null]; }
    enter(idx, now); S.startAt = null;
  }

  function tick(now) {
    if (S.startAt && !S.armAt) debugStart(now);
    if (S.voicePending > 0 && now - S.lastSayAt > C.VOICE_SAFETY_MS) clearVoice();
    if (S.phase === 'idle' && S.briefed && !S.armCued && S.voicePending === 0) { S.armCued = true; say('armCue', null, now); }
    if (S.phase !== 'play') return;
    if (timeLeftMs(now) <= 0) return finish(false, now);
    if (S.game === 'cal') { if (S.g.calDone && S.voicePending === 0) enter(0, now); return; }
    if (S.stage === 'intro' && S.voicePending === 0) startPlay(now);
    if (S.stage === 'play') GAMES_IMPL[S.game].tick?.(now);
    if (S.stage === 'after' && S.voicePending === 0 && (S.fragShow == null || now - S.stageT >= C.FRAG_MS)) next(now);
  }

  return {
    state: S, send, tick, timeLeftMs,
    drain() { return fx.splice(0, fx.length); },
  };
}

// J5 blink schedule: bars in left-to-right order (unused bar skipped), each blinks count times in its line colour.
function beatPlan(P) {
  const plan = []; let t = 0, id = 0;
  P.j5.bars.forEach((c, bar) => { if (c < 0) return; for (let k = 0; k < P.j5.counts[c]; k++) { plan.push({ bar, c, t0: t, t1: t + C.BEAT_ON_MS, id: id++ }); t += C.BEAT_ON_MS + C.BEAT_OFF_MS; } t += C.BEAT_BAR_GAP_MS - C.BEAT_OFF_MS; });
  return { plan, len: t + C.BEAT_CYCLE_GAP_MS };
}
const beatPlans = new WeakMap();
function beatAtS(S, now) {
  if (!beatPlans.has(S.P)) beatPlans.set(S.P, beatPlan(S.P));
  const { plan, len } = beatPlans.get(S.P), t = (now - S.g.t0) % len;
  const cyc = Math.floor((now - S.g.t0) / len);
  for (const b of plan) if (t >= b.t0 && t < b.t1) return { ...b, on: true, id: cyc * 1000 + b.id };
  return null;
}

export function crossAligned(S, now) {
  const g = S.g; if (g.sub !== 'turns') return false;
  const dt = now - g.phase0; if (dt < g.period - C.CROSS_WINDOW_MS) return false;   // first whole cross one period after the start
  const m = dt % g.period; return m <= C.CROSS_WINDOW_MS || g.period - m <= C.CROSS_WINDOW_MS;
}
export function crossAngle(S, now) { const g = S.g; return g.sub === 'turns' ? ((now - g.phase0) / g.period) * 360 % 360 : 0; }

// ---------------- view: what every output shows at time `now` ----------------
// bars: 5 x { n: lit LEDs 0..8 from the bottom, c: colour name }.  cyd1/cyd2: logical screen modes (320 x 240).
const OFF = () => ({ n: 0, c: 'off' });
export function view(S, now) {
  const P = S.P, g = S.g || {}, bars = [OFF(), OFF(), OFF(), OFF(), OFF()];
  const left = Math.max(0, S.phase === 'play' ? S.armAt + C.CLOCK_S * 1000 - S.penalty * 1000 - now : S.phase === 'idle' ? C.CLOCK_S * 1000 : (S.armAt + C.CLOCK_S * 1000 - S.penalty * 1000 - S.endAt));
  const secs = Math.ceil(left / 1000);
  const tm = { text: `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`, blink: S.phase === 'play' && secs <= 30, colon: S.phase !== 'play' || Math.floor(now / 500) % 2 === 0 };
  let mood = S.game == null || ['cal', 'j1', 'j2', 'j3'].includes(S.game) ? 'idle' : 'watching';
  if (now < S.angryUntil) mood = 'angry';
  let cyd1 = { mode: S.phase === 'idle' && !S.briefed && S.flags.crystal && !S.crystal ? 'off' : 'eye', mood, look: { x: 0, y: 0 }, blinkAt: S.blink1At };
  const hintOn = S.phase === 'play' && S.stage === 'play' && GAMES.includes(S.game);
  let cyd2 = { mode: S.eye2 ? 'eye2' : 'blank', hint: hintOn };
  const letters = () => ({ mode: 'letters', letters: S.enc.map((i) => ALPHA[i]), hint: hintOn });
  const lights = S.flags.lights ? { arm: S.phase === 'idle', tx: false } : null;

  if (S.phase === 'idle') cyd2 = { mode: 'start', hint: false };
  else if (S.phase === 'won' || S.phase === 'lost') {
    const dt = now - S.endAt;
    if (S.phase === 'won') { const k = Math.max(0, 1 - dt / C.WIN_TEAL_MS); for (let b = 0; b < 5; b++) bars[b] = { n: Math.round(8 * k), c: 'teal' }; cyd1 = { mode: dt > 9000 ? 'off' : 'eye', mood: 'defused', look: { x: 0, y: 0 } }; }
    else { for (let b = 0; b < 5; b++) bars[b] = { n: 8, c: 'white' }; cyd1 = { mode: 'eye', mood: 'boom', look: { x: 0, y: 0 } }; }
    const el = Math.ceil(S.endElapsed / 1000);
    cyd2 = { mode: 'end', time: `${Math.floor(el / 60)}:${String(el % 60).padStart(2, '0')}`, bulbs: S.hintsUsed, won: S.phase === 'won', hint: false };
  } else if (S.game === 'cal') cyd2 = { mode: 'cal', letters: ['A', 'A', 'A', 'A', 'A'], done: !!g.calDone, hint: false };
  else if (S.stage === 'after' && S.fragShow != null && now - S.stageT < C.FRAG_MS) cyd2 = { mode: 'frag', digit: P.frags[S.fragShow], colour: FRAG_COLOURS[S.fragShow], hint: false };
  else if (S.stage === 'play' || (S.stage === 'after' && S.game !== 'call')) {
    switch (S.game) {
      case 'j1': {
        const cyc = C.LETTER_MS + C.LETTER_GAP_MS, t = Math.max(0, now - (g.t0 || now)), k = Math.floor(t / cyc) % 5, on = t % cyc < C.LETTER_MS;
        const knob = P.j1.order[k];
        cyd1 = { mode: 'letter', ch: on ? P.j1.word[knob] : '', mood };
        if (now < g.fbUntil) g.fb.forEach((ok, b) => { bars[b] = ok ? { n: 8, c: 'green' } : OFF(); });
        else if (on && S.stage === 'play') bars[knob] = { n: 8, c: 'white' };
        cyd2 = letters(); break;
      }
      case 'j2': {
        for (let j = 0; j < 5; j++) {
          const p = S.jacks[j];
          if (p != null && j2Correct(P, j, p)) bars[j] = { n: 8, c: BAR_OF_LINE[p] };
          else if (p != null || now < (g.redUntil?.[j] || 0)) bars[j] = Math.floor(now / 250) % 2 ? { n: 8, c: 'red', blink: true } : { n: P.j2.counts[j], c: 'white', blink: true };
          else bars[j] = { n: P.j2.counts[j], c: 'white' };
        }
        cyd1.look = { x: ((g.last ?? 2) - 2) / 2, y: 0.6 };
        cyd2 = { mode: 'rings', fill: S.jacks.map((p, j) => (p != null && j2Correct(P, j, p) ? BAR_OF_LINE[p] : null)), hint: hintOn }; break;
      }
      case 'j3': {
        for (let b = 0; b < 5; b++) if (now < (g.lit?.[b] || 0)) bars[b] = { n: 8, c: 'cyan' };
        cyd1 = { mode: 'sonar', sweep: (now / 8) % 360, blips: (g.blips || []).filter((x) => now - x.at < 1800).map((x) => ({ a: x.a, age: (now - x.at) / 1800 })), mood };
        cyd2 = { mode: 'dots', n: 4, filled: g.pos || 0, round: g.round || 0, hint: hintOn }; break;
      }
      case 'j4': {
        const m = P.j4, pos = g.pos ?? m.start, px = pos % m.w, py = (pos / m.w) | 0, ex = m.exit % m.w, ey = (m.exit / m.w) | 0;
        const a = Math.round(Math.atan2(ey - py, ex - px) / (Math.PI / 4)) * (Math.PI / 4);
        cyd1.look = pos === m.exit ? { x: 0, y: 0 } : { x: Math.round(Math.cos(a) * 100) / 100, y: Math.round(Math.sin(a) * 100) / 100 };
        cyd2 = { mode: now < (g.mapUntil || 0) ? 'map' : 'maze', cells: m.cells, w: m.w, h: m.h, pos, exit: m.exit, hint: hintOn }; break;
      }
      case 'j5': {
        const b = S.stage === 'play' ? beatAtS(S, now) : null;
        if (b) bars[b.bar] = { n: 8, c: BAR_OF_LINE[b.c] };
        cyd1.beat = !!b;
        const locked = now < (g.lockUntil || 0);
        cyd2 = { mode: 'boxes', entry: g.entry || '', locked, hint: hintOn }; break;
      }
      case 'j6': {
        const T = P.j6.word.split('').map((ch) => ALPHA.indexOf(ch));
        const dist = P.j6.targets.reduce((s, k) => s + Math.min(19, Math.abs(S.enc[k] - T[k])), 0);
        cyd1 = { mode: 'eq', cols: S.enc.map((lv, k) => ({ lvl: lv, target: P.j6.targets.includes(k) ? T[k] : null, ok: P.j6.targets.includes(k) && lv === T[k] })), noise: Math.min(1, dist / 30), mood };
        cyd2 = letters(); break;
      }
      case 'j7': {
        if (g.sub === 'restore') for (let j = 0; j < 5; j++) { const p = S.jacks[j]; bars[j] = p != null && j2Correct(P, j, p) ? OFF() : { n: P.j2.counts[j], c: 'white' }; }
        if (now < (g.redUntil || 0)) bars[g.red] = { n: 8, c: 'red' };
        for (const j of g.replug || []) bars[j] = Math.floor(now / 300) % 2 ? { n: 8, c: 'red', blink: true } : OFF();
        cyd2 = { mode: 'eye2', hint: hintOn }; break;
      }
      case 'j8': {
        if (g.sub === 'trace') cyd2 = { mode: 'trace', strokes: g.strokes, live: S.touch?.pts || null, got: g.got, hint: hintOn };
        else { cyd1 = { mode: 'cross', angle: crossAngle(S, now), aligned: crossAligned(S, now), mood }; cyd2 = { mode: 'dots', n: 3, filled: g.turn, hint: hintOn }; }
        if (S.stage === 'after') cyd2 = { mode: 'dots', n: 3, filled: 3, hint: false };
        break;
      }
      case 'j9': {
        cyd1 = { ...cyd1, mood: now < S.angryUntil ? 'angry' : 'watching', twin: true };
        const digits = P.j9.screen.map((x, i) => ({ d: x === 4 ? P.j9.fake : P.frags[x], c: x === 4 ? 'yellow' : FRAG_COLOURS[x], fake: x === 4, red: i === g.redIdx && now < g.redUntil }));
        if (g.sub === 'mask') cyd2 = { mode: 'digits', digits, hint: hintOn };
        else {
          const dead = Math.floor((now - g.dieT0) / C.BAR_DIE_MS);
          P.j9.barCols.forEach((c, b) => { const rank = P.j9.dieOrder.indexOf(b); bars[b] = rank < dead ? OFF() : { n: 8, c: FRAG_COLOURS[c] }; });
          cyd2 = { mode: 'digits', digits: digits.map((d) => (d.fake ? { ...d, gone: true, shatter: Math.min(1, (now - g.shatterAt) / 600) } : d)), entry: (g.entry || '').length, hint: hintOn };
        }
        break;
      }
      case 'j10': {
        if (g.step >= 1) bars[0] = { n: 8, c: 'teal' };
        if (g.step >= 2) bars[1] = { n: 8, c: 'teal' };
        if (g.step >= 3) bars[2] = { n: 8, c: 'teal' };
        cyd1 = { ...cyd1, mood: g.step >= 2 ? 'angry' : 'watching', twin: g.step < 1, tremble: g.step >= 2 };
        cyd2 = g.step === 0 ? letters() : { mode: 'eye2', pupil: true, holding: !!g.holding, sealWait: !!g.sealWait, hint: hintOn };
        break;
      }
      case 'call': break;
    }
  }
  if (S.game === 'call' && S.phase === 'play') { cyd1.mood = 'angry'; cyd2 = { mode: 'eye2', hint: false }; }
  // Optional lever lights: ARM pulses blue before ARM; TRANSMIT red during the fake call (temptation) and from the end of J9.
  if (lights) lights.tx = S.phase === 'play' && (S.game === 'call' || S.game === 'j10' || (S.game === 'j9' && S.stage === 'after'));
  return {
    bars, cyd1, cyd2, tm, lights,
    hatch: { A: S.hatch.A, B: S.hatch.B, shakeA: now < S.shakeUntil.A, shakeB: now < S.shakeUntil.B, wiggleA: now < S.wiggleUntil.A, wiggleB: now < S.wiggleUntil.B },
    phase: S.phase, game: S.game, stage: S.stage,
    needMove: S.phase === 'play' && S.stage === 'play' && ((S.game === 'j8' && S.g.sub === 'trace') || (S.game === 'j10' && (S.g.step === 1 || S.g.holding))),
  };
}