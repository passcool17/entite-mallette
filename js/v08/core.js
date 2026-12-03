// Entité v0.8 sandbox core: strings, DOM helper, strict L / R audio, eye, timer, result, shared mallette widgets.
// All player text comes from strings/en.json (t()). Side cues: whole LEFT or whole RIGHT channel (pan −1 / +1).
import { cueOfText, fileOf, loadEnVoices } from './voice-en.js';
export { loadEnVoices };
export let S = {};
export async function loadStrings() { S = await (await fetch('strings/en.json')).json(); }
export const t = (k, v = {}) => (S[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => (v[n] ?? ''));
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const announce = (s) => { const e = document.getElementById('status'); if (e) e.textContent = s; };
export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') e.setAttribute('style', v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return e;
}
const SVGNS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs = {}) { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }

// ---------- state ----------
export const PENALTY_S = 10, BLINK_S = 30;
// Real-case host (case.js) fills HW with adapters bound to the v0.7.5 case controls (keypad, encoders, joystick, keys, jacks, cables, eye, speakers).
// In the sandbox HW stays empty and every widget below builds its own DOM as before.
export const HW = {};
export const G = { ep: null, seed: 0, p: null, view: null, deadline: 0, t0: 0, done: true, mistakes: 0, errPen: 0, debug: false, cleanups: [], raf: 0, campaign: null };
export const onCleanup = (fn) => G.cleanups.push(fn);
export function later(fn, ms) { const id = setTimeout(() => { if (!G.done) fn(); }, ms); onCleanup(() => clearTimeout(id)); return id; }
export function every(fn, ms) { const id = setInterval(() => { if (!G.done) fn(); }, ms); onCleanup(() => clearInterval(id)); return id; }
export const timeLeft = () => (G.deadline - performance.now()) / 1000;
export const shownSeconds = () => Math.max(0, Math.ceil(timeLeft()));      // what the TM1637 shows
export const fmt = (x) => { x = Math.max(0, Math.ceil(x)); return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; };
export const url = (ep, seed, extra = '') => `sandbox.html?ep=${ep}&seed=${seed}${extra}`;

// ---------- audio: strict L / R ----------
let ac = null;
export function audio() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { ac = null; } }
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}
function route(a, node, side) {   // side 'L' | 'R' → that whole channel only; null → mono to both amps
  if (side && a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = side === 'L' ? -1 : 1; node.connect(p); p.connect(a.destination); }
  else node.connect(a.destination);
}
export function tone(side, freq = 880, dur = 0.12, type = 'square', vol = 0.12) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  o.connect(g); route(a, g, side); o.start(); o.stop(a.currentTime + dur + 0.02);
}
// a steady tone on one whole channel (Tuning Fork)
export function hold(side, freq, vol = 0.09) {
  const a = audio(); if (!a) return { set() {}, stop() {} };
  const o = a.createOscillator(), g = a.createGain();
  o.type = 'sine'; o.frequency.value = freq; g.gain.value = 0;
  g.gain.linearRampToValueAtTime(vol, a.currentTime + 0.15);
  o.connect(g); route(a, g, side); o.start();
  const ctl = { set: (f) => o.frequency.setTargetAtTime(f, a.currentTime, 0.01), stop: () => { try { g.gain.setTargetAtTime(0, a.currentTime, 0.03); o.stop(a.currentTime + 0.2); } catch {} } };
  onCleanup(ctl.stop);
  return ctl;
}
export const NOTES = [262, 330, 392, 494, 587];
export const sfx = {
  key: () => tone(null, 1200, 0.04, 'square', 0.06),
  bad: () => tone(null, 160, 0.35, 'sawtooth', 0.18),
  good: () => { tone(null, 660, 0.12); setTimeout(() => tone(null, 990, 0.2), 130); },
  side: (sd) => { tone(sd, 1320, 0.08); setTimeout(() => tone(sd, 1320, 0.08), 110); },
  note: (i) => tone(null, NOTES[i % NOTES.length], 0.32, 'triangle', 0.16),
};
export function pulse(side, on) {
  if (HW.pulse) return HW.pulse(side, on);
  document.querySelectorAll(side ? `.spk[data-side="${side}"]` : '.spk').forEach((e) => e.classList.toggle('on', on));
}
export function blip(side, ms = 350) { pulse(side, true); setTimeout(() => pulse(side, false), ms); }
let speakToken = 0;
let voiceEl = null;
function stopVoiceEl() {
  if (!voiceEl) return;
  const a = voiceEl; voiceEl = null;
  try { a.onended = null; a.onerror = null; a.pause(); a.removeAttribute('src'); a.load(); } catch {}
}
export function stopSpeech() {
  speakToken++;
  stopVoiceEl();
  HW.caption?.('');
  try { speechSynthesis.cancel(); } catch {}
  pulse(null, false); G.view?.speak?.(null, false);
  document.querySelectorAll('.bubble').forEach((b) => b.classList.remove('on'));
}
// English mp3 when the exact line is in voix/en/manifest.json with mp3Ready; else speechSynthesis.
// TTS cannot be panned: a side line gets a whole-channel chirp on that side + the speaker pulse + its bubble.
export function say(text, side = null, bubbleKey = side) {
  const my = speakToken;
  return new Promise((done) => {
    HW.caption?.(text, side);
    if (side) sfx.side(side);
    pulse(side, true); G.view?.speak?.(side, true);
    const bubble = bubbleKey && document.querySelector(`.bubble[data-b="${bubbleKey}"]`); if (bubble) bubble.classList.add('on');
    let ended = false;
    const end = () => { if (ended) return; ended = true; if (my === speakToken) { stopVoiceEl(); HW.caption?.(''); pulse(side, false); G.view?.speak?.(side, false); if (bubble) bubble.classList.remove('on'); } done(); };
    const tts = () => {
      if (my !== speakToken) return end();
      const fallback = Math.min(9000, 500 + text.length * 60);
      try {
        if ('speechSynthesis' in window) {
          const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 1.0;
          u.onend = end; u.onerror = end; speechSynthesis.speak(u);
          setTimeout(end, fallback + 4000);
        } else setTimeout(end, fallback);
      } catch { setTimeout(end, fallback); }
    };
    const start = () => {
      if (my !== speakToken) return end();
      const cue = cueOfText(text);
      const src = cue?.mp3Ready ? fileOf(cue.id) : null;
      if (typeof window !== 'undefined') window.__voiceEnLast = src ? { mode: 'mp3', id: cue.id, src } : { mode: 'tts', id: null, src: null };
      if (!src) return tts();
      stopVoiceEl();
      const a = new Audio(src);
      a.preload = 'auto';
      voiceEl = a;
      a.onended = end;
      a.onerror = () => { if (my === speakToken) tts(); };
      const safety = setTimeout(end, 25000);
      const clear = () => clearTimeout(safety);
      a.addEventListener('ended', clear, { once: true });
      a.addEventListener('error', clear, { once: true });
      const p = a.play();
      if (p && p.catch) p.catch(() => { if (my === speakToken) tts(); });
    };
    setTimeout(start, side ? 260 : 0);
  });
}
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const speechToken = () => speakToken;

// ---------- eye (CYD1) and speakers ----------
export function eyeSvg() {
  const svg = s('svg', { viewBox: '0 0 56 56', 'aria-hidden': 'true' });
  svg.append(s('path', { class: 'lidline', d: 'M4 28 Q28 6 52 28 Q28 50 4 28Z', fill: 'none', 'stroke-width': '3' }));
  const pup = s('g', { class: 'pupil' }); pup.append(s('circle', { class: 'iris', cx: 28, cy: 28, r: 9 }), s('circle', { cx: 28, cy: 28, r: 3.5, fill: '#000' }));
  svg.append(pup);
  return h('div', { class: 'eye calm', id: 'eye', role: 'img', 'aria-label': t('eye.calm') }, svg);
}
export function mood(m) {
  if (HW.mood) return HW.mood(m); const e = document.getElementById('eye'); if (!e) return; e.classList.remove('calm', 'angry', 'pleased'); e.classList.add(m); e.setAttribute('aria-label', t('eye.' + m)); }
export function gaze(side) {
  if (HW.gaze) return HW.gaze(side); const e = document.getElementById('eye'); if (!e) return; e.classList.remove('gaze-L', 'gaze-R'); if (side) { e.classList.add('gaze-' + side); e.setAttribute('aria-label', t('gaze.looks' + side)); } }
export function eyeCue(colour) {
  if (HW.eyeCue) return HW.eyeCue(colour); const e = document.getElementById('eye'); if (!e) return; e.classList.remove('cue-green', 'cue-red'); if (colour) { e.classList.add('cue-' + colour); e.setAttribute('aria-label', t('simon.eye.' + colour)); } }
export function speaker(side) { return h('div', { class: 'spk', 'data-side': side, 'aria-hidden': 'true' }, h('div', { class: 'grill' }), h('span', {}, t(side === 'L' ? 'app.speakerL' : 'app.speakerR'))); }

// ---------- timer, mistakes, result ----------
export function startTimer(seconds) {
  G.t0 = performance.now(); G.deadline = G.t0 + seconds * 1000; G.done = false;
  const tick = () => {
    if (G.done) return;
    const left = timeLeft();
    const el = document.getElementById('tm'); if (el) { el.textContent = fmt(left); el.classList.toggle('blink', left <= BLINK_S); }
    if (left <= 0) return finish(false, t('app.timeUp'));
    G.raf = requestAnimationFrame(tick);
  };
  tick();
}
export function setMsg(x, cls = '') {
  if (HW.setMsg) return HW.setMsg(x, cls); const m = document.getElementById('msg'); if (m) { m.textContent = x; m.className = 'msg ' + cls; } }
export function shake(el) { if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
export function wrong(target, penalty = PENALTY_S, msgKey = 'app.wrong') {
  G.mistakes++; G.errPen += penalty || 0; if (penalty) G.deadline -= penalty * 1000; sfx.bad();
  if (!G.view?.noMood) { mood('angry'); later(() => mood('calm'), 1500); }
  const m = t(msgKey, { s: penalty }); setMsg(m, 'bad'); announce(m); shake(target);
}
export function finish(win, why = '') {
  if (G.done) return; G.done = true;
  if (G.campaign) { stopSpeech(); for (const fn of G.cleanups.splice(0)) { try { fn(); } catch {} } return G.campaign(win, why); }   // v0.8 game: the runner decides
  cancelAnimationFrame(G.raf); stopSpeech();
  for (const fn of G.cleanups.splice(0)) { try { fn(); } catch {} }
  const secs = Math.round((performance.now() - G.t0) / 1000);
  if (!G.view?.noMood) mood(win ? 'pleased' : 'angry'); (win ? sfx.good : sfx.bad)();
  const linkStyle = 'display:inline-grid;place-items:center;text-decoration:none;color:inherit';
  const card = h('div', { class: 'card ' + (win ? 'win' : 'lose'), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'res-h' },
    h('h2', { id: 'res-h' }, t(win ? 'app.solved' : 'app.failed')),
    h('p', {}, win ? t('app.solvedIn', { s: secs, m: G.mistakes }) : why),
    win ? null : h('p', {}, t('app.answerWas', { a: G.view.answerText(G.p) })),
    h('div', { class: 'row' },
      h('a', { class: 'btn primary', href: url(G.ep, G.seed + 1, G.debug ? '&debug=1' : ''), style: linkStyle }, t('app.otherSeed')),
      h('a', { class: 'btn ghost', href: 'sandbox.html', style: linkStyle }, t('app.back'))));
  const ov = h('div', { class: 'overlay', id: 'result' }, card);
  document.body.append(ov); ov.querySelector('a').focus();
  announce(card.textContent);
}

// ---------- widgets ----------
export function keypad(len, onSubmit, lockMs = 3000) {
  if (HW.keypad) return HW.keypad(len, onSubmit, lockMs);
  let entry = '', locked = false;
  const disp = h('div', { class: 'entry', 'aria-live': 'polite' });
  const show = () => { disp.textContent = locked ? t('keypad.locked') : (entry + '_'.repeat(len)).slice(0, len).split('').join(' '); disp.classList.toggle('locked', locked); };
  const press = (k) => {
    if (G.done || locked) return; sfx.key();
    if (k === '*') entry = '';
    else if (k === '#') { if (entry.length !== len) return; const e = entry; entry = ''; show(); onSubmit(e, disp); return; }
    else if (entry.length < len) entry += k;
    show();
  };
  const onKey = (e) => { if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === 'Enter') press('#'); else if (e.key === 'Backspace' || e.key === 'Escape') press('*'); };
  document.addEventListener('keydown', onKey); onCleanup(() => document.removeEventListener('keydown', onKey));
  show();
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
  return {
    el: h('div', { class: 'kp-wrap' }, disp, h('div', { class: 'keypad' }, keys.map((k) => h('button', { class: 'btn', type: 'button', 'aria-label': k === '*' ? t('keypad.clear') : k === '#' ? t('keypad.enter') : k, onclick: () => press(k) }, k)))),
    lock() { locked = true; show(); later(() => { locked = false; show(); }, lockMs); },
  };
}
export function knob(label, onTurn, onPress, { turn = true } = {}) {
  if (HW.knob) return HW.knob(label, onTurn, onPress, { turn });
  const val = h('span', { class: 'val' });
  const box = h('div', { class: 'knob' }, h('p', { class: 'panel-label' }, label), val,
    h('div', { class: 'turn' },
      turn ? h('button', { class: 'btn', type: 'button', 'aria-label': `${label}: ${t('knob.minus')}`, onclick: () => { if (!G.done && !box.classList.contains('done')) { sfx.key(); onTurn(-1); } } }, '−') : null,
      h('button', { class: 'cap', type: 'button', 'aria-label': `${label}: ${t('knob.press')}`, onclick: () => { if (!G.done && !box.classList.contains('done')) onPress(box); } }, '⏎'),
      turn ? h('button', { class: 'btn', type: 'button', 'aria-label': `${label}: ${t('knob.plus')}`, onclick: () => { if (!G.done && !box.classList.contains('done')) { sfx.key(); onTurn(1); } } }, '+') : null));
  return { el: box, val };
}
// only the directions that matter are drawn
export function joystick(dirs, onDir, onPress) {
  if (HW.joystick) return HW.joystick(dirs, onDir, onPress);
  const glyph = { up: '▲', down: '▼', left: '◀', right: '▶' };
  const cell = (d) => (dirs.includes(d) ? h('button', { class: 'btn arrow', type: 'button', 'data-dir': d, 'aria-label': t('joy.' + d), onclick: () => { if (!G.done) onDir(d); } }, glyph[d]) : h('span', { 'aria-hidden': 'true' }));
  const el = h('div', { class: 'joy' + (dirs.some((d) => d === 'up' || d === 'down') ? ' four' : '') },
    h('span', {}), cell('up'), h('span', {}),
    cell('left'), h('button', { class: 'stick', type: 'button', 'aria-label': t('joy.press'), onclick: () => { if (!G.done) onPress(); } }, '●'), cell('right'),
    h('span', {}), cell('down'), h('span', {}));
  const onKey = (e) => { const m = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key]; if (m && dirs.includes(m)) { e.preventDefault(); if (!G.done) onDir(m); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!G.done) onPress(); } };
  document.addEventListener('keydown', onKey); onCleanup(() => document.removeEventListener('keydown', onKey));
  return el;
}
// keys I and II: "together" = both turned within 1 s
export function keyPair(onBoth, windowMs = 1000) {
  if (HW.keyPair) return HW.keyPair(onBoth, windowMs);
  const turned = [0, 0];
  const btns = [0, 1].map((i) => h('button', { class: 'key', type: 'button', 'aria-label': t(i ? 'keys.two' : 'keys.one'), onclick: () => {
    if (G.done) return; sfx.key(); turned[i] = performance.now(); btns[i].classList.add('on');
    setTimeout(() => { if (performance.now() - turned[i] >= windowMs - 10) btns[i].classList.remove('on'); }, windowMs);
    if (turned[1 - i] && turned[i] - turned[1 - i] <= windowMs) { turned[0] = turned[1] = 0; onBoth(); setTimeout(() => btns.forEach((b) => b.classList.remove('on')), 300); }
  } }, h('span', { class: 'slot', 'aria-hidden': 'true' }), h('b', {}, i ? 'II' : 'I')));
  return { el: h('div', { class: 'keys' }, btns), reset() { turned[0] = turned[1] = 0; btns.forEach((b) => b.classList.remove('on')); } };
}
export function stick(count, colour, n = 8) {
  return h('span', { class: 'ledstick', 'aria-hidden': 'true' }, Array.from({ length: n }, (_, i) => h('i', { class: i < count ? `on c-${colour}` : '' })));
}
// lid row: 5 LED sticks, each above its jack (2 and 4 sit lower, like the real lid)
export function jackRow({ sockets = true, onJack = null } = {}) {
  if (HW.jackRow) return HW.jackRow({ sockets, onJack });
  const cols = [0, 1, 2, 3, 4].map((j) => {
    const st = h('span', { class: 'stick-slot' }, stick(0, 'red'));
    const sock = sockets ? h('button', { class: 'sock', type: 'button', 'data-j': j, 'aria-label': t('jack.label', { n: j + 1 }), onclick: () => { if (!G.done && onJack) onJack(j); } }, h('span', { class: 'hole' })) : null;
    return { el: h('div', { class: 'jcol' }, h('span', { class: 'jnum' }, String(j + 1)), st, sock), st, sock };
  });
  return {
    el: h('div', { class: 'jrow' }, cols.map((c) => c.el)),
    setBar(j, count, colour) { cols[j].st.replaceChildren(stick(count, colour)); cols[j].st.setAttribute('aria-label', count ? `${count} ${t('colour.' + colour)}` : t('jack.off')); },
    sock: (j) => cols[j].sock, cols,
  };
}
// patch bay: cable ports (bottom) wired to the jacks. Cables are drawn from MEASURED positions of each port and
// each socket, inside one relative box, and redrawn on any resize → no shared anchor, no convergence in landscape.
export const WIRE = { red: '#ff3b30', green: '#36f08a', blue: '#3d7bff', yellow: '#ffd60a', purple: '#c04dff' };
export function patchBay(colours, { onPort = null, onJack = null, sockets = true } = {}) {
  if (HW.patchBay) return HW.patchBay(colours, { onPort, onJack, sockets });
  const row = jackRow({ sockets, onJack });
  const ports = colours.map((c, i) => h('button', { class: 'port', type: 'button', 'data-c': i, style: `--w:${WIRE[c]}`, 'aria-label': t('cable.port', { c: t('colour.' + c) }), onclick: () => { if (!G.done && onPort) onPort(i); } }, h('span', { class: 'plughead' })));
  const svg = s('svg', { class: 'wires', 'aria-hidden': 'true' });
  const box = h('div', { class: 'patch' }, row.el, h('div', { class: 'ports' }, ports), svg);
  let plugged = colours.map(() => null), sel = null;
  const draw = () => {
    const B = box.getBoundingClientRect(); if (!B.width) return;
    svg.setAttribute('viewBox', `0 0 ${B.width} ${B.height}`); svg.replaceChildren();
    plugged.forEach((j, c) => {
      ports[c].classList.toggle('out', j != null); ports[c].classList.toggle('sel', sel === c);
      if (j == null) return;
      const P = ports[c].getBoundingClientRect(), K = row.sock(j).getBoundingClientRect();
      const a = { x: P.left + P.width / 2 - B.left, y: P.top + 6 - B.top }, b = { x: K.left + K.width / 2 - B.left, y: K.top + K.height / 2 - B.top };
      const k = Math.max(24, (a.y - b.y) * 0.55);
      const d = `M ${a.x} ${a.y} C ${a.x} ${a.y - k} ${b.x} ${b.y + k} ${b.x} ${b.y}`;
      svg.append(s('path', { d, class: 'w-out' }), s('path', { d, class: 'w-in', stroke: WIRE[colours[c]] }), s('circle', { cx: b.x, cy: b.y, r: 9, fill: WIRE[colours[c]], class: 'w-plug' }));
    });
    row.cols.forEach((col, j) => { const c = plugged.indexOf(j); if (col.sock) { col.sock.classList.toggle('full', c >= 0); col.sock.setAttribute('aria-label', c >= 0 ? t('jack.withCable', { n: j + 1, c: t('colour.' + colours[c]) }) : t('jack.label', { n: j + 1 })); } });
  };
  const ro = new ResizeObserver(() => draw()); ro.observe(box); onCleanup(() => ro.disconnect());
  window.addEventListener('resize', draw); onCleanup(() => window.removeEventListener('resize', draw));
  return {
    el: box, row, draw,
    get plugged() { return plugged.slice(); }, set plugged(v) { plugged = v.slice(); draw(); },
    get sel() { return sel; }, set sel(v) { sel = v; draw(); },
    geometry() {   // for QA: measured anchors
      const B = box.getBoundingClientRect();
      return plugged.map((j, c) => { const P = ports[c].getBoundingClientRect(); const K = j == null ? null : row.sock(j).getBoundingClientRect(); return { c, port: [Math.round(P.left + P.width / 2 - B.left), Math.round(P.top - B.top)], jack: K && [Math.round(K.left + K.width / 2 - B.left), Math.round(K.top + K.height / 2 - B.top)] }; });
    },
  };
}
