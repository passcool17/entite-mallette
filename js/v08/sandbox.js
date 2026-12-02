// Entité v0.8 sandbox: play one épreuve alone (sandbox.html?ep=<id>&seed=N, &debug=1 shows the answer).
// All player text comes from strings/en.json. Side cues are strict: whole LEFT or whole RIGHT channel (pan −1 / +1).
import * as codebreaker from './ep-codebreaker.js';
import * as liar from './ep-liar.js';
import * as nextinline from './ep-nextinline.js';

const EPS = { codebreaker, liar, nextinline };
const BATCHES = [['codebreaker', 'liar', 'nextinline']];
const DEMO_SEEDS = [1, 2, 3, 4];
const TIME_S = 90, PENALTY_S = 10, LOCK_MS = 3000, BLINK_S = 30;

let S = {};                                   // strings
const t = (k, v = {}) => (S[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => (v[n] ?? ''));
const $app = () => document.getElementById('app');
const announce = (s) => { document.getElementById('status').textContent = s; };

function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return e;
}

// ---------- audio: strict L / R ----------
let ac = null;
function audio() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { ac = null; } }
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}
// side: 'L' | 'R' | null (null = mono to both amps, like today's firmware)
function tone(side, freq = 880, dur = 0.12, type = 'square', vol = 0.12) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  let out = g;
  if (side && a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = side === 'L' ? -1 : 1; g.connect(p); out = p; }
  out.connect(a.destination); o.connect(g); o.start(); o.stop(a.currentTime + dur + 0.02);
}
const sfx = {
  key: () => tone(null, 1200, 0.04, 'square', 0.06),
  bad: () => { tone(null, 160, 0.35, 'sawtooth', 0.18); },
  good: () => { tone(null, 660, 0.12); setTimeout(() => tone(null, 990, 0.2), 130); },
  side: (s) => { tone(s, 1320, 0.08); setTimeout(() => tone(s, 1320, 0.08), 110); },
};
function pulse(side, on) {
  document.querySelectorAll(side ? `.spk[data-side="${side}"]` : '.spk').forEach((e) => e.classList.toggle('on', on));
}
let speakToken = 0;
function stopSpeech() { speakToken++; try { speechSynthesis.cancel(); } catch {} pulse(null, false); document.querySelectorAll('.bubble').forEach((b) => b.classList.remove('on')); }
// speak one line. TTS cannot be panned, so a side line is announced by a whole-channel chirp on that side,
// plus the speaker pulse on screen. The firmware mirror will play the voice clip on that amp only.
function say(text, side = null) {
  const my = speakToken;
  return new Promise((done) => {
    if (side) sfx.side(side);
    pulse(side, true);
    const bubble = side && document.querySelector(`.bubble[data-side="${side}"]`); if (bubble) bubble.classList.add('on');
    const fin = () => { if (my !== speakToken) return done(); pulse(side, false); if (bubble) bubble.classList.remove('on'); done(); };
    const fallback = Math.min(9000, 600 + text.length * 60);
    let ended = false;
    const end = () => { if (!ended) { ended = true; fin(); } };
    setTimeout(() => {
      try {
        if ('speechSynthesis' in window) {
          const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 1.0;
          u.onend = end; u.onerror = end; speechSynthesis.speak(u);
          setTimeout(end, fallback + 4000);
        } else setTimeout(end, fallback);
      } catch { setTimeout(end, fallback); }
    }, side ? 260 : 0);
  });
}

// ---------- shared chrome ----------
function eyeSvg() {
  return h('div', { class: 'eye', id: 'eye', role: 'img', 'aria-label': t('eye.calm') },
    (() => { const d = document.createElement('div'); d.innerHTML = '<svg viewBox="0 0 56 56" aria-hidden="true"><path class="lidline" d="M4 28 Q28 6 52 28 Q28 50 4 28Z" fill="none" stroke-width="3"/><circle class="iris" cx="28" cy="28" r="9"/><circle cx="28" cy="28" r="3.5" fill="#000"/></svg>'; return d.firstChild; })());
}
function mood(m) { const e = document.getElementById('eye'); if (!e) return; e.className = 'eye ' + m; e.setAttribute('aria-label', t('eye.' + m)); }
function speaker(side) { return h('div', { class: 'spk', 'data-side': side, 'aria-hidden': 'true' }, h('div', { class: 'grill' }), h('span', {}, t(side === 'L' ? 'app.speakerL' : 'app.speakerR'))); }
const fmt = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const url = (ep, seed, extra = '') => `sandbox.html?ep=${ep}&seed=${seed}${extra}`;

// ---------- game ----------
const G = { ep: null, seed: 0, p: null, deadline: 0, mistakes: 0, done: true, t0: 0, timer: 0, debug: false };

function startTimer() {
  G.t0 = performance.now(); G.deadline = G.t0 + TIME_S * 1000; G.done = false;
  const tick = () => {
    if (G.done) return;
    const left = (G.deadline - performance.now()) / 1000;
    const el = document.getElementById('tm'); if (el) { el.textContent = fmt(left); el.classList.toggle('blink', left <= BLINK_S); }
    if (left <= 0) return finish(false, t('app.timeUp'));
    G.timer = requestAnimationFrame(tick);
  };
  tick();
}
function wrong(target) {
  G.mistakes++; G.deadline -= PENALTY_S * 1000; sfx.bad(); mood('angry');
  setMsg(t('app.wrong', { s: PENALTY_S }), 'bad'); announce(t('app.wrong', { s: PENALTY_S }));
  if (target) { target.classList.remove('shake'); void target.offsetWidth; target.classList.add('shake'); }
  setTimeout(() => { if (!G.done) mood('calm'); }, 1500);
}
function setMsg(s, cls = '') { const m = document.getElementById('msg'); if (m) { m.textContent = s; m.className = 'msg ' + cls; } }
function finish(win, why = '') {
  if (G.done) return; G.done = true; cancelAnimationFrame(G.timer); stopSpeech();
  const secs = Math.round((performance.now() - G.t0) / 1000);
  mood(win ? 'pleased' : 'angry'); (win ? sfx.good : sfx.bad)();
  const ans = VIEWS[G.ep].answerText(G.p);
  const card = h('div', { class: 'card ' + (win ? 'win' : 'lose'), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'res-h' },
    h('h2', { id: 'res-h' }, t(win ? 'app.solved' : 'app.failed')),
    h('p', {}, win ? t('app.solvedIn', { s: secs, m: G.mistakes }) : why),
    win ? null : h('p', {}, t('app.answerWas', { a: ans })),
    h('div', { class: 'row' },
      h('a', { class: 'btn primary', href: url(G.ep, G.seed + 1, G.debug ? '&debug=1' : ''), style: 'display:inline-grid;place-items:center;text-decoration:none;color:inherit' }, t('app.otherSeed')),
      h('a', { class: 'btn ghost', href: 'sandbox.html', style: 'display:inline-grid;place-items:center;text-decoration:none;color:inherit' }, t('app.back'))));
  const ov = h('div', { class: 'overlay' }, card);
  document.body.append(ov); ov.querySelector('a').focus();
  announce(card.textContent);
}

// ---------- épreuve views ----------
const VIEWS = {
  codebreaker: {
    answerText: (p) => p.answer,
    intro: () => [{ text: t('codebreaker.voice') }],
    screen(p) {
      return h('div', {}, h('p', { class: 'panel-label' }, t('codebreaker.panel')),
        h('div', { class: 'log' }, p.guesses.map((g) => h('div', { class: 'line', 'aria-label': `${g.code.split('').join(' ')}: ${t('codebreaker.exactAria', { n: g.exact })}, ${t('codebreaker.misplacedAria', { n: g.misplaced })}` },
          h('span', { 'aria-hidden': 'true' }, g.code),
          h('span', { class: 'pegs', 'aria-hidden': 'true' },
            g.exact + g.misplaced === 0 ? h('span', { class: 'peg none' }, '—') : null,
            Array.from({ length: g.exact }, () => h('span', { class: 'peg x' })),
            Array.from({ length: g.misplaced }, () => h('span', { class: 'peg m' })))))));
    },
    controls(p) {
      let entry = '', locked = false;
      const disp = h('div', { class: 'entry', id: 'entry', 'aria-live': 'polite' }, '_ _ _');
      const show = () => { disp.textContent = locked ? t('codebreaker.locked') : (entry + '___').slice(0, 3).split('').join(' '); disp.classList.toggle('locked', locked); };
      const press = (k) => {
        if (G.done || locked) return; sfx.key();
        if (k === '*') entry = '';
        else if (k === '#') {
          if (entry.length !== 3) return;
          if (codebreaker.check(p, entry)) { show(); return finish(true); }
          wrong(disp); entry = ''; locked = true; show();
          setTimeout(() => { locked = false; show(); }, LOCK_MS); return;
        } else if (entry.length < 3) entry += k;
        show();
      };
      document.onkeydown = (e) => { if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === 'Enter' || e.key === '#') press('#'); else if (e.key === 'Backspace' || e.key === 'Escape' || e.key === '*') press('*'); };
      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
      return [h('p', { class: 'rule' }, t('codebreaker.rule')), disp, h('p', { class: 'rule' }, t('codebreaker.entry')),
        h('div', { class: 'keypad' }, keys.map((k) => h('button', { class: 'btn', type: 'button', onclick: () => press(k) }, k)))];
    },
  },

  liar: {
    answerText: (p) => p.answer,
    stmt: (st) => t('liar.stmt.' + st.kind, { d: st.door }),
    intro(p) { return [{ text: t('liar.voice') }, { text: this.stmt(p.say.L), side: 'L' }, { text: this.stmt(p.say.R), side: 'R' }]; },
    screen(p) {
      return h('div', { class: 'bubbles' },
        h('div', { class: 'bubble', 'data-side': 'L' }, h('b', {}, t('liar.left')), this.stmt(p.say.L)),
        h('div', { class: 'bubble', 'data-side': 'R' }, h('b', {}, t('liar.right')), this.stmt(p.say.R)));
    },
    controls(p) {
      let sel = null;
      const dA = h('div', { class: 'door', 'aria-hidden': 'true' }, t('liar.doorA')), dB = h('div', { class: 'door', 'aria-hidden': 'true' }, t('liar.doorB'));
      const hint = h('p', { class: 'rule', 'aria-live': 'polite' }, '');
      const pick = (d) => { if (G.done) return; sfx.key(); sel = d; dA.classList.toggle('sel', d === 'A'); dB.classList.toggle('sel', d === 'B'); hint.textContent = t('liar.selected', { d }); };
      const open = () => {
        if (G.done || !sel) return;
        const door = sel === 'A' ? dA : dB;
        if (liar.check(p, sel)) { door.classList.add('open'); return finish(true); }
        door.classList.add('boom'); wrong(door); setTimeout(() => door.classList.remove('boom'), 1200);
      };
      document.onkeydown = (e) => { if (e.key === 'ArrowLeft') pick('A'); else if (e.key === 'ArrowRight') pick('B'); else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
      // only the arrows that matter: left / right + press (no up / down on this step)
      return [h('p', { class: 'rule' }, t('liar.rule')), h('p', { class: 'hp' }, t('app.headphones')),
        h('div', { class: 'doors' }, dA, dB), hint,
        h('div', { class: 'joy' },
          h('button', { class: 'btn arrow', type: 'button', 'aria-label': t('liar.joyLeft'), onclick: () => pick('A') }, '◀'),
          h('button', { class: 'stick', type: 'button', 'aria-label': t('liar.joyPress'), onclick: open }, '●'),
          h('button', { class: 'btn arrow', type: 'button', 'aria-label': t('liar.joyRight'), onclick: () => pick('B') }, '▶'))];
    },
  },

  nextinline: {
    answerText: (p) => `${p.answer.count} × ${t('colour.' + p.answer.colour)}`,
    intro: () => [{ text: t('nextinline.voice') }],
    bar(n, count, colour, target = false) {
      return h('div', { class: 'bar' + (target ? ' target' : ''), 'aria-label': `${t('nextinline.bar', { n })}: ${count} ${t('colour.' + colour)}` },
        h('span', { class: 'lbl', 'aria-hidden': 'true' }, `B${n}`),
        Array.from({ length: nextinline.LEDS }, (_, i) => h('span', { class: `led c-${colour}${i < count ? ' on' : ''}`, 'aria-hidden': 'true' })));
    },
    screen(p) {
      return h('div', {}, h('p', { class: 'panel-label' }, t('nextinline.title')), h('div', { class: 'bars', id: 'bars' },
        p.bars.map((b, i) => this.bar(i + 1, b.count, b.colour)), this.bar(5, 0, 'red', true)));
    },
    controls(p) {
      const cols = nextinline.COLOURS;
      let n = 0, c = 0;
      const v1 = h('span', { class: 'val' }), v2 = h('span', { class: 'val' });
      const show = () => {
        v1.textContent = String(n); v2.textContent = t('colour.' + cols[c]); v2.className = 'val c-' + cols[c];
        const bars = document.getElementById('bars'); bars.lastChild.replaceWith(this.bar(5, n, cols[c], true));
      };
      const turn = (k, d) => { if (G.done) return; sfx.key(); if (k === 1) n = (n + d + nextinline.LEDS + 1) % (nextinline.LEDS + 1); else c = (c + d + cols.length) % cols.length; show(); };
      const lock = (el) => { if (G.done) return; if (nextinline.check(p, { count: n, colour: cols[c] })) return finish(true); wrong(el); };
      const knob = (k, label, val) => {
        const box = h('div', { class: 'knob' }, h('p', { class: 'panel-label' }, label), val,
          h('div', { class: 'turn' },
            h('button', { class: 'btn', type: 'button', 'aria-label': `${label}: ${t('nextinline.minus')}`, onclick: () => turn(k, -1) }, '−'),
            h('button', { class: 'cap', type: 'button', 'aria-label': `${label}: ${t('nextinline.lock')}`, onclick: () => lock(box) }, '⏎'),
            h('button', { class: 'btn', type: 'button', 'aria-label': `${label}: ${t('nextinline.plus')}`, onclick: () => turn(k, 1) }, '+')));
        return box;
      };
      setTimeout(show);
      document.onkeydown = null;
      return [h('p', { class: 'rule' }, t('nextinline.rule')),
        h('div', { class: 'knobs' }, knob(1, t('nextinline.e1'), v1), knob(2, t('nextinline.e2'), v2)),
        h('p', { class: 'rule' }, t('nextinline.lock'))];
    },
  },
};

async function playIntro() {
  stopSpeech(); const my = speakToken;
  for (const line of VIEWS[G.ep].intro(G.p)) { if (my !== speakToken || G.done) return; await say(line.text, line.side || null); }
}

function renderGame(ep, seed, debug) {
  const mod = EPS[ep];
  G.ep = ep; G.seed = seed; G.debug = debug; G.p = mod.generate(seed); G.mistakes = 0; G.done = true;
  const V = VIEWS[ep];
  document.title = `${t(ep + '.title')} — ${t('app.sandbox')}`;
  const app = $app(); app.replaceChildren();
  app.append(
    h('header', { class: 'top' }, h('span', { class: 'tag' }, t('app.sandbox')), h('h1', {}, t(ep + '.title')), h('span', { class: 'seed' }, t('app.seed', { seed })),
      h('span', { class: 'tm1637', id: 'tm', role: 'timer', 'aria-label': t('app.timer') }, fmt(TIME_S))),
    h('div', { class: 'case' },
      h('section', { class: 'lid', 'aria-label': t('app.cyd2') },
        speaker('L'),
        h('div', { class: 'screens' },
          h('div', { class: 'cyd1' }, eyeSvg(), h('p', { class: 'voice' }, t(ep + '.voice'))),
          h('div', { class: 'cyd2' }, V.screen(G.p))),
        speaker('R')),
      h('section', { class: 'base' }, V.controls(G.p),
        h('p', { class: 'msg', id: 'msg' }, ''),
        h('div', { class: 'row' },
          h('button', { class: 'btn ghost', type: 'button', 'aria-label': t('app.replayAria'), onclick: () => { audio(); playIntro(); } }, t('app.replay')),
          h('a', { class: 'btn ghost', href: url(ep, seed + 1, debug ? '&debug=1' : ''), style: 'display:inline-grid;place-items:center;text-decoration:none;color:inherit' }, t('app.otherSeed')),
          h('a', { class: 'btn ghost', href: 'sandbox.html', style: 'display:inline-grid;place-items:center;text-decoration:none;color:inherit' }, t('app.back'))),
        debug ? h('p', { class: 'dbg' }, t('app.debugAnswer', { a: V.answerText(G.p) }) + ` · tries ${G.p.tries}`) : null)));
  const ov = h('div', { class: 'overlay', id: 'start' },
    h('div', { class: 'card' }, h('h2', {}, t(ep + '.title')), h('p', {}, t(ep + '.rule')),
      ep === 'liar' ? h('p', { class: 'hp' }, t('app.headphones')) : null,
      h('p', { class: 'rule' }, t('app.startHint')),
      h('button', { class: 'btn primary', type: 'button', onclick: () => { audio(); ov.remove(); startTimer(); playIntro(); } }, t('app.start'))));
  document.body.append(ov); ov.querySelector('button').focus();
}

function renderIndex() {
  document.onkeydown = null;
  const app = $app(); app.replaceChildren();
  app.append(h('header', { class: 'top' }, h('span', { class: 'tag' }, t('app.sandbox')), h('h1', {}, t('app.title'))),
    h('p', { class: 'rule' }, t('app.pick')),
    ...BATCHES.flatMap((b, i) => [h('h2', { class: 'panel-label' }, t('app.batch', { n: i + 1 })),
      h('ul', { class: 'list' }, b.map((ep) => h('li', {}, h('strong', {}, t(ep + '.title')), h('span', { class: 'rule' }, t(ep + '.rule')),
        h('div', { class: 'seeds' }, DEMO_SEEDS.map((s) => h('a', { href: url(ep, s) }, t('app.seed', { seed: s })))))))]));
}

async function main() {
  S = await (await fetch('strings/en.json')).json();
  document.documentElement.lang = 'en';
  const q = new URLSearchParams(location.search);
  const ep = q.get('ep'); const seed = Math.max(0, parseInt(q.get('seed') || '1', 10) || 0);
  if (ep && EPS[ep]) renderGame(ep, seed, q.get('debug') === '1'); else { document.title = t('app.title'); renderIndex(); }
}
main();
