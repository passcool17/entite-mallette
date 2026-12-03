// Entité v0.8 on the REAL case (the v0.7.5 case simulator): the 11 v0.8 trials are played with the case's own controls. Liar is out of the default order.
// This host binds the shared widgets of core.js (keypad, knobs, joystick, keys, jacks, cables, eye, speakers) to the v0.7.5 DOM
// (case08.html = the v0.7.5 case markup, css/app.css unchanged). Logic + exhaustive solvers: ep-*.js. Text: strings/en.json.
import { loadStrings, loadEnVoices, t, h, G, HW, S, audio, say, stopSpeech, wait, speechToken, fmt, sfx, announce, onCleanup } from './core.js';
import { EPS, VIEWS } from './views.js';
import { CASE } from './case-views.js';
import { CASEHW } from './case-hw.js';
import { hintText, HINT_COST, AUTO_HINT_MS } from './hints.js';
import { createEye } from '../eye.js?v=0.8.3';
import { EYE } from '../eye-config.js?v=0.8.3';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const q = new URLSearchParams(location.search);
const DEBUG = q.get('debug') === '1';
const SEED = q.has('seed') ? Math.max(0, parseInt(q.get('seed'), 10) || 0) : Math.floor(Math.random() * 1e6);
export const ORDER = ['codebreaker', 'nextinline', 'jacklogic', 'wordlock', 'barflip', 'safecracker', 'simon', 'gaze', 'clocklock', 'lastcut', 'handshake'];  // 11 trials; Liar kept in code, out of the default order (Pascal 2 Dec 19:55)
const CHAIN = (q.get('chain') || q.get('ep') || ORDER.join(',')).split(',').filter((e) => VIEWS[e]);
const TIME_S = 480, TX_TRAP_S = 8, DETENTS = 20;
const LED = { red: '#ff3b30', green: '#36f08a', blue: '#3d8bff', yellow: '#ffd60a', purple: '#b44aff', teal: '#22d3c5' };
const WIREHEX = { red: '#e53935', black: '#1b1d22', purple: '#1b1d22', yellow: '#f5c518', green: '#22c55e', blue: '#2b7cff' };
const CABLE_PUZZLES = new Set(['jacklogic', 'lastcut', 'handshake']);   // the 5 cables are named by their real colour: the black cable lights its bar violet
const R = { idx: -1, phase: 'arm', armT: 0, hint: 0, hintPen: 0, hintsUsed: 0, hintLv: { 1: 0, 2: 0, 3: 0 }, endT: 0, coverArm: false, coverTx: false, progressT: 0, strip: 0, obj: { label: '', text: '' } };
let eye = null;

// ================= HUD, banner =================
const timeLeft = () => (G.deadline - performance.now()) / 1000;
function showTime(s) {
  s = Math.max(0, Math.ceil(s)); const m = Math.floor(s / 60), sec = s % 60;
  $('#timer').textContent = `${m}:${String(sec).padStart(2, '0')}`; $('#tm2').textContent = `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  $('.tm1637')?.classList.toggle('blink', R.phase === 'play' && s <= 30);
}
function setObjective(label, text, kind = '', long = false) {
  const o = $('#objective'); o.classList.remove('ok', 'ko', 'hint', 'long'); if (kind) o.classList.add(kind); o.classList.toggle('long', long);
  document.body.classList.toggle('obj-long', long);
  $('#objLabel').textContent = label; $('#objText').textContent = text; fitObj(); fitPlayfield();
}
function showObjective() { clearTimeout(R.strip); setObjective(R.obj.label, R.obj.text, '', R.obj.long); }
function strip(label, text, kind, ms = 2400) { clearTimeout(R.strip); setObjective(label, text, kind, false); R.strip = setTimeout(showObjective, ms); }
function fitObj() {
  const el = $('#objText'); if (!el) return;
  el.style.fontSize = ''; el.style.webkitLineClamp = 'unset'; el.style.display = 'block'; el.style.overflow = 'hidden';
  const fits = () => el.scrollHeight <= el.clientHeight + 1; let fs = parseFloat(getComputedStyle(el).fontSize) || 12;
  for (let i = 0; i < 12 && !fits() && fs > 9; i++) { fs -= 0.5; el.style.fontSize = `${fs}px`; }
}
let fitLock = false;
function fitPlayfield() {   // v0.7.5 rule: if the page overflows, the case is zoomed down a little (floor 0.72)
  const fm = $('#face-mallette'); if (!fm || fitLock) return; fitLock = true;
  const prev = fm.style.zoom; fm.style.zoom = ''; let next = '';
  const se = document.scrollingElement || document.documentElement; let z = 1;
  for (let k = 0; k < 5; k++) {
    const overY = se.scrollHeight - se.clientHeight, overX = Math.max(se.scrollWidth - se.clientWidth, Math.ceil(fm.getBoundingClientRect().right) - innerWidth);
    if (overY <= 0 && overX <= 0) break;
    const r = fm.getBoundingClientRect(); let f = 1;
    if (overY > 0 && r.height > 0) f = Math.min(f, (r.height - overY - 2) / r.height);
    if (overX > 0 && r.width > 0) f = Math.min(f, (r.width - overX - 2) / r.width);
    const nz = Math.max(0.72, Math.min(1, z * f)); if (nz >= z - 0.001) break; z = nz; fm.style.zoom = z.toFixed(3); if (z <= 0.72) break;
  }
  if (z < 0.999) next = z.toFixed(3); fm.style.zoom = next;
  const zz = parseFloat(next || '1') || 1; fm.style.setProperty('--fit-zoom', String(zz)); fm.style.setProperty('--hit-min', `${(44.25 / zz).toFixed(3)}px`);
  requestAnimationFrame(() => { fitLock = false; if (next !== prev) drawCables(true); });
}

// ================= hardware state =================
const K = { cables: [], sel: null, mode: 'off', cb: {}, encAngle: [0, 0, 0, 0, 0], keysT: [0, 0] };
const cableOf = (s) => K.cables.findIndex((k) => k.socket === s);
function resetHW() {
  K.cb = {}; K.sel = null; K.mode = 'off'; $('#leverTx')?.setAttribute('aria-checked', 'false'); $('#gtTx')?.classList.remove('on');
  $$('#jacks .stick i').forEach((i) => i.classList.remove('on')); $$('#jacks .stick').forEach((s) => { s.dataset.lit = ''; });
  $$('.enc').forEach((e) => e.classList.remove('locked')); $('#cyd2v8').replaceChildren();
  $$('.lock-btn').forEach((b) => b.setAttribute('aria-pressed', 'false')); $('#joy')?.classList.remove('press-mode', 'press4');
  K.keysT = [0, 0];
  $$('.lock-btn').forEach((b) => { b.disabled = true; }); $$('.lock.key').forEach((l) => l.classList.remove('on', 'ready'));
  $$('.trap').forEach((t) => t.classList.remove('open', 'sel', 'decoy', 'boom')); $$('.trap-door').forEach((b) => b.setAttribute('tabindex', '-1'));
  $$('.enc').forEach((e) => e.classList.remove('done')); $('#cyd1')?.classList.remove('cue-green', 'cue-red');
  if (K.cables.length !== 5) buildPorts(['red', 'black', 'yellow', 'green', 'blue']); else { K.cables.forEach((k) => { k.socket = null; }); syncPatchDom(); drawCables(); }
  for (let j = 0; j < 5; j++) setBar(j, 0, 'red');
}
function buildPorts(colours) {
  K.cables = colours.map((c) => ({ color: c, socket: null }));
  const pt = $('#ports'); pt.textContent = '';
  K.cables.forEach((k, c) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'port-btn'; b.dataset.c = c; b.dataset.color = k.color;
    b.style.setProperty('--w', WIREHEX[k.color] || '#888'); b.style.setProperty('--c', c);
    b.innerHTML = '<span class="port-hole"></span>'; pt.append(b);
  });
  $('#cables').dataset.sig = ''; syncPatchDom(); drawCables(true);
}
function buildFixed() {   // jacks, encoders, keypad: built once
  const j = $('#jacks'); j.textContent = '';
  const SC = ['#B44AFF', '#2B7CFF', '#22C55E', '#E53935', '#F5C518'];
  for (let s = 0; s < 5; s++) {
    const el = document.createElement('div'); el.className = 'jack'; el.dataset.s = s; el.style.setProperty('--sc', SC[s]);
    el.innerHTML = `<span class="silk">${s + 1}</span><span class="stick" data-n="${s + 1}" data-lit="" aria-hidden="true">${'<i></i>'.repeat(8)}</span><button class="plug" type="button"><span class="jack-socket"></span></button>`;
    j.append(el);
  }
  const er = $('#encRow'); er.textContent = '';
  for (let i = 0; i < 5; i++) {
    const el = document.createElement('div'); el.className = 'enc'; el.dataset.i = i;
    el.innerHTML = `<button class="knob" type="button" role="slider" aria-valuemin="0" aria-valuemax="19" aria-valuenow="0" aria-label="Encoder E${i + 1}: turn the knob (drag, wheel, edges), touch the centre to click"><span class="knob-ring"></span><span class="knob-cap"><span class="knob-mark"></span></span></button><span class="silk">E${i + 1}</span>`;
    er.append(el);
  }
  const kp = $('#keypad'); $$('.kp-key', kp).forEach((k) => k.remove());
  for (const k of ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D']) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'kp-key' + (/[A-D*#]/.test(k) ? ' fn' : ''); b.dataset.k = k; b.textContent = k; b.setAttribute('aria-label', `Key ${k}`); kp.append(b);
  }
  const tr = $('#traps'); tr.textContent = '';
  [['A', '#2b7cff'], ['B', '#ff3b30']].forEach(([n, c], i) => {
    const el = document.createElement('div'); el.className = 'trap'; el.dataset.i = i; el.style.setProperty('--rim', c);
    el.innerHTML = `<div class="trap-well"></div><button class="trap-door" type="button" aria-label="Hatch ${n}" tabindex="-1"><span class="trap-face"><span class="trap-screw"></span><span class="trap-screw"></span><span class="trap-n">${n}</span></span></button>`; tr.append(el);
  });
}
function syncPatchDom() {
  $$('#jacks .jack').forEach((el) => {
    const s = +el.dataset.s, c = cableOf(s);
    el.classList.toggle('empty', c < 0); el.classList.toggle('picked', K.sel != null && c === K.sel); el.dataset.c = c < 0 ? '' : K.cables[c].color;
    $('.plug', el).setAttribute('aria-label', c < 0 ? `Jack ${s + 1}, empty` : `Jack ${s + 1}, ${K.cables[c].color} cable plugged`);
  });
  $$('#ports .port-btn').forEach((b) => {
    const c = +b.dataset.c, k = K.cables[c]; if (!k) return;
    b.classList.toggle('sel', K.sel === c); b.classList.toggle('dropped', k.socket == null); b.setAttribute('aria-pressed', String(K.sel === c));
    b.setAttribute('aria-label', `${k.color} cable (base port ${c + 1}): ${k.socket == null ? 'resting on the base' : `in jack ${k.socket + 1}`}`);
  });
  $('#face-mallette').classList.toggle('patch-sel', K.sel != null);
}

// ---- cable drawing (v0.7.5 geometry, unchanged) ----
let pose = [], tweens = [], lastLayout = null, rafOn = false, drag = null;
const SVGNS = 'http://www.w3.org/2000/svg', f1 = (n) => n.toFixed(1);
function svgEl(tag, attrs, parent) { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.append(e); return e; }
function patchLayout() {
  const fm = $('#face-mallette'), F = fm.getBoundingClientRect(), lidR = $('.lid', fm).getBoundingClientRect(), baseR = $('.base', fm).getBoundingClientRect();
  const stacked = lidR.bottom <= baseR.top + 2;
  const rel = (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2 - F.left, y: r.top + r.height / 2 - F.top, w: r.width, h: r.height }; };
  const sockets = $$('#jacks .jack-socket').map(rel), holes = $$('#ports .port-hole').map(rel), btns = $$('#ports .port-btn').map(rel);
  const d = sockets[0]?.w || 22;
  return { F, stacked, hinge: stacked ? lidR.bottom - F.top : lidR.right - F.left, sockets, holes, btns, d, L: Math.round(d * 0.95), w: Math.max(9, Math.round(d * 0.5)) };
}
function restPose(P, c) { const h = P.holes[c]; if (P.stacked) return { x: h.x + 12 + P.L, y: h.y + 13, rot: 90 }; const b = P.btns[c]; return { x: b.x + 8, y: b.y - P.L / 2 + 2, rot: 0 }; }
function targetPose(P, c) { const s = K.cables[c].socket; if (s == null) return restPose(P, c); const lift = K.sel === c ? P.L * 0.3 : 0; return { x: P.sockets[s].x, y: P.sockets[s].y + lift, rot: 0 }; }
const tailOf = (p, L) => { const a = p.rot * Math.PI / 180; return { x: p.x - Math.sin(a) * L, y: p.y + Math.cos(a) * L }; };
function cablePath(P, c, p) {
  const a = P.holes[c], tl = tailOf(p, P.L), ang = p.rot * Math.PI / 180, ux = Math.sin(ang), uy = -Math.cos(ang);
  if (!P.stacked && tl.x < P.hinge - 4 && a.x > P.hinge) {
    const m = { x: P.hinge - 8, y: a.y + 4 }, hh = Math.max(6, (a.x - m.x) * 0.5);
    const d2 = Math.hypot(tl.x - m.x, tl.y - m.y), k = Math.min(120, Math.max(10, d2 * 0.45)), k2b = Math.min(k, Math.max(8, Math.abs(tl.y - m.y) * 0.5));
    return `M ${f1(a.x)} ${f1(a.y)} C ${f1(a.x - hh)} ${f1(a.y)} ${f1(m.x + hh * 0.4)} ${f1(m.y)} ${f1(m.x)} ${f1(m.y)} C ${f1(m.x - k)} ${f1(m.y)} ${f1(tl.x - ux * k2b)} ${f1(tl.y - uy * k2b)} ${f1(tl.x)} ${f1(tl.y)}`;
  }
  const dist = Math.hypot(tl.x - a.x, tl.y - a.y), k1 = Math.min(120, Math.max(10, dist * 0.45)); let k2 = k1, c1;
  if (P.stacked) c1 = { x: a.x, y: a.y + Math.sign(tl.y - a.y || 1) * k1 };
  else if (tl.x < a.x - 20) { c1 = { x: a.x - k1, y: a.y }; k2 = Math.min(k2, Math.max(8, a.y - tl.y + 6)); } else c1 = { x: a.x + Math.min(k1, 14), y: a.y };
  const c2 = { x: tl.x - ux * k2, y: tl.y - uy * k2 };
  return `M ${f1(a.x)} ${f1(a.y)} C ${f1(c1.x)} ${f1(c1.y)} ${f1(c2.x)} ${f1(c2.y)} ${f1(tl.x)} ${f1(tl.y)}`;
}
function drawCables(instant) {
  const svg = $('#cables'), fm = $('#face-mallette'); if (!svg || !fm || !K.cables.length) return;
  if ($$('#jacks .jack-socket').length !== 5 || $$('#ports .port-hole').length !== K.cables.length) return;
  const P = patchLayout(); if (!P.F.width) return; lastLayout = P;
  const sig = K.cables.map((k) => k.color).join();
  if (svg.dataset.sig !== sig) {
    svg.textContent = ''; svg.dataset.sig = sig; pose = []; tweens = [];
    K.cables.forEach((k, c) => {
      const gr = svgEl('g', { class: 'cable', 'data-c': c, 'data-color': k.color }, svg); gr.style.setProperty('--w', WIREHEX[k.color] || '#888');
      for (const cl of ['c-shadow', 'c-rim', 'c-core', 'c-hi']) svgEl('path', { class: cl }, gr);
      const pl = svgEl('g', { class: 'cplug' }, gr); for (const cl of ['pt', 'pc', 'pb', 'pg']) svgEl('rect', { class: cl }, pl);
    });
    instant = true;
  }
  svg.setAttribute('viewBox', `0 0 ${f1(P.F.width)} ${f1(P.F.height)}`);
  for (const pl of svg.querySelectorAll('.cplug')) {
    const [pt, pc, pb, pg] = pl.children, { d, L, w } = P, at = (e, o) => { for (const k in o) e.setAttribute(k, f1(o[k])); };
    at(pt, { x: -w * 0.16, y: -d * 0.42, width: w * 0.32, height: d * 0.3, rx: 1 }); at(pc, { x: -w * 0.34, y: -d * 0.2, width: w * 0.68, height: d * 0.26, rx: 1.5 });
    at(pb, { x: -w / 2, y: d * 0.04, width: w, height: L, rx: 3 }); at(pg, { x: -w / 2 + 2, y: d * 0.14, width: 2, height: L * 0.72, rx: 1 });
  }
  const now = performance.now();
  K.cables.forEach((k, c) => { const tg = targetPose(P, c), cur = pose[c];
    if (instant || !cur) { pose[c] = tg; tweens[c] = null; } else if (Math.abs(cur.x - tg.x) + Math.abs(cur.y - tg.y) + Math.abs(cur.rot - tg.rot) > 0.5) tweens[c] = { from: { ...cur }, to: tg, t0: now }; });
  renderCables(); kick();
}
function renderCables() {
  const svg = $('#cables'), P = lastLayout; if (!P || !svg.children.length) return;
  K.cables.forEach((k, c) => {
    const gr = svg.querySelector(`.cable[data-c="${c}"]`); if (!gr || !pose[c]) return;
    const dragging = drag?.on && drag.c === c, p = dragging ? drag.pose : pose[c], d = cablePath(P, c, p);
    for (const path of gr.querySelectorAll('path')) path.setAttribute('d', d);
    gr.querySelector('.cplug').setAttribute('transform', `translate(${f1(p.x)} ${f1(p.y)}) rotate(${f1(p.rot)})`);
    gr.classList.toggle('sel', K.sel === c); gr.classList.toggle('drag', !!dragging); gr.classList.toggle('off', k.socket == null && !dragging);
  });
  const top = drag?.on ? drag.c : K.sel; if (top != null && top >= 0) { const gr = svg.querySelector(`.cable[data-c="${top}"]`); if (gr && gr !== svg.lastElementChild) svg.append(gr); }
}
function kick() { if (!rafOn) { rafOn = true; requestAnimationFrame(animCables); } }
function animCables(now) {
  let busy = false;
  tweens.forEach((tw, c) => { if (!tw) return; const u = Math.min(1, (now - tw.t0) / 280), e = 1 - Math.pow(1 - u, 3);
    pose[c] = { x: tw.from.x + (tw.to.x - tw.from.x) * e, y: tw.from.y + (tw.to.y - tw.from.y) * e, rot: tw.from.rot + (tw.to.rot - tw.from.rot) * e }; if (u < 1) busy = true; else tweens[c] = null; });
  renderCables(); if (busy || drag?.on) requestAnimationFrame(animCables); else rafOn = false;
}
function socketAt(x, y) { const els = $$('#jacks .plug'); for (let s = 0; s < els.length; s++) { const r = els[s].getBoundingClientRect(); if (x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8) return s; } return null; }
function setHover(s) { $$('#jacks .jack').forEach((el) => el.classList.toggle('hover', +el.dataset.s === s)); }
const redraw = () => { syncPatchDom(); drawCables(); };

// ---- jack / cable gestures: a tap or a drag is translated into the same two events a puzzle sees: cable chosen, jack chosen ----
function wirePatchbay() {
  const fm = $('#face-mallette');
  fm.addEventListener('pointerdown', (e) => {
    if (G.done || K.mode === 'off') return;
    const jack = e.target.closest('#jacks .jack'), port = e.target.closest('#ports .port-btn'); if (!jack && !port) return;
    audio(); e.preventDefault(); onInput();
    const s = jack ? +jack.dataset.s : null, c = port ? +port.dataset.c : cableOf(s);
    drag = { c, s, from: port ? 'port' : 'socket', x0: e.clientX, y0: e.clientY, id: e.pointerId, on: false, pose: null, hover: null };
  });
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || K.mode !== 'patch') return;
    if (!drag.on) { if (drag.c < 0 || Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 10) return; drag.on = true; K.sel = null; syncPatchDom(); }
    e.preventDefault();
    const P = lastLayout || patchLayout(), F = $('#face-mallette').getBoundingClientRect();
    drag.pose = { x: e.clientX - F.left, y: e.clientY - F.top - P.L * 0.5, rot: 0 };
    const hv = socketAt(e.clientX, e.clientY); if (hv !== drag.hover) { drag.hover = hv; setHover(hv); } kick();
  }, { passive: false });
  const end = (e, cancel) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; setHover(null);
    if (cancel || G.done) { drawCables(); return; }
    const cb = K.cb;
    if (K.mode === 'touch') { if (d.from === 'socket') cb.onJack?.(d.s); return; }
    if (!d.on) { if (d.from === 'port') cb.onPort?.(d.c); else cb.onJack?.(d.s); return; }
    pose[d.c] = { ...d.pose };
    const s = socketAt(e.clientX, e.clientY);
    if (s != null) { cb.onPort?.(d.c); cb.onJack?.(s); }          // dropped on a jack = "pick this cable, then that jack"
    else if (d.from === 'socket') cb.onJack?.(d.s);               // pulled out of its jack into the air = unplug
    drawCables();
  };
  addEventListener('pointerup', (e) => end(e, false)); addEventListener('pointercancel', (e) => end(e, true));
  fm.addEventListener('click', (e) => {   // keyboard / screen reader (Enter, Space)
    if (e.detail !== 0 || G.done) return; const jack = e.target.closest('#jacks .jack'), port = e.target.closest('#ports .port-btn');
    if (K.mode === 'touch') { if (jack) K.cb.onJack?.(+jack.dataset.s); return; }
    if (K.mode === 'patch') { if (jack) K.cb.onJack?.(+jack.dataset.s); else if (port) K.cb.onPort?.(+port.dataset.c); }
  });
}

// ---- encoders E1–E5 (v0.7.5 gestures: twist, horizontal drag, wheel, edges = ±1, centre = click) ----
function turnEnc(i, s) {
  const cb = K.cb.enc?.[i]; onInput(); if (G.done) return;
  K.encAngle[i] += s * (360 / DETENTS); const mark = $(`.enc[data-i="${i}"] .knob-cap`); if (mark) mark.style.transform = `rotate(${K.encAngle[i]}deg)`;
  sfx.key(); cb?.onTurn?.(s);
}
function pushEnc(i) {
  onInput(); const kn = $(`.enc[data-i="${i}"] .knob`); if (kn) { kn.classList.remove('press'); void kn.offsetWidth; kn.classList.add('press'); setTimeout(() => kn.classList.remove('press'), 180); }
  if (!G.done) K.cb.enc?.[i]?.onPress?.(kn);
}
function wireEncoders() {
  const er = $('#encRow'); let kn = null, ki = 0, sx = 0, sy = 0, cx = 0, cy = 0, aAcc = 0, aPrev = 0, done = 0, mode = null;
  const angle = (x, y) => Math.atan2(y - cy, x - cx) * 180 / Math.PI;
  er.addEventListener('pointerdown', (e) => { kn = e.target.closest('.knob'); if (!kn) return; audio(); e.preventDefault();
    const r = kn.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; ki = +kn.closest('.enc').dataset.i; sx = e.clientX; sy = e.clientY; aPrev = angle(sx, sy); aAcc = 0; done = 0; mode = null;
    kn.setPointerCapture?.(e.pointerId); kn.classList.add('held'); });
  er.addEventListener('pointermove', (e) => { if (!kn) return;
    const dx = e.clientX - sx, dy = e.clientY - sy, a = angle(e.clientX, e.clientY); let da = a - aPrev; if (da > 180) da -= 360; if (da < -180) da += 360; aPrev = a; aAcc += da;
    if (!mode) { if (Math.hypot(dx, dy) < 8) return; const rx = sx - cx, ry = sy - cy, rr = Math.hypot(rx, ry) || 1, half = kn.getBoundingClientRect().width / 2;
      const radial = Math.abs((dx * rx + dy * ry) / rr), tang = Math.abs((dx * -ry + dy * rx) / rr); mode = rr > half * 0.45 && tang > radial ? 'twist' : 'h'; }
    const want = mode === 'h' ? Math.trunc(dx / 20) : Math.trunc(aAcc / (360 / DETENTS));
    while (done < want) { done++; turnEnc(ki, 1); } while (done > want) { done--; turnEnc(ki, -1); } });
  const endKnob = (e, cancel) => { if (!kn) return; const k = kn; kn = null; k.classList.remove('held'); if (k.hasPointerCapture?.(e.pointerId)) k.releasePointerCapture(e.pointerId);
    if (cancel || mode) return; const r = k.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width; if (fx < 1 / 3) turnEnc(ki, -1); else if (fx > 2 / 3) turnEnc(ki, 1); else pushEnc(ki); };
  er.addEventListener('pointerup', (e) => endKnob(e, false)); er.addEventListener('pointercancel', (e) => endKnob(e, true));
  er.addEventListener('click', (e) => { const k = e.target.closest('.knob'); if (e.detail === 0 && k) pushEnc(+k.closest('.enc').dataset.i); });
  er.addEventListener('wheel', (e) => { const k = e.target.closest('.knob'); if (!k) return; e.preventDefault(); turnEnc(+k.closest('.enc').dataset.i, e.deltaY < 0 ? 1 : -1); }, { passive: false });
  er.addEventListener('keydown', (e) => { const k = e.target.closest('.knob'); if (!k) return; const i = +k.closest('.enc').dataset.i;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); turnEnc(i, 1); } if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); turnEnc(i, -1); } });
}
// ---- keypad, joystick, key locks ----
function wireKeypad() {
  const kp = $('#keypad');
  kp.addEventListener('pointerdown', (e) => { const k = e.target.closest('.kp-key'); if (!k) return; audio(); onInput(); K.cb.keypad?.(k.dataset.k); });
  kp.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.kp-key')) { e.preventDefault(); onInput(); K.cb.keypad?.(e.target.dataset.k); } });
  addEventListener('keydown', (e) => { if (e.target.closest?.('.knob, .kp-key, button')) return; if (/^[0-9]$/.test(e.key)) K.cb.keypad?.(e.key); else if (e.key === 'Enter') K.cb.keypad?.('#'); else if (e.key === 'Backspace' || e.key === 'Escape') K.cb.keypad?.('*'); });
}
function wireJoystick() {
  const joy = $('#joy'), cap = $('#joyCap'), well = $('.joy-well', joy); let jx = 0, jy = 0, fired = false;
  const rel = () => { cap.style.transform = ''; };
  const dir = (d) => { onInput(); if (!G.done && K.cb.joy?.dirs.includes(d)) K.cb.joy.onDir(d); };
  const press = () => { onInput(); joy.classList.remove('pressed'); void joy.offsetWidth; joy.classList.add('pressed'); if (!G.done) K.cb.joy?.onPress(); };
  well.addEventListener('pointerdown', (e) => { audio(); jx = e.clientX; jy = e.clientY; fired = false; well.setPointerCapture(e.pointerId); });
  well.addEventListener('pointermove', (e) => { if (!well.hasPointerCapture(e.pointerId)) return; const dx = e.clientX - jx, dy = e.clientY - jy, r = Math.min(18, Math.hypot(dx, dy)), a = Math.atan2(dy, dx);
    cap.style.transform = `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r}px)`;
    if (!fired && Math.hypot(dx, dy) > 22) { fired = true; dir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')); } });
  well.addEventListener('pointerup', (e) => { if (!fired && Math.hypot(e.clientX - jx, e.clientY - jy) < 10) press(); rel(); }); well.addEventListener('pointercancel', rel);
  well.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(); } });
  $$('.joy-dir', joy).forEach((b) => b.addEventListener('click', () => { audio(); const d = b.dataset.dir; cap.style.transform = `translate(${{ left: -14, right: 14 }[d] || 0}px, ${{ up: -14, down: 14 }[d] || 0}px)`; setTimeout(rel, 140); dir(d); }));
  $('.joy-press', joy).addEventListener('click', (e) => { if (e.detail === 0) press(); });
  addEventListener('keydown', (e) => { const m = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key]; if (m && K.cb.joy?.dirs.includes(m) && !e.target.closest?.('.knob')) { e.preventDefault(); dir(m); } });
}
function wireKeys() {
  $$('.lock.key').forEach((l) => $('.lock-btn', l).addEventListener('click', () => { audio(); onInput(); if (!G.done) K.cb.key?.(+l.dataset.key); }));
}

// ================= HW adapters used by the shared widgets =================
const DUMMY = () => h('div', { class: 'hw-bound', hidden: true });
HW.keypad = (len, onSubmit, lockMs = 3000) => {
  let entry = '', locked = false;
  const disp = h('div', { class: 'c2-entry', 'aria-live': 'polite' });
  const hint = h('p', { class: 'c2-kp-hint' }, t('keypad.hint'));
  const wrap = h('div', { class: 'c2-entry-wrap' }, disp, hint);
  $('#cyd2v8').append(wrap);
  const show = () => { disp.textContent = locked ? t('keypad.locked') : (entry + '_'.repeat(len)).slice(0, len).split('').join(' '); disp.classList.toggle('locked', locked); };
  K.cb.keypad = (k) => {
    if (G.done || locked) return; sfx.key();
    if (k === '*') entry = ''; else if (k === '#') { if (entry.length !== len) return; const e = entry; entry = ''; show(); onSubmit(e, $('#cyd2v8')); return; }
    else if (/^[0-9]$/.test(k) && entry.length < len) entry += k; show();
  };
  show();
  return { el: DUMMY(), lock() { locked = true; show(); setTimeout(() => { locked = false; show(); }, lockMs); } };
};
HW.knob = (label, onTurn, onPress) => {
  const i = (/E(\d)/.exec(label) || [0, 1])[1] - 1; const val = h('span', { class: 'val' });
  K.cb.enc = K.cb.enc || []; K.cb.enc[i] = { onTurn, onPress: () => onPress(DUMMY()) };
  return { el: DUMMY(), val };
};
HW.joystick = (dirs, onDir, onPress) => { K.cb.joy = { dirs, onDir, onPress }; return DUMMY(); };
HW.keyPair = (onBoth, windowMs = 1000) => {
  const turned = [0, 0], lk = $$('.lock.key'); lk.forEach((l) => { $('.lock-btn', l).disabled = false; l.classList.add('ready'); });
  const reset = () => { turned[0] = turned[1] = 0; lk.forEach((l) => { l.classList.remove('on'); $('.lock-btn', l).setAttribute('aria-pressed', 'false'); }); };
  K.cb.key = (i) => { sfx.key(); turned[i] = performance.now(); lk[i].classList.add('on'); $('.lock-btn', lk[i]).setAttribute('aria-pressed', 'true');
    setTimeout(() => { if (performance.now() - turned[i] >= windowMs - 10) { lk[i].classList.remove('on'); $('.lock-btn', lk[i]).setAttribute('aria-pressed', 'false'); } }, windowMs);
    if (turned[1 - i] && turned[i] - turned[1 - i] <= windowMs) { reset(); onBoth(); } };
  return { el: DUMMY(), reset };
};
function setBar(j, count, colour) {
  const st = $$('#jacks .stick')[j]; if (!st) return; let lit = false;
  [...st.children].forEach((el, i) => { if (i < count) { el.style.setProperty('--c', LED[colour] || colour); el.style.setProperty('--a', '1'); el.classList.add('on'); lit = true; } else el.classList.remove('on'); });
  st.dataset.lit = lit ? '1' : '';
}
HW.jackRow = ({ sockets, onJack }) => {
  K.cb.onJack = onJack;
  K.mode = sockets && onJack ? 'touch' : 'off';
  const cols = [0, 1, 2, 3, 4].map((j) => ({ sock: sockets ? $$('#jacks .plug')[j] : null }));
  return { el: DUMMY(), setBar, sock: (j) => cols[j].sock, cols };
};
HW.patchBay = (colours, { onPort, onJack }) => {
  K.mode = 'patch'; K.cb.onPort = onPort; K.cb.onJack = onJack; buildPorts(colours);
  const row = { el: DUMMY(), setBar, sock: (j) => $$('#jacks .plug')[j], cols: [0, 1, 2, 3, 4].map((j) => ({ sock: $$('#jacks .plug')[j] })) };
  const bay = {
    el: DUMMY(), row, draw: () => { syncPatchDom(); drawCables(); },
    get plugged() { return K.cables.map((k) => k.socket); }, set plugged(v) { v.forEach((s, c) => { K.cables[c].socket = s; }); redraw(); },
    get sel() { return K.sel; }, set sel(v) { K.sel = v; redraw(); },
    geometry: () => K.cables.map((k, c) => ({ c, jack: k.socket })),
  };
  return bay;
};
HW.pulse = (side, on) => { $$('.spk').forEach((e) => { const sd = e.classList.contains('spk-l') ? 'L' : 'R'; if (!side || side === sd) e.style.setProperty('--vl', on ? '0.9' : '0'); }); };
const MOOD = { calm: 'watching', angry: 'angry', pleased: 'defused' };
HW.mood = (m) => eye?.setMood(MOOD[m] || 'watching');
HW.gaze = (side) => eye?.lookAt(side === 'L' ? -1 : side === 'R' ? 1 : 0, 0);
HW.eyeCue = (c) => { const e = $('#cyd1'); e.classList.remove('cue-green', 'cue-red'); if (c) e.classList.add('cue-' + c); $('#eye').setAttribute('aria-label', c ? t('simon.eye.' + c) : ''); };
HW.setMsg = (x, cls) => strip(t('case.entity'), x, cls === 'bad' ? 'ko' : cls === 'good' ? 'ok' : '', 2600);
HW.caption = (text, side) => { const c = $('#caption'); c.textContent = text || ''; c.classList.toggle('show', !!text); };

// ================= case-only helpers (case-hw.js) =================
function wireHatches() {
  $('#traps').addEventListener('click', (e) => { const d = e.target.closest('.trap-door'); if (!d) return; audio(); onInput(); const tr = d.closest('.trap'), i = +tr.dataset.i;
    if (!G.done && K.cb.hatch) { sfx.key(); K.cb.hatch(i, tr); } else { tr.classList.add('wiggle'); setTimeout(() => tr.classList.remove('wiggle'), 400); } });
}
Object.assign(CASEHW, {
  setBar, setBar4Dim: () => {}, keypad: (...a) => HW.keypad(...a),
  hatches(cb) { K.cb.hatch = cb; $$('.trap').forEach((t) => t.classList.add('sel')); $$('.trap-door').forEach((b) => b.removeAttribute('tabindex')); },
  openHatch(i) { const tr = $(`.trap[data-i="${i}"]`); tr?.classList.remove('sel'); tr?.classList.add('open'); sfx.good(); },
  hatchBoom(i) { const tr = $(`.trap[data-i="${i}"]`); if (!tr) return; tr.classList.add('decoy', 'wiggle'); setTimeout(() => tr.classList.remove('decoy', 'wiggle'), 900); },
  onJoyPress(fn) { K.cb.joy = { dirs: [], onDir() {}, onPress: fn }; },
  onTransmit(fn) { K.cb.tx = fn; },
  txReset() { $('#leverTx').setAttribute('aria-checked', 'false'); $('#gtTx').classList.remove('on'); },
  encDone(i, on) { $(`.enc[data-i="${i}"]`)?.classList.toggle('done', on); },
  msg: (x) => HW.setMsg(x, ''),
  replay: () => playIntro(),
});

// ================= game flow (prototype: ARM → the chosen puzzles on the case → result) =================
function onInput() { R.progressT = performance.now(); }
function coverTap(k) {
  audio(); const key = k === 'Arm' ? 'coverArm' : 'coverTx'; if (k === 'Arm' && R.phase !== 'arm') return;
  R[key] = !R[key]; $(`#gt${k}`).classList.toggle('open', R[key]); $(`#cover${k}`).setAttribute('aria-expanded', String(R[key])); $(`#lever${k}`).disabled = !R[key]; sfx.key();
}
function armFlip() {
  if (R.phase !== 'arm' || !R.coverArm) return;
  $('#leverArm').setAttribute('aria-checked', 'true'); $('#gtArm').classList.add('on'); sfx.good();
  R.armT = performance.now(); G.deadline = R.armT + TIME_S * 1000; G.mistakes = 0; G.errPen = 0; R.phase = 'play'; tick(); setTimeout(() => show(0), 700);
}
function txFlip() {
  audio(); if (!R.coverTx || R.phase !== 'play') return; const tx = $('#gtTx');
  if (K.cb.tx && !G.done) { $('#leverTx').setAttribute('aria-checked', 'true'); tx.classList.add('on'); onInput(); K.cb.tx(); return; }   // step 12: the real send
  sfx.bad(); tx.classList.add('snap'); setTimeout(() => { tx.classList.remove('snap'); }, 420);
  G.mistakes++; G.errPen += 8; G.deadline -= 8000; strip(t('case.entity'), t('game.txTrap', { s: 8 }), 'ko', 2600);
}
async function playIntro() {
  stopSpeech(); const my = speechToken();
  for (const line of G.view.intro(G.p)) { if (my !== speechToken() || G.done) return; if (line.act) { line.act(); await wait(line.pause || 0); continue; } await say(line.text, line.side || null, line.b || line.side || null); }
}
function show(i) {
  const ep = CHAIN[i]; if (!ep) return end(true);
  const V = { ...VIEWS[ep], ...(CASE[ep] || {}) }; R.idx = i; R.hint = 0; R.progressT = performance.now(); resetHW();
  S['colour.purple'] = CABLE_PUZZLES.has(ep) ? 'black' : 'purple';
  if (R.lastIdx !== i) { R.lastIdx = i; R.retry = 0; }
  const p = EPS[ep].generate(SEED + i * 7919 + R.retry * 104729);   // a lost trial comes back as a new one of the same kind
  Object.assign(G, { ep, seed: SEED, debug: DEBUG, view: V, p, done: false, cleanups: [], bay: null });
  document.title = `${t(ep + '.title')} — ${t('game.title')}`;
  $('#stepNo').textContent = `${String(i + 1).padStart(2, '0')}/${CHAIN.length}`; $('#faceTitle').textContent = t(ep + '.title');
  $('#prob').textContent = `${(99.7 * (1 - i / CHAIN.length)).toFixed(1)} %`;
  // CYD 2: the épreuve's short screen. Long clues go to the objective banner (Pascal: "Longs textes dans la bannière, ok").
  const scr = V.screen(p); const c2 = $('#cyd2v8'); c2.append(h('div', { class: 'c2-body c2-' + ep }, scr));
  const ctl = [V.controls(p)].flat(Infinity);
  if (!K.cb.joy) CASEHW.onJoyPress(() => playIntro());   // no joystick role in this trial: press = hear the trial again
  const rule = S['case.rule.' + ep] ? t('case.rule.' + ep) : (ctl.find((n) => n.classList?.contains('rule'))?.textContent || t(ep + '.rule'));
  const extra = V.banner ? V.banner(p) : '';
  R.obj = { label: `${t('case.step', { n: i + 1, of: CHAIN.length })} · ${t(ep + '.title')}`, text: extra ? `${rule}  ${extra}` : rule, long: !!extra || rule.length > 150 };
  if (DEBUG) {
    const ans = V.answerText(p);
    $('#cyd2v8').dataset.answer = ans;
    c2.append(h('p', { class: 'c2-debug' }, t('case.debug', { a: ans })));
  }
  window.__case08.ep = ep; window.__case08.p = p; window.__case08.view = V;
  paintHint(); showObjective(); V.onStart?.(p); playIntro(); fitPlayfield();
}
function onFinish(win, why) {
  if (R.phase !== 'play') return;
  if (!win) { G.mistakes++; G.errPen += 10; G.deadline -= 10000; R.retry++; strip(t('case.entity'), `${why || t('app.failed')} ${t('game.retry', { s: 10 })}`, 'ko', 2400); setTimeout(() => { if (R.phase === 'play') show(R.idx); }, 1200); return; }
  sfx.good(); eye?.setMood('defused'); strip(t('case.entity'), t('game.stepDone', { n: R.idx + 1, of: CHAIN.length }), 'ok', 1200);
  R.phase = 'between'; setTimeout(() => { if (R.phase !== 'between') return; R.phase = 'play'; eye?.setMood('watching'); show(R.idx + 1); }, 1300);
}
// v0.7.5 end screen: real time since ARM, hints and their cost, errors and their cost, step reached, seed
function end(win) {
  if (R.phase === 'end') return; R.phase = 'end'; G.done = true; stopSpeech(); R.endT = performance.now(); clearTimeout(R.strip);
  for (const fn of G.cleanups.splice(0)) { try { fn(); } catch {} }
  K.cb = {}; K.mode = 'off';
  const used = Math.max(0, (R.endT - R.armT) / 1000), mm = Math.floor(used / 60), ss = Math.floor(used % 60);
  document.body.classList.toggle('boom', !win);
  if (win) { eye?.setMood('defused'); sfx.good(); say(t('game.outcomeWin')); } else { eye?.setMood('boom'); sfx.bad(); say(t('game.outcomeBoom')); }
  R.obj = { label: t(win ? 'game.endWinKicker' : 'game.endBoomKicker'), text: t(win ? 'game.endWinTitle' : 'game.endBoomTitle'), long: false }; showObjective(); paintHint();
  $('#prob').textContent = win ? '0.0 %' : '100 %';
  const step = win ? CHAIN.length : Math.max(1, R.idx + 1);   // 1-based: BOOM on trial 3/11 shows 3/11, not 2/11
  const rows = [
    ['time', t('game.endTime'), `${mm}:${String(ss).padStart(2, '0')}`],
    ['hints', t('game.endHints'), R.hintPen > 0 ? t('game.endHintsVal', { n: R.hintsUsed, s: R.hintPen }) : String(R.hintsUsed), R.hintsUsed ? t('game.endHintsLv', { a: R.hintLv[1], b: R.hintLv[2], c: R.hintLv[3] }) : ''],
    ['errors', t('game.endErrors'), G.errPen > 0 ? t('game.endErrorsVal', { n: G.mistakes, s: G.errPen }) : String(G.mistakes)],
    ['step', t('game.endStep'), `${step}/${CHAIN.length}`],
    ['seed', t('game.endSeed'), String(SEED)],
  ];
  const dl = $('#endStats'); dl.textContent = '';
  for (const [k, dt, dd, nt] of rows) { const b = h('dd', {}, dd, nt ? h('small', {}, nt) : null); dl.append(h('div', { class: 'end-row', 'data-k': k }, h('dt', {}, dt), b)); }
  $('#endKicker').textContent = t(win ? 'game.endWinKicker' : 'game.endBoomKicker'); $('#endTitle').textContent = t(win ? 'game.endWinTitle' : 'game.endBoomTitle'); $('#endSub').textContent = '';
  $('#btnAgain').textContent = t('game.again');
  window.__case08.ended = { win, used: Math.round(used), hints: R.hintsUsed, hintPen: R.hintPen, hintLv: { ...R.hintLv }, errors: G.mistakes, errPen: G.errPen, step, seed: SEED };
  setTimeout(() => { $('#end').hidden = false; $('#btnAgain').focus(); }, win ? 1600 : 1200);
}
// hints (v0.7.5 ladder): 1 where to look (free, auto after 45 s without progress), 2 the rule (−15 s), 3 a piece of the answer (−30 s)
function paintHint() { const b = $('#btnHint'); if (!b) return; const n = R.hint + 1; b.disabled = R.phase !== 'play' || n > 3; $('#hintCost').textContent = n > 3 ? '—' : HINT_COST[n] ? `−${HINT_COST[n]} s` : 'free'; }
function giveHint(level, auto = false) {
  if (R.phase !== 'play' || G.done || level > 3 || level <= R.hint) return; R.hint = level; R.hintsUsed++; R.hintLv[level]++; const cost = HINT_COST[level]; R.hintPen += cost; if (cost) G.deadline -= cost * 1000;
  const txt = hintText(CHAIN[R.idx], G.p, level); strip(`${t('case.hint', { n: level })}${cost ? ` (−${cost} s)` : ''}`, txt, 'hint', 9000); stopSpeech(); say(txt); R.progressT = performance.now(); paintHint();
}
function tick() {
  if (R.phase === 'end') return; const left = timeLeft(); showTime(left);
  if (left <= 0 && (R.phase === 'play' || R.phase === 'between')) { showTime(0); end(false); return; }
  if (R.phase === 'play' && !G.done && R.hint === 0 && performance.now() - R.progressT > AUTO_HINT_MS) giveHint(1, true);
  requestAnimationFrame(tick);
}

async function main() {
  await loadStrings(); await loadEnVoices();
  window.__case08 = { G, R, K, CHAIN, SEED, skipTo: (i) => { G.done = true; stopSpeech(); R.phase = 'play'; show(i); } };
  buildFixed(); buildPorts(['red', 'black', 'yellow', 'green', 'blue']); wirePatchbay(); wireEncoders(); wireKeypad(); wireJoystick(); wireKeys(); wireHatches();
  $('#btnAgain').addEventListener('click', () => { const u = new URL(location.href); u.searchParams.delete('seed'); location.href = u.toString(); });
  G.campaign = onFinish;
  eye = createEye($('#eye'), { config: { ...EYE, radiusOfMin: 0.3, center: { x: 0.5, y: 0.5 } }, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches }); eye.start(); eye.setMood('watching');
  $('#coverArm').addEventListener('click', () => coverTap('Arm')); $('#leverArm').addEventListener('click', () => { audio(); armFlip(); });
  $('#coverTx').addEventListener('click', () => coverTap('Tx')); $('#leverTx').addEventListener('click', txFlip);
  $('#btnHint').addEventListener('click', () => { audio(); giveHint(R.hint + 1); });
  $('#leverArm').disabled = true; $('#leverTx').disabled = true; paintHint();
  R.obj = { label: t('case.step', { n: 0, of: CHAIN.length }).replace('Step 0', 'ARM'), text: t('game.armRule'), long: false }; showObjective(); showTime(TIME_S); $('#stepNo').textContent = 'ARM';
  $('#gtArm').classList.add('armed'); G.done = true;
  new ResizeObserver(() => { fitPlayfield(); drawCables(true); }).observe($('#face-mallette')); new ResizeObserver(fitPlayfield).observe($('.hud')); addEventListener('resize', () => { fitPlayfield(); drawCables(true); });
  if (q.get('arm') === '0') { R.coverArm = true; armFlip(); }
  requestAnimationFrame(() => { fitPlayfield(); drawCables(true); });
}
main();
