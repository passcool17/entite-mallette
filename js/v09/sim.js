// Entité v0.9 case simulator host. The game itself is js/v09/engine.js (pure); this file only maps the
// simulated case controls to protocol events, and draws the engine's view on the case parts.
// URL: ?seed=N  ?ep=j1..j10|call (debug start)  ?hw=lights,vibe (optional add-ons; no crystal socket)  ?debug=1  ?fast=1 (voice 0.15 s)  ?frames=turq (turquoise screen frames, default off)  ?lang=fr|en (default fr, kept in localStorage by the manual's switch)  ?voix=tts (speech synthesis in the chosen language instead of the recorded files)
import * as E from './engine.js?v=0.9.5';
import { createAudio } from './audio.js?v=0.9.5';
import { createManual } from './manual.js?v=0.9.5';
import { captionScrollTiming } from './caption.js?v=0.9.5';
import { voiceWindow, LOSE_SOON_S } from './prefetch.js?v=0.9.5';
import { createEye } from '../eye.js?v=0.8.3';
import { EYE, CYD, deepMerge } from '../eye-config.js?v=0.8.3';

const $ = (s) => document.querySelector(s);
const q = new URLSearchParams(location.search);
const SEED = q.has('seed') ? Math.max(0, parseInt(q.get('seed'), 10) || 0) : Math.floor(Math.random() * 1e6);
const HW = new Set((q.get('hw') || '').split(',').filter(Boolean));
const FAST = q.get('fast') === '1', DEBUG = q.get('debug') === '1', DRY = q.get('voice') === 'dry';   // ?voice=dry: dry handler for brief + call
const START_AT = E.ORDER.includes(q.get('ep')) ? q.get('ep') : null;
const COL = { off: '#1a1f24', white: '#f4f7fb', violet: '#b44aff', blue: '#3d8bff', green: '#36f08a', red: '#ff3b30', yellow: '#ffd60a', cyan: '#4fd8ff', teal: '#22d3c5' };
const WIRE = { black: '#2b2f35', blue: '#2b7cff', green: '#22c55e', red: '#e53935', yellow: '#f5c518' };
const CY = 'rgb(58,178,232)';
// 0.9.5: two string files (strings/v09-en.json, v09-fr.json, same keys). FR is the default; EN stays as the fallback for any missing key.
const LANG_KEY = 'entite-mallette.v09.lang', VOICE_KEY = 'entite-mallette.v09.voice';
let LANG = document.documentElement.lang === 'en' ? 'en' : 'fr';
let STRS = { en: {}, fr: {} };
let STR = { voice: {}, sim: {}, screen: {} };
const at = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
const fill = (s, vars) => { if (vars) for (const [a, b] of Object.entries(vars)) s = s.replaceAll(`{${a}}`, b); return s; };
const t = (k, vars) => fill(at(STR.sim, k) ?? at(STRS.en.sim, k) ?? k, vars);
const str = (p, vars) => { const v = at(STR, p) ?? at(STRS.en, p); return typeof v === 'string' ? fill(v, vars) : v; };
const voiceModeOf = () => { if (q.get('voix') === 'tts') return 'tts'; try { return localStorage.getItem(VOICE_KEY) === 'tts' ? 'tts' : 'rec'; } catch { return 'rec'; } };

const engine = E.createEngine({ seed: SEED, flags: { crystal: false, lights: HW.has('lights'), vibe: HW.has('vibe') }, startAt: START_AT });
const S = engine.state;
const send = (type, extra = {}) => { if (!alive) return; audio.unlock(); engine.send({ type, ...extra }, performance.now()); };

// ---------------- audio: samples (SFX, music, FR or EN recorded voices) + synth/TTS fallback; see js/v09/audio.js ----------------
// ?mute=1 / ?mute=0 force the mute state; otherwise the last choice is kept across reloads (localStorage). ?assets=0 skips every sample (synth tones + browser TTS only).
const MUTE_KEY = 'entite-mallette.v09.muted';
const store = {
  get() { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; } },   // private mode / storage off: start unmuted, as before
  set(m) { try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* not kept; mute still works for this visit */ } },
};
// ?musicrate=main: music on the main AudioContext (0.9.3 path), for an A/B listen against the 0.9.4 32 kHz music context.
const audio = createAudio({ muted: q.has('mute') ? q.get('mute') === '1' : store.get(), assets: q.get('assets') !== '0', musicRate: q.get('musicrate') === 'main' ? 0 : 32000 });
audio.setVoiceDir(LANG === 'en' ? 'v/' : '../audio-fr/v/');
if (typeof requestIdleCallback === 'function') requestIdleCallback(() => { if (voiceModeOf() !== 'tts') audio.warm(); }, { timeout: 4000 }); else setTimeout(() => { if (voiceModeOf() !== 'tts') audio.warm(); }, 1500);

const voice = (() => {
  const queue = []; let busy = false, gen = 0, cur = null, voices = [];
  const pickVoices = () => {
    const all = window.speechSynthesis?.getVoices?.() || [];
    voices = all.filter((v) => (LANG === 'fr' ? /^fr/i : /^en/i).test(v.lang));
    if (LANG === 'fr') voices.sort((a, b) => (/CA/i.test(b.lang) ? 1 : 0) - (/CA/i.test(a.lang) ? 1 : 0));   // fr-CA first when the phone has it
  };
  if (window.speechSynthesis) { pickVoices(); speechSynthesis.addEventListener?.('voiceschanged', pickVoices); }
  const pref = (who) => {
    const want = LANG === 'fr'
      ? (who === 'handler' ? [/female|femme|amélie|amelie|chantal|denise|google fran/i] : [/nicolas|thomas|antoine|claude|jean|male|homme|google fran/i])
      : (who === 'handler' ? [/female|samantha|karen|moira|zira|google us english/i] : [/uk english male|daniel|male|david|alex|fred/i]);
    for (const re of want) { const v = voices.find((x) => re.test(x.name)); if (v) return v; }
    return voices[0] || null;
  };
  const textOf = (id, vars) => fill(STR.voice[id]?.text || STRS.en.voice?.[id]?.text || '', vars);
  const estimate = (s) => (FAST ? 150 : 400 + s.split(/\s+/).length * 360);
  // candidate files, most specific first: engine file (/v/<id>-<vars>.mp3), then the base id; dry handler alt for brief + call
  const relsFor = (id, file, who) => {
    const base = (file || `/v/${id}.mp3`).replace(/^\//, ''), rels = [base];
    if (base !== `v/${id}.mp3`) rels.push(`v/${id}.mp3`);
    if (DRY && LANG === 'en' && who === 'handler' && (id === 'brief' || id === 'call')) rels.unshift(`alt/${id}_dry.mp3`);
    return rels;
  };
  function finish(g, item) {
    if (g !== gen || cur !== item || item.done) return;
    item.done = true; busy = false; cur = null; document.body.classList.remove('talk'); $('#case').classList.remove('talk');
    audio.duck(false);
    engine.send({ type: 'VOICE_DONE', id: item.id }, performance.now()); pump();
  }
  function pump() {
    if (busy || !queue.length) return;
    const { id, vars, file } = queue.shift(), text = textOf(id, vars), who = STR.voice[id]?.who || STRS.en.voice?.[id]?.who || 'entity', g = gen;
    const item = { id, who, t0: performance.now(), done: false };
    if (voiceModeOf() === 'tts') item.src = 'tts';
    busy = true; cur = item; showVoiceLine(text); if (who === 'entity') $('#case').classList.add('talk');
    audio.duck(true);
    if (!FAST) { if (id === 'twist') audio.sfx('eye_glitch'); if (id === 'call') audio.sfx('fake_call_ring'); }
    const ms = estimate(text), lead = !FAST && id === 'call' ? 1000 : 0;                    // fake call: let the ring play first
    const fin = () => finish(g, item);
    if (FAST || audio.muted || !text) { setTimeout(fin, ms + lead); return; }
    const tts = () => {
      if (g !== gen || cur !== item) return;
      if (!window.speechSynthesis) { setTimeout(fin, ms); return; }
      const u = new SpeechSynthesisUtterance(text); const v = pref(who); if (v) u.voice = v; u.lang = v?.lang || (LANG === 'fr' ? 'fr-CA' : 'en-US');
      if (who === 'handler') { u.pitch = 1.15; u.rate = 1.05; } else { u.pitch = 0.2; u.rate = 0.86; }
      u.onend = fin; u.onerror = fin; setTimeout(fin, ms * 1.8 + 2500);
      speechSynthesis.speak(u);
    };
    setTimeout(() => {
      if (g !== gen || cur !== item) return;
      if (voiceModeOf() === 'tts') { item.src = 'tts'; tts(); return; }   // ?voix=tts or the manual's switch: speech synthesis, no mp3
      audio.playVoice(relsFor(id, file, who), fin).then((r) => {
        if (g !== gen || cur !== item || r.status === 'stale') return;
        if (r.status === 'file') { item.src = 'file'; timeVoiceLine(r.dur * 1000); setTimeout(fin, r.dur * 1000 + 2500); } else { item.src = 'tts'; tts(); }
      });
    }, lead);
  }
  return {
    say(id, vars, file) { queue.push({ id, vars, file }); pump(); },
    stop() { gen++; queue.length = 0; busy = false; cur = null; audio.stopVoice(); audio.duck(false); $('#case').classList.remove('talk'); try { speechSynthesis?.cancel(); } catch { /* none */ } },
    get cur() { return cur; },
    refresh: pickVoices,
  };
})();

// ---------------- sim-only local feel + spoken line (engine parity unchanged) ----------------
function showVoiceLine(text, holdMs) {
  const el = $('#live'); if (!el) return;
  el.classList.remove('scrolls'); el.style.removeProperty('--cap-dy');
  if (text) { const inner = document.createElement('span'); inner.className = 'cap-in'; inner.textContent = text; el.replaceChildren(inner); } else el.textContent = '';
  el.hidden = !text;
  try { placeArmHint(); } catch { /* before layout */ }
  timeVoiceLine(holdMs);
  try { placeChrome(); } catch { /* before layout */ }
}
function timeVoiceLine(holdMs) {
  const el = $('#live'); if (!el || el.hidden || FAST) return;
  const inner = el.querySelector('.cap-in'); if (!inner) return;
  const text = inner.textContent || '';
  const over = el.scrollHeight - el.clientHeight;
  el.classList.remove('scrolls');
  if (over <= 2 || !text) return;
  const hold = holdMs != null ? holdMs : (400 + text.split(/\s+/).length * 360);
  const { delay, dur } = captionScrollTiming(hold);
  el.style.setProperty('--cap-dy', `${-over}px`);
  el.style.setProperty('--cap-delay', `${delay}ms`);
  el.style.setProperty('--cap-ms', `${dur}ms`);
  void el.offsetWidth; el.classList.add('scrolls');
}
function feel(el, kind = 'press', snd = null) {
  if (!el) return;
  if (snd) audio.sfx(snd);
  el.classList.remove('feel-press', 'feel-wiggle', 'feel-flash');
  void el.offsetWidth;
  el.classList.add(kind === 'wiggle' ? 'feel-wiggle' : kind === 'flash' ? 'feel-flash' : 'feel-press');
  clearTimeout(el._feelT);
  el._feelT = setTimeout(() => el.classList.remove('feel-press', 'feel-wiggle', 'feel-flash'), 220);
}
function flashClockDigit(ch) {
  const tm = $('#tm'); if (!tm) return;
  tm.dataset.flash = ch;
  tm.classList.add('feel-flash');
  clearTimeout(tm._feelT);
  tm._feelT = setTimeout(() => tm.classList.remove('feel-flash'), 180);
}
// Tap = pointerdown + pointerup on the same element with the same pointerId (any pointer, so a 2nd finger works: Chromium sends NO click for it).
// A click with detail 0 (keyboard Enter/Space, el.click()) still activates; a pointer-made click right after is ignored.
let lastTapAt = -1e9;   // any tap: the click Chrome synthesises after a touch is hit-tested again and can land on the control that just appeared under the finger
function tap(el, fn) {
  let pid = null, x0 = 0, y0 = 0;
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button !== 0) return; pid = e.pointerId; x0 = e.clientX; y0 = e.clientY; });
  el.addEventListener('pointerup', (e) => {
    if (e.pointerId !== pid) return; pid = null;
    if (el.disabled || Math.hypot(e.clientX - x0, e.clientY - y0) > 18) return;
    lastTapAt = performance.now(); fn(e);
  });
  el.addEventListener('pointercancel', () => { pid = null; });
  el.addEventListener('click', (e) => { if (e.detail > 0 && performance.now() - lastTapAt < 800) return; fn(e); });
}
function bindFaceSwipe(face, i) {
  let pid = null, y0 = 0, acc = 0, dragged = false;
  face.addEventListener('pointerdown', (e) => {
    pid = e.pointerId; y0 = e.clientY; acc = 0; dragged = false;
    try { face.setPointerCapture(e.pointerId); } catch { /* none */ }
  });
  face.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pid) return;
    const dy = e.clientY - y0; y0 = e.clientY; acc += dy;
    const step = 16;
    while (acc <= -step) { acc += step; dragged = true; audio.sfx('encoder_click'); send('ENC_TURN', { i, d: 1 }); }
    while (acc >= step) { acc -= step; dragged = true; audio.sfx('encoder_click'); send('ENC_TURN', { i, d: -1 }); }
  });
  let fromPtr = false;
  const end = (e) => {
    if (e.pointerId !== pid) return;
    pid = null;
    if (!dragged) { fromPtr = true; audio.sfx('encoder_press'); send('ENC_PRESS', { i }); }
  };
  face.addEventListener('pointerup', end);
  face.addEventListener('pointercancel', () => { pid = null; });
  face.addEventListener('click', () => {
    if (fromPtr) { fromPtr = false; return; }
    if (!dragged) { audio.sfx('encoder_press'); send('ENC_PRESS', { i }); }
  });
}

// ---------------- language (0.9.5) ----------------
// Static plates and aria labels carry data-t / data-t-aria keys; the FR text is in the HTML so there is no English flash, applyStatic() swaps it for EN.
let manual = null;
function applyStatic() {
  document.documentElement.lang = LANG;
  $$('[data-t]').forEach((el) => { if (el.closest('#manual')) return; const v = str(el.dataset.t); if (typeof v !== 'string') return; el.textContent = v; if (el.dataset.text !== undefined) el.dataset.text = v; });
  $$('[data-t-aria]').forEach((el) => { if (el.closest('#manual')) return; const v = str(el.dataset.tAria); if (typeof v === 'string') el.setAttribute('aria-label', v); });
  document.title = t('title');
  const md = document.querySelector('meta[name="description"]'); if (md && t('description')) md.setAttribute('content', t('description'));
}
function relabel() {
  applyStatic();
  $$('.bar').forEach((el, b) => el.setAttribute('aria-label', t('bar', { n: b + 1 })));
  $$('.knob').forEach((k, i) => { k.querySelector('.kb.up')?.setAttribute('aria-label', t('knobUp', { n: i + 1 })); k.querySelector('.kb.dn')?.setAttribute('aria-label', t('knobDown', { n: i + 1 })); });
  knobs.forEach((f) => { f.textContent = ''; });                       // renderDom writes the letter and its label again on the next frame
  $('#joyPress')?.setAttribute('aria-label', t('joyPress')); $('#joy')?.setAttribute('aria-label', t('joystick'));
  $('#tm')?.setAttribute('aria-label', t('clock')); $('#cyd1')?.setAttribute('aria-label', t('cyd1')); $('#cyd2')?.setAttribute('aria-label', t('cyd2'));
  $('#btnMute')?.setAttribute('aria-label', t('mute')); $('#btnAgain')?.setAttribute('aria-label', t('again')); $('#btnFrames')?.setAttribute('aria-label', t('frames'));
  $('#btnManual')?.setAttribute('aria-label', str('ui.manualOpen'));
  const ah = $('#armHint'); if (ah && !ah.hidden) ah.textContent = t('armHint');
  const hh = $('#holdHint'); if (hh && !hh.hidden) hh.textContent = t('holdHint');
  voice.refresh(); manual?.refresh();
}
function setLang(l) {
  LANG = l === 'en' ? 'en' : 'fr';
  STR = STRS[LANG]?.sim ? STRS[LANG] : STRS.en;
  try { localStorage.setItem(LANG_KEY, LANG); } catch { /* not kept */ }
  const u = new URL(location.href); if (u.searchParams.has('lang')) { u.searchParams.delete('lang'); history.replaceState(null, '', u); }   // the stored choice now wins over ?lang=
  audio.setVoiceDir(LANG === 'en' ? 'v/' : '../audio-fr/v/');
  winKey = '';
  relabel();
}
function setVoiceMode(m) { try { localStorage.setItem(VOICE_KEY, m); } catch { /* not kept */ } winKey = ''; if (m !== 'tts') audio.warm(); else audio.prefetch([]); }

// ---------------- build the case ----------------
const bays = [], ports = [], knobs = [];
let selPort = -1;
function build() {
  document.title = t('title');
  const md = document.querySelector('meta[name="description"]'); if (md && t('description')) md.setAttribute('content', t('description'));
  for (let b = 0; b < 5; b++) {
    const bay = document.createElement('div'); bay.className = 'bay';
    const bar = document.createElement('div'); bar.className = 'bar'; bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', t('bar', { n: b + 1 }));
    const leds = []; for (let k = 0; k < 8; k++) { const l = document.createElement('i'); l.className = 'led'; bar.append(l); leds.unshift(l); }
    const jack = document.createElement('button'); jack.type = 'button'; jack.className = 'jack'; jack.dataset.jack = b;
    tap(jack, () => onJack(b));
    bay.append(bar, jack); $('#bays').append(bay); bays.push({ leds, jack, key: '' });
  }
  E.LINE_COLOURS.forEach((c, p) => {
    const el = document.createElement('button'); el.type = 'button'; el.className = `port ${c}`; el.dataset.port = p;
    el.innerHTML = `<span class="silk">B${p + 1}</span><span class="plug"></span>`; tap(el, () => onPort(p)); $('#ports').append(el); ports.push(el);
  });
  for (let i = 0; i < 5; i++) {
    const k = document.createElement('div'); k.className = 'knob';
    k.innerHTML = `<button type="button" class="kb up" aria-label="${t('knobUp', { n: i + 1 })}"></button><button type="button" class="face"></button><button type="button" class="kb dn" aria-label="${t('knobDown', { n: i + 1 })}"></button><span class="silk">E${i + 1}</span>`;
    const [up, face, dn] = k.querySelectorAll('button');
    tap(up, () => send('ENC_TURN', { i, d: 1 })); tap(dn, () => send('ENC_TURN', { i, d: -1 }));
    bindFaceSwipe(face, i);
    face.addEventListener('wheel', (e) => { e.preventDefault(); audio.sfx('encoder_click'); send('ENC_TURN', { i, d: e.deltaY < 0 ? 1 : -1 }); }, { passive: false });
    $('#knobs').append(k); knobs.push(face);
  }
  for (const key of ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D']) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = key; if ('ABCD'.includes(key)) b.className = 'alt';
    tap(b, () => { flashClockDigit(key); send('KEYPAD', { key }); }); $('#keypad').append(b);
  }
  $('#keypad').setAttribute('aria-label', t('keypad'));
  const dh = $('#digitHits');
  E.C.J9_DIGIT_RECTS.forEach((rect, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'hit off'; b.dataset.i = i;
    tap(b, () => { const [x, y, w, h] = E.C.J9_DIGIT_RECTS[i]; send('TAP', { scr: 2, x: Math.round(x + w / 2), y: Math.round(y + h / 2) }); });
    dh.append(b);
  });
  tap($('#hintHit'), () => send('HINT'));
  const pup = $('#pupilHit');
  const pupXY = () => ({ x: E.C.PUPIL2.x, y: E.C.PUPIL2.y });
  const latchPtr = (e) => e.pointerType === 'mouse' || e.pointerType === 'pen';
  const releasePupil = () => {
    if (!pupilLatch) return;
    pupilLatch = false;
    send('HOLD_END', pupXY());
  };
  pup.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (latchPtr(e)) {
      if (pupilLatch) releasePupil();
      else { pupilLatch = true; send('HOLD_START', pupXY()); }
      return;
    }
    send('HOLD_START', pupXY());
  });
  pup.addEventListener('pointerup', (e) => { if (!latchPtr(e)) send('HOLD_END', pupXY()); });
  pup.addEventListener('pointercancel', (e) => { if (!latchPtr(e)) send('HOLD_END', pupXY()); });
  addEventListener('pagehide', releasePupil);
  addEventListener('blur', releasePupil);

  document.querySelectorAll('.jd').forEach((b) => { b.setAttribute('aria-label', t(b.dataset.dir)); tap(b, () => send('JOY_DIR', { dir: b.dataset.dir })); });
  $('#joyPress').setAttribute('aria-label', t('joyPress')); tap($('#joyPress'), () => send('JOY_PRESS'));
  $('#joy').setAttribute('aria-label', t('joystick'));
  // levers
  for (const id of ['arm', 'tx']) {
    const el = $(`#${id}`), cover = el.querySelector('.lv-cover'), bat = el.querySelector('.lv-bat');
    cover.setAttribute('aria-label', t(id === 'arm' ? 'armCover' : 'txCover')); bat.setAttribute('aria-label', t(id === 'arm' ? 'armLever' : 'txLever'));
    tap(cover, () => { audio.unlock(); const open = cover.getAttribute('aria-expanded') !== 'true'; cover.setAttribute('aria-expanded', String(open)); bat.disabled = !open; audio.sfx('cover_flip'); });
    tap(bat, () => {
      if (id === 'arm') { if (bat.getAttribute('aria-checked') === 'true') return; bat.setAttribute('aria-checked', 'true'); clearArmHint(); audio.sfx('lever_arm'); send('ARM_ON'); return; }
      if (bat.getAttribute('aria-checked') === 'true') { bat.setAttribute('aria-checked', 'false'); send('TX_OFF'); return; }
      bat.setAttribute('aria-checked', 'true'); audio.sfx('lever_transmit'); send('TX_ON');
      clearTimeout(bat._t); bat._t = setTimeout(() => { if (bat.getAttribute('aria-checked') === 'true') { bat.setAttribute('aria-checked', 'false'); send('TX_OFF'); } }, 1200);   // sim: lever springs back
    });
  }
  [0, 1].forEach((k) => {
    const b = $(`#lock${k}`); b.setAttribute('aria-label', t(k ? 'keyII' : 'keyI'));
    tap(b, () => {
      const ready = b.getAttribute('aria-disabled') !== 'true';
      if (!ready) { feel(b, 'wiggle'); return; }
      const on = b.getAttribute('aria-pressed') !== 'true';
      audio.sfx('key_turn');
      b.setAttribute('aria-pressed', String(on));
      send('KEY', { k, on });
    });
  });
  for (const h of ['A', 'B']) {
    const el = $(`#hatch${h}`);
    el.setAttribute('aria-label', t(h === 'A' ? 'hatchA' : 'hatchB'));
    const nudge = () => feel(el, 'wiggle', 'hatch_open');
    el.addEventListener('pointerdown', nudge);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nudge(); } });
  }
  $('#tm').setAttribute('aria-label', t('clock'));
  $('#cyd1').setAttribute('aria-label', t('cyd1')); $('#cyd2').setAttribute('aria-label', t('cyd2'));
  if (HW.has('lights')) $('#case').classList.add('flag-lights');
  // chrome (sim only, outside the case)
  const mute = $('#btnMute'); const paintMute = () => { mute.setAttribute('aria-pressed', String(audio.muted)); mute.setAttribute('aria-label', t('mute')); mute.innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/>${audio.muted ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>'}</svg>`; };
  tap(mute, () => { audio.setMuted(!audio.muted); store.set(audio.muted); if (audio.muted) { try { speechSynthesis?.cancel?.(); } catch { /* none */ } } paintMute(); }); paintMute();
  const again = $('#btnAgain'); again.setAttribute('aria-label', t('again')); again.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/></svg>';
  tap(again, () => { shutdown(); const u = new URL(location.href); u.searchParams.delete('seed'); u.searchParams.delete('ep'); u.searchParams.delete('arm'); location.href = u.toString(); });
  const framesBtn = $('#btnFrames');
  if (framesBtn) {
    const paintFrames = () => {
      const on = document.documentElement.dataset.frames === 'turq';
      framesBtn.setAttribute('aria-pressed', String(on));
      framesBtn.setAttribute('aria-label', t('frames'));
      framesBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';   // 0.9.5: was the text "FR", which now reads as a language switch
    };
    tap(framesBtn, () => {
      const on = document.documentElement.dataset.frames !== 'turq';
      if (on) document.documentElement.dataset.frames = 'turq';
      else delete document.documentElement.dataset.frames;
      const u = new URL(location.href);
      if (on) u.searchParams.set('frames', 'turq'); else u.searchParams.delete('frames');
      history.replaceState(null, '', u);
      paintFrames();
    });
    paintFrames();
  }
  const manBtn = $('#btnManual');
  if (manBtn) {
    manBtn.setAttribute('aria-label', str('ui.manualOpen'));
    let wait = 0;
    manBtn.addEventListener('click', () => { clearTimeout(wait); manual?.open(); });
    manBtn.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') return;
      if (manBtn.disabled) return;
      clearTimeout(wait);
      wait = setTimeout(() => { if (!manual?.isOpen) manual?.open(); }, 320);
    });
  }
  // touch screens: one packet per CYD2 gesture (logical 320 x 240 landscape, rot 3 USB west)
  const scr2 = $('#scr2'); let tid = null, g0 = null, gLast = null, holdT = 0, holding = false;
  const HOLD_MS = 350, STROKE_PX = 48;
  const xy = (e, el) => { const r = el.getBoundingClientRect(); return { x: Math.round(((e.clientX - r.left) / r.width) * 320), y: Math.round(((e.clientY - r.top) / r.height) * 240) }; };
  const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  scr2.addEventListener('pointerdown', (e) => {
    if (tid != null) return; tid = e.pointerId; holding = false; g0 = gLast = xy(e, scr2);
    try { scr2.setPointerCapture(e.pointerId); } catch { /* synthetic */ } e.preventDefault();
    holdT = setTimeout(() => { if (tid === e.pointerId && dist(g0, gLast) < STROKE_PX) { holding = true; send('HOLD_START', { x: g0.x, y: g0.y }); } }, HOLD_MS);
  });
  scr2.addEventListener('pointermove', (e) => { if (e.pointerId === tid) gLast = xy(e, scr2); });
  const up = (e) => {
    if (e.pointerId !== tid) return; clearTimeout(holdT); const p = xy(e, scr2); tid = null;
    if (holding) { send('HOLD_END', { x: p.x, y: p.y }); holding = false; return; }
    if (g0 && dist(g0, p) >= STROKE_PX) { send('STROKE', { x0: g0.x, y0: g0.y, x1: p.x, y1: p.y }); return; }
    send('TAP', { scr: 2, ...(g0 || p) });
  };
  scr2.addEventListener('pointerup', up); scr2.addEventListener('pointercancel', up);
  $('#scr1').addEventListener('pointerdown', (e) => send('TAP', { scr: 1, ...xy(e, $('#scr1')) }));
  // keyboard (desktop): digits # * = keypad, arrows = joystick, Enter = joystick press, H held = finger on the 2nd eye's pupil
  addEventListener('keydown', (e) => {
    if ($('#manual')?.open) return;   // 0.9.5: keys belong to the manual while it is open
    if (e.repeat && e.key.toLowerCase() !== 'h') return;
    if (/^[0-9#*]$/.test(e.key)) send('KEYPAD', { key: e.key });
    else if (e.key.startsWith('Arrow')) { e.preventDefault(); send('JOY_DIR', { dir: e.key.slice(5).toLowerCase() }); }
    else if (e.key === 'Enter' && e.target === document.body) send('JOY_PRESS');
    else if (e.key.toLowerCase() === 'h' && !e.repeat && tid == null) { tid = 'kbd'; send('HOLD_START', { x: E.C.PUPIL2.x, y: E.C.PUPIL2.y }); }
  });
  addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 'h' && tid === 'kbd') { tid = null; send('HOLD_END', { x: E.C.PUPIL2.x, y: E.C.PUPIL2.y }); } });
  addEventListener('pointerdown', (e) => { audio.unlock(); if (e.pointerType === 'mouse' || e.pointerType === 'pen') sawFinePtr = true; }, { capture: true });
  $('#case').addEventListener('pointerdown', (e) => {
    if (!S.arm) pointToArm();
    const hatch = e.target.closest?.('.hatch');
    const cyd = e.target.closest?.('#cyd2, #scr2, #cyd1, #scr1');
    const lock = e.target.closest?.('.lock');
    const btn = e.target.closest?.('button, .port, .jack, .face, .kb, .jd, .jp, .lv-cover, .lv-bat');
    if (hatch) return; // hatch has its own wiggle
    if (cyd) feel(cyd.classList?.contains('glass') ? cyd : cyd.querySelector?.('.glass') || cyd, 'flash');
    else if (lock && lock.getAttribute('aria-disabled') === 'true') feel(lock, 'wiggle', 'bump');
    else if (btn) {
      const j4 = S.game === 'j4' && S.phase === 'play';                                          // the engine plays step/bump there
      const snd = btn.closest('.keypad') ? 'keypad_press' : btn.matches('.kb') ? 'encoder_click' : btn.matches('.jd, .jp') ? (j4 ? null : 'step') : null;
      feel(btn, 'press', snd);
    }
  }, { capture: true });
  $('#case').addEventListener('contextmenu', (e) => e.preventDefault());
  $('#case').addEventListener('selectstart', (e) => e.preventDefault());
  document.querySelector('.chrome')?.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('button'); if (btn) feel(btn, 'press', 'keypad_press');
  }, { capture: true });
}

function onPort(p) { if (S.jacks.includes(p)) return; selPort = selPort === p ? -1 : p; audio.sfx('jack_plug'); }
function onJack(j) {
  if (S.jacks[j] != null) { audio.sfx('jack_unplug'); send('JACK_OUT', { jack: j }); wiresDirty = true; return; }
  if (selPort < 0) { feel(bays[j]?.jack, 'wiggle', 'bump'); return; }
  audio.sfx('jack_plug'); send('JACK_IN', { jack: j, port: selPort }); selPort = -1; wiresDirty = true;
}

// ---------------- eyes ----------------
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const eyeCfg = deepMerge(EYE, { ...CYD.overrides, center: { x: 0.5, y: 0.5 }, radiusOfMin: 0.4, radiusOfHeight: 0.4, render: { maxDpr: 1.5, vignette: 0.6 } });
const eye2Cfg = deepMerge(eyeCfg, { rings: { rows: 5 } });
let eye1, eye2;

// ---------------- screens (logical 320 x 240) ----------------
const g1 = $('#scr1').getContext('2d'), g2 = $('#scr2').getContext('2d');
const FONT = (px) => `700 ${px}px 'Chakra Petch', system-ui, sans-serif`;
function bg(g) { const r = g.createRadialGradient(160, 120, 10, 160, 120, 200); r.addColorStop(0, '#0b2438'); r.addColorStop(1, '#02070d'); g.fillStyle = r; g.fillRect(0, 0, 320, 240); }
function glowText(g, s, x, y, px, col) { g.font = FONT(px); g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = col; g.shadowBlur = 18; g.fillStyle = col; g.fillText(s, x, y); g.shadowBlur = 0; }
function hintIcon(g) { const [x, y, w, h] = E.C.HINT_RECT, cx = x + w / 2, cy = y + h / 2; g.lineWidth = 3; g.strokeStyle = CY; g.fillStyle = 'rgba(2,7,13,.75)'; g.beginPath(); g.arc(cx, cy, 22, 0, 7); g.fill(); g.stroke(); glowText(g, STR.screen.hintIcon || '?', cx, cy + 1, 28, '#cfeeff'); }
function drawMiniEye(g, x, y, r, mood) {
  g.save(); g.translate(x, y);
  const iris = mood === 'angry' || mood === 'boom' ? '#3d8bff' : mood === 'defused' ? '#7fdcff' : '#1a6a8a';
  const glow = mood === 'angry' || mood === 'boom' ? '#4fd8ff' : '#3ab2e8';
  g.fillStyle = '#041018'; g.beginPath(); g.ellipse(0, 0, r * 1.15, r * 0.85, 0, 0, 7); g.fill();
  g.strokeStyle = glow; g.lineWidth = 3; g.shadowColor = glow; g.shadowBlur = 14;
  g.beginPath(); g.ellipse(0, 0, r * 1.15, r * 0.85, 0, 0, 7); g.stroke(); g.shadowBlur = 0;
  g.fillStyle = iris; g.beginPath(); g.arc(0, 0, r * 0.55, 0, 7); g.fill();
  g.fillStyle = '#02070d'; g.beginPath(); g.arc(0, 2, r * (mood === 'angry' ? 0.38 : 0.28), 0, 7); g.fill();
  g.fillStyle = '#e8fbff'; g.beginPath(); g.arc(-r * 0.15, -r * 0.15, r * 0.1, 0, 7); g.fill();
  g.restore();
}
const slotX = (i) => 32 + i * 64;

function drawScreen1(v, now) {
  const c = v.cyd1, g = g1; g.clearRect(0, 0, 320, 240);
  $('#cyd1 .glass').classList.toggle('hide-eye', c.mode !== 'eye' || !!c.twin);
  $('#cyd1').classList.toggle('tremble', !!c.tremble && !reduced);
  $('#cyd1').dataset.eye = c.twin ? 'twin' : (c.mood || c.mode || 'idle');
  if (c.mode === 'off') { g.fillStyle = '#000'; g.fillRect(0, 0, 320, 240); return; }
  if (c.mode === 'eye') {
    if (c.twin) {
      bg(g);
      const merge = c.tremble ? 0.82 : 0.38;
      const gap = 90 * (1 - merge);
      const r = c.tremble ? 58 : 46;
      drawMiniEye(g, 160 - gap, 120, r, c.mood);
      drawMiniEye(g, 160 + gap, 120, r, c.mood);
      if (c.tremble) { g.strokeStyle = 'rgba(127,220,255,.55)'; g.lineWidth = 4; g.shadowColor = CY; g.shadowBlur = 18; g.beginPath(); g.moveTo(160 - 10, 120); g.lineTo(160 + 10, 120); g.stroke(); g.shadowBlur = 0; }
    }
    const b = now - (c.blinkAt || -1e9); if (b < 260) { const k = Math.sin((b / 260) * Math.PI); g.fillStyle = '#000'; g.fillRect(0, 0, 320, 120 * k); g.fillRect(0, 240 - 120 * k, 320, 120 * k); }
    return;
  }
  bg(g);
  if (c.mode === 'letter') { if (c.ch) glowText(g, c.ch, 160, 128, 200, '#7fdcff'); return; }
  if (c.mode === 'sonar') {
    g.strokeStyle = 'rgba(58,178,232,.35)'; g.lineWidth = 2; for (const r of [36, 72, 108]) { g.beginPath(); g.arc(160, 120, r, 0, 7); g.stroke(); }
    const a = (c.sweep - 90) * Math.PI / 180; const grd = g.createConicGradient?.(a - 0.9, 160, 120);
    if (grd) { grd.addColorStop(0, 'rgba(58,178,232,0)'); grd.addColorStop(0.14, 'rgba(58,178,232,.35)'); grd.addColorStop(0.15, 'rgba(58,178,232,0)'); g.fillStyle = grd; g.beginPath(); g.arc(160, 120, 110, 0, 7); g.fill(); }
    g.strokeStyle = '#7fdcff'; g.lineWidth = 3; g.beginPath(); g.moveTo(160, 120); g.lineTo(160 + Math.cos(a) * 110, 120 + Math.sin(a) * 110); g.stroke();
    for (const bp of c.blips) { const ba = (bp.a - 90) * Math.PI / 180; g.globalAlpha = 1 - bp.age; g.fillStyle = '#e8fbff'; g.shadowColor = CY; g.shadowBlur = 14; g.beginPath(); g.arc(160 + Math.cos(ba) * 80, 120 + Math.sin(ba) * 80, 9 + bp.age * 8, 0, 7); g.fill(); g.shadowBlur = 0; g.globalAlpha = 1; }
    return;
  }
  if (c.mode === 'eq') {
    c.cols.forEach((col, k) => {
      const x = 22 + k * 60, w = 40, hOf = (l) => ((l + 1) / 20) * 200;
      const jit = col.target == null ? 0.6 : c.noise; const n = (Math.sin(now / 47 + k * 9) + Math.sin(now / 31 + k * 3)) * 0.5 * jit * 40;
      const h = Math.max(4, Math.min(210, hOf(col.lvl) + n));
      g.fillStyle = col.ok ? '#36f08a' : CY; g.shadowColor = g.fillStyle; g.shadowBlur = 10; g.fillRect(x, 228 - h, w, h); g.shadowBlur = 0;
      if (col.target != null) { const ty = 228 - hOf(col.target); g.strokeStyle = '#e8fbff'; g.lineWidth = 3; g.strokeRect(x - 4, ty - 4, w + 8, 8); }
    });
    g.fillStyle = 'rgba(232,251,255,.5)'; for (let i = 0; i < 60 * c.noise + 10; i++) g.fillRect(Math.random() * 320, Math.random() * 240, 2, 2);
    return;
  }
  if (c.mode === 'cross') {
    const th = c.angle * Math.PI / 180, L = 92, W = 24;
    g.save(); g.translate(160, 128);
    const arm = (ang, col, bit) => { g.save(); g.rotate(ang); g.fillStyle = col; g.shadowColor = col; g.shadowBlur = c.aligned ? 24 : 8; g.fillRect(-W / 2, -L, W, L); if (bit) { g.fillRect(-W / 2 - 8, -L, W + 16, 14); } g.restore(); };
    const ca = c.aligned ? '#e8fbff' : '#7fdcff', cb = c.aligned ? '#e8fbff' : '#3ab2e8';
    arm(th, ca, true); arm(th + Math.PI / 2, ca); arm(-th + Math.PI, cb); arm(-th + Math.PI * 1.5, cb);
    g.restore();
    g.fillStyle = '#ffd60a'; g.beginPath(); g.moveTo(160, 2); g.lineTo(148, 20); g.lineTo(172, 20); g.closePath(); g.fill();
  }
}

function drawScreen2(v, now) {
  const c = v.cyd2, g = g2; g.clearRect(0, 0, 320, 240);
  $('#cyd2 .glass').classList.toggle('hide-eye', c.mode !== 'eye2');
  if (c.mode !== 'eye2') bg(g);
  switch (c.mode) {
    case 'start': {
      if (armHint) {
        g.save(); g.fillStyle = CY; g.shadowColor = CY; g.shadowBlur = 22;
        g.font = FONT(92); g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('ARM', 160, 120); g.restore(); g.shadowBlur = 0; break;
      }
      const k = 0.85 + Math.sin(now / 300) * 0.08; g.save(); g.translate(160, 120); g.scale(k, k); g.fillStyle = CY; g.shadowColor = CY; g.shadowBlur = 24; g.beginPath(); g.moveTo(-34, -48); g.lineTo(52, 0); g.lineTo(-34, 48); g.closePath(); g.fill(); g.restore(); g.shadowBlur = 0; break;
    }
    case 'cal': case 'letters': c.letters.forEach((l, i) => glowText(g, l, slotX(i), 132, 60, c.done ? '#36f08a' : '#cfeeff')); break;
    case 'rings': c.fill.forEach((f, i) => { g.lineWidth = 4; g.strokeStyle = f ? COL[f] : 'rgba(58,178,232,.6)'; g.fillStyle = f ? COL[f] : 'transparent'; g.beginPath(); g.arc(slotX(i), 130, 24, 0, 7); if (f) { g.shadowColor = COL[f]; g.shadowBlur = 16; g.fill(); g.shadowBlur = 0; } g.stroke(); }); break;
    case 'dots': { const gap = 70, x0 = 160 - ((c.n - 1) * gap) / 2; for (let i = 0; i < c.n; i++) { g.lineWidth = 4; g.strokeStyle = CY; g.beginPath(); g.arc(x0 + i * gap, 132, 20, 0, 7); if (i < c.filled) { g.fillStyle = '#7fdcff'; g.shadowColor = CY; g.shadowBlur = 16; g.fill(); g.shadowBlur = 0; } g.stroke(); } break; }
    case 'maze': case 'map': drawMaze(g, c); break;
    case 'boxes': for (let i = 0; i < 4; i++) { const x = 14 + i * 76, d = c.entry[i] || ''; g.lineWidth = 4; g.strokeStyle = c.locked ? COL.red : CY; g.strokeRect(x, 86, 64, 92); if (d) glowText(g, d, x + 32, 134, 64, '#e8fbff'); } break;
    case 'digits': {
      c.digits.forEach((d, i) => {
        const [x, y, w, h] = E.C.J9_DIGIT_RECTS[i];
        if (d.red) { g.fillStyle = 'rgba(255,59,48,.35)'; g.fillRect(x, y, w, h); }
        if (d.gone) { const k = d.shatter; if (k >= 1) return; g.globalAlpha = 1 - k; g.fillStyle = COL.yellow; for (let p = 0; p < 9; p++) { const a = p * 0.7, r = k * 70; g.fillRect(x + w / 2 + Math.cos(a) * r - 6, y + h / 2 + Math.sin(a) * r - 6, 12, 12); } g.globalAlpha = 1; return; }
        glowText(g, String(d.d), x + w / 2, y + h / 2 + 4, 84, COL[d.c]);
      });
      if (c.entry != null) for (let i = 0; i < 4; i++) { g.fillStyle = i < c.entry ? '#e8fbff' : 'rgba(58,178,232,.35)'; g.beginPath(); g.arc(112 + i * 32, 210, 8, 0, 7); g.fill(); }
      break;
    }
    case 'frag': glowText(g, String(c.digit), 160, 128, 170, COL[c.colour]); break;
    case 'trace': {
      g.strokeStyle = 'rgba(58,178,232,.12)'; g.lineWidth = 1; for (let x = 20; x < 320; x += 20) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 240); g.stroke(); } for (let y = 20; y < 240; y += 20) { g.beginPath(); g.moveTo(0, y); g.lineTo(320, y); g.stroke(); }
      const line = (pts, a) => { if (!pts || pts.length < 2) return; g.globalAlpha = a; g.strokeStyle = '#4fd8ff'; g.lineWidth = 14; g.lineCap = 'round'; g.shadowColor = CY; g.shadowBlur = 16; g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (const p of pts) g.lineTo(p.x, p.y); g.stroke(); g.shadowBlur = 0; g.globalAlpha = 1; };
      for (const s of c.strokes) line(s, 0.9); line(c.live, 1); break;
    }
    case 'eye2': if (c.pupil) { g.lineWidth = 4; g.setLineDash(c.holding ? [] : [8, 8]); g.strokeStyle = c.holding ? '#e8fbff' : CY; g.shadowColor = CY; g.shadowBlur = c.holding ? 24 : 6; g.beginPath(); g.arc(E.C.PUPIL2.x, E.C.PUPIL2.y, E.C.PUPIL2.r, 0, 7); g.stroke(); g.setLineDash([]); g.shadowBlur = 0; } break;
    case 'end': {
      glowText(g, c.time, 160, 108, 96, c.won ? '#7fdcff' : '#ff6a5f');
      const n = c.bulbs, x0 = 160 - ((n - 1) * 30) / 2; for (let i = 0; i < n; i++) { const x = x0 + i * 30; g.fillStyle = COL.yellow; g.shadowColor = COL.yellow; g.shadowBlur = 10; g.beginPath(); g.arc(x, 196, 10, 0, 7); g.fill(); g.shadowBlur = 0; g.fillStyle = '#8f9ba5'; g.fillRect(x - 5, 206, 10, 8); }
      break;
    }
    default: break;
  }
  if (c.hint) hintIcon(g);
}
function drawMaze(g, c) {
  const W = c.w, full = c.mode === 'map', px = c.pos % W, py = (c.pos / W) | 0;
  const cs = full ? 30 : 74, ox = full ? 160 - (W * cs) / 2 : 160 - cs / 2 - px * cs, oy = full ? 120 - (c.h * cs) / 2 + 4 : 124 - cs / 2 - py * cs;
  g.lineCap = 'round'; g.lineWidth = full ? 4 : 9; g.strokeStyle = '#7fdcff'; g.shadowColor = CY; g.shadowBlur = full ? 4 : 10;
  for (let y = 0; y < c.h; y++) for (let x = 0; x < W; x++) {
    if (!full && (Math.abs(x - px) > 1 || Math.abs(y - py) > 1)) continue;
    const m = c.cells[y * W + x], X = ox + x * cs, Y = oy + y * cs; g.globalAlpha = full || (x === px && y === py) ? 1 : 0.55;
    g.beginPath(); if (!(m & 1)) { g.moveTo(X, Y); g.lineTo(X + cs, Y); } if (!(m & 2)) { g.moveTo(X + cs, Y); g.lineTo(X + cs, Y + cs); } if (!(m & 4)) { g.moveTo(X, Y + cs); g.lineTo(X + cs, Y + cs); } if (!(m & 8)) { g.moveTo(X, Y); g.lineTo(X, Y + cs); } g.stroke();
  }
  g.globalAlpha = 1; g.shadowBlur = 0;
  if (full) { const ex = c.exit % W, ey = (c.exit / W) | 0; g.fillStyle = '#c8a24a'; g.fillRect(ox + ex * cs + 8, oy + ey * cs + 8, cs - 16, cs - 16); }
  g.fillStyle = '#e8fbff'; g.shadowColor = CY; g.shadowBlur = 16; g.beginPath(); g.arc(ox + px * cs + cs / 2, oy + py * cs + cs / 2, full ? 8 : 15, 0, 7); g.fill(); g.shadowBlur = 0;
}

// ---------------- DOM parts ----------------
let wiresDirty = true, lastJacks = '';
function drawWires() {
  const svg = $('#wires'), stage = $('#stage'); if (!stage) return;
  const sr = stage.getBoundingClientRect(), s = fitScale || 1;
  const W = stage.offsetWidth, H = stage.offsetHeight;
  svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.replaceChildren();
  const ns = 'http://www.w3.org/2000/svg';
  const loc = (r, which) => ({ x: (r.left + r.width / 2 - sr.left) / s, y: (which === 'plug' ? r.top - sr.top : r.top + r.height / 2 - sr.top) / s });
  S.jacks.forEach((p, j) => {
    if (p == null) return;
    const a = loc(ports[p].querySelector('.plug').getBoundingClientRect(), 'plug'), b = loc(bays[j].jack.getBoundingClientRect(), 'jack');
    const k = Math.max(30, Math.abs(a.y - b.y) * 0.5), d = `M ${a.x} ${a.y} C ${a.x} ${a.y - k} ${b.x} ${b.y + k} ${b.x} ${b.y}`;
    for (const [w, col, op] of [[10, '#000', 0.6], [6, WIRE[E.LINE_COLOURS[p]], 0.95]]) { const path = document.createElementNS(ns, 'path'); path.setAttribute('d', d); path.setAttribute('stroke', col); path.setAttribute('stroke-width', w); path.setAttribute('stroke-opacity', op); svg.append(path); }
  });
}
function renderDom(v, now) {
  if (S.arm && armHint) clearArmHint();
  v.bars.forEach((b, i) => {
    const key = `${b.n}|${b.c}`; if (bays[i].key === key) return; bays[i].key = key;
    bays[i].leds.forEach((l, k) => { const on = k < b.n && b.c !== 'off'; l.classList.toggle('on', on); if (on) l.style.setProperty('--c', COL[b.c] || b.c); });
  });
  const jk = S.jacks.join(','); if (jk !== lastJacks) { lastJacks = jk; wiresDirty = true; }
  S.jacks.forEach((p, j) => { const el = bays[j].jack; el.classList.toggle('full', p != null); if (p != null) el.style.setProperty('--plug', WIRE[E.LINE_COLOURS[p]]); el.classList.toggle('armed', selPort >= 0 && p == null); el.setAttribute('aria-label', p != null ? t('jackWith', { n: j + 1, p: p + 1 }) : t('jack', { n: j + 1 })); });
  ports.forEach((el, p) => { const out = S.jacks.includes(p); el.classList.toggle('out', out); el.classList.toggle('sel', selPort === p); el.setAttribute('aria-label', out ? t('portOut', { n: p + 1 }) : t('port', { n: p + 1, c: t(`colour.${E.LINE_COLOURS[p]}`) })); });
  knobs.forEach((f, i) => { const l = E.ALPHA[S.enc[i]]; if (f.textContent !== l) { f.textContent = l; f.style.setProperty('--rot', `${S.enc[i] * 18}deg`); f.setAttribute('aria-label', t('knob', { n: i + 1, l })); } });
  const tm = $('#tmText'); const txt = v.tm.colon ? v.tm.text : v.tm.text.replace(':', ' '); if (tm.textContent !== txt) tm.textContent = txt; $('#tm').classList.toggle('blink', !!v.tm.blink);
  for (const h of ['A', 'B']) { const el = $(`#hatch${h}`); el.classList.toggle('open', v.hatch[h] === 'open'); el.classList.toggle('shake', !!(h === 'A' ? v.hatch.shakeA : v.hatch.shakeB)); el.classList.toggle('wiggle', !!(h === 'A' ? v.hatch.wiggleA : v.hatch.wiggleB)); }
  [0, 1].forEach((k) => { const b = $(`#lock${k}`), has = v.hatch[k ? 'B' : 'A'] === 'open'; b.disabled = false; b.setAttribute('aria-disabled', String(!has)); b.classList.toggle('has-key', has); $(`#hatch${k ? 'B' : 'A'}`).classList.toggle('taken', has); if (b.getAttribute('aria-pressed') !== String(S.keys[k])) b.setAttribute('aria-pressed', String(S.keys[k])); });
  $('#keypad').classList.toggle('locked', !!(v.cyd2.mode === 'boxes' && v.cyd2.locked));
  const step = $('#stepId');
  if (step) {
    const land = document.documentElement.dataset.orient === 'landscape';
    let label;
    if (!S.arm) label = str('ui.stepArm') || 'ARM';
    else if (S.game === 'cal') label = str('ui.stepCal') || 'CAL';
    else if (S.game === 'call') label = str('ui.stepCall') || 'CALL';
    else {
      const n = /^(?:j)(\d+)$/i.exec(S.game || '')?.[1];
      label = n ? str('ui.stepGame', { n }) : (S.game || '').toUpperCase();
    }
    const n = S.arm && S.stepIdx >= 0 ? `${S.stepIdx + 1}/11` : '';
    const txt = n ? (land ? `${label}\n${n}` : `${label} · ${n}`) : label;
    if (step.textContent !== txt) { step.textContent = txt; try { placeChrome(); } catch { /* layout */ } }
    step.hidden = false;
  }
  if (v.lights) { $('#arm').classList.toggle('lit', v.lights.arm); $('#tx').classList.toggle('lit', v.lights.tx); }
  if (S.arm) { const b = $('#arm .lv-bat'); if (b.getAttribute('aria-checked') !== 'true') b.setAttribute('aria-checked', 'true'); }
  if (pupilLatch && !(v.cyd2.mode === 'eye2' && v.cyd2.pupil)) { pupilLatch = false; send('HOLD_END', { x: E.C.PUPIL2.x, y: E.C.PUPIL2.y }); }
  updateHoldHint(v);
  if (wiresDirty) { wiresDirty = false; drawWires(); }
}


// ---------------- fixed design canvas per orientation, uniformly scaled (letterboxed) ----------------
let fitScale = 1, lastDh = 0, lastDw = 0, fitLock = false, armHint = false, pupilLatch = false, alive = true, frameRaf = 0;
const DESIGN = { portrait: [412, 915], landscape: [915, 412] };
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
function orientNow() { return innerWidth >= innerHeight ? 'landscape' : 'portrait'; }
function rectsOverlap(a, b, pad = 6) {
  return a.left < b.right + pad && a.right > b.left - pad && a.top < b.bottom + pad && a.bottom > b.top - pad;
}
function placeSimHint(line, near) {
  if (!line || line.hidden || !near) return;
  const w = line.offsetWidth || 280, h = line.offsetHeight || 40;
  const r = near.getBoundingClientRect();
  const blockers = [$('#joy'), ...$$('.jd'), $$('.jp')[0], $('#keypad'), $('#tm'), $('#cyd1'), $('#cyd2'), $('#cyd1 .plate'), $('#cyd2 .plate'), ...$$('.port'), ...$$('.knob .face')].filter(Boolean).map((el) => el.getBoundingClientRect());
  const land = orientNow() === 'landscape';
  // Landscape: prefer left or above the target so the line does not sit on the D-pad under ARM.
  const raw = land
    ? [
      { left: r.left - w / 2 - 10, top: r.top + (r.height - h) / 2 },
      { left: r.left + r.width / 2, top: r.top - h - 8 },
      { left: r.right + w / 2 + 10, top: r.top + (r.height - h) / 2 },
      { left: innerWidth / 2, top: 8 },
      { left: innerWidth / 2, top: innerHeight - h - 8 },
      { left: r.left + r.width / 2, top: r.bottom + 8 },
    ]
    : [
      { left: r.left + r.width / 2, top: r.bottom + 8 },
      { left: r.left + r.width / 2, top: r.top - h - 8 },
      { left: r.left - w / 2 - 10, top: r.top + (r.height - h) / 2 },
      { left: r.right + w / 2 + 10, top: r.top + (r.height - h) / 2 },
      { left: innerWidth / 2, top: innerHeight - h - 8 },
    ];
  let chosen = raw[raw.length - 1];
  for (const c of raw) {
    c.left = Math.min(innerWidth - 8 - w / 2, Math.max(8 + w / 2, c.left));
    c.top = Math.min(innerHeight - 8 - h, Math.max(8, c.top));
    const box = { left: c.left - w / 2, right: c.left + w / 2, top: c.top, bottom: c.top + h };
    if (blockers.every((b) => !rectsOverlap(box, b))) { chosen = c; break; }
  }
  line.style.left = `${chosen.left}px`; line.style.top = `${chosen.top}px`;
  const h2 = line.offsetHeight || h;
  const top2 = Math.min(innerHeight - 8 - h2, Math.max(8, chosen.top));
  if (top2 !== chosen.top) line.style.top = `${top2}px`;
}
function pointToArm() {
  if (S.arm) return;
  armHint = true;
  $('#arm')?.classList.add('pulse-arm');
  const line = $('#armHint');
  if (line) { line.hidden = false; line.textContent = t('armHint') || 'Lift the blue cover, then flip ARM.'; }   // state only: one visible line, the caption (#live)
  const lv = $('#live'); if (lv) { showVoiceLine(line?.textContent || ''); lv.classList.remove('nudge'); void lv.offsetWidth; lv.classList.add('nudge'); }
}
function clearArmHint() {
  armHint = false;
  $('#arm')?.classList.remove('pulse-arm');
  const line = $('#armHint'); if (line) line.hidden = true;
}
function placeArmHint() {
  const line = $('#armHint'), arm = $('#arm'); if (!line || line.hidden || !arm) return;
  const cap = parseFloat(document.documentElement.dataset.captionGutter || '0') || 0;
  const fit = $('#fit')?.getBoundingClientRect();
  const live = $('#live');
  // Keep the balloon off the case (and off the ports / CYD 1) when a caption gutter exists.
  if (cap > 0 && fit) {
    const h = line.offsetHeight || 40;
    const liveBox = live && !live.hidden ? live.getBoundingClientRect() : null;
    let top = Math.round(fit.bottom + 8);
    if (liveBox && liveBox.bottom + 4 + h <= innerHeight - 4) top = Math.round(liveBox.bottom + 4);
    else if (liveBox) top = Math.max(8, Math.round(liveBox.top));
    top = Math.min(innerHeight - 8 - h, Math.max(8, top));
    line.style.left = `${Math.round(innerWidth / 2)}px`;
    line.style.top = `${top}px`;
    const h2 = line.offsetHeight || h;
    const top2 = Math.min(innerHeight - 8 - h2, Math.max(8, top));
    if (top2 !== top) line.style.top = `${top2}px`;
    return;
  }
  placeSimHint(line, arm);
}
let sawFinePtr = false;
try { sawFinePtr = matchMedia('(pointer: fine)').matches || matchMedia('(hover: hover)').matches; } catch { /* headless */ }
function isFinePointer() {
  try { if (matchMedia('(pointer: fine)').matches || matchMedia('(hover: hover)').matches) return true; } catch { /* headless */ }
  return sawFinePtr;
}
function updateHoldHint(v) {
  const line = $('#holdHint'); if (!line) return;
  const show = isFinePointer() && v.game === 'j10' && (S.stage === 'play' || S.stage === 'intro' || !S.stage) && S.g?.step === 1 && !S.g?.holding && !pupilLatch;
  if (!show) { if (!line.hidden) line.hidden = true; return; }
  line.hidden = false;
  line.textContent = t('holdHint') || 'Click the eye to hold it, then pull TRANSMIT.';
  placeSimHint(line, $('#cyd2') || $('#pupilHit'));
}
// CYD 2 touch targets (hint bulb, pupil, J9 digits). Written only when the screen mode / flags change or after fitStage (scale, resize):
// before 0.9.4 this ran every frame: E.view() again, a glass rect read and 4 style writes on 12 elements (~1,700 accesses/s).
let hitsKey = '', hitsGen = 0;
function layoutHits(v) {
  v = v || E.view(S, performance.now());
  const key = `${hitsGen}|${scrollX}|${scrollY}|${!!v.cyd2.hint}|${v.cyd2.mode}|${!!v.cyd2.pupil}`;
  if (key === hitsKey) return;
  const glass = $('#cyd2 .glass') || $('#scr2'); if (!glass) return;
  hitsKey = key;
  const r = glass.getBoundingClientRect();
  const sx = r.width / 320, sy = r.height / 240;
  const place = (el, x, y, w, h, on, cell) => {
    if (!el) return;
    const W = cell ? w * sx : Math.max(44, w * sx), H = Math.max(44, h * sy);   // cell: side-by-side targets (J9 digits) keep their own width so neighbours never overlap
    el.style.left = `${r.left + x * sx + (w * sx - W) / 2}px`;
    el.style.top = `${r.top + y * sy + (h * sy - H) / 2}px`;
    el.style.width = `${W}px`; el.style.height = `${H}px`;
    el.classList.toggle('off', !on); el.classList.toggle('on', !!on);
  };
  const [hx, hy, hw, hh] = E.C.HINT_RECT;
  place($('#hintHit'), hx, hy, hw, hh, !!v.cyd2.hint);
  const pup = E.C.PUPIL2;
  place($('#pupilHit'), pup.x - pup.r, pup.y - pup.r, pup.r * 2, pup.r * 2, v.cyd2.mode === 'eye2' && !!v.cyd2.pupil);
  $$('#digitHits .hit').forEach((el, i) => { const d = E.C.J9_DIGIT_RECTS[i]; place(el, d[0], d[1], d[2], d[3], v.cyd2.mode === 'digits', true); });
}
const CHROME_GUTTER = 55; // 45 px button + 8 px gap + 2 px slack, reserved so chrome never sits on #case
const CAPTION_GUTTER = 80; // spoken line + step, reserved under #fit so they never cover the case
const CAPTION_LAND = 48;   // landscape: step id and spoken line share one row

function floorY() {
  const safeB = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom')) || 0;
  return innerHeight - 12 - safeB;
}
function placeChrome() {
  const chrome = document.querySelector('.chrome'), fit = $('#fit');
  if (!chrome || !fit) return;
  const fb = fit.getBoundingClientRect();
  const gutter = parseFloat(document.documentElement.dataset.chromeGutter || '0') || 0;
  chrome.style.right = 'auto';
  if (gutter > 0 && fb.right + 8 + 45 <= innerWidth) {
    chrome.style.flexDirection = 'column'; chrome.dataset.dir = 'column';
    chrome.style.left = `${Math.round(fb.right + 8)}px`;
    chrome.style.top = `${Math.max(8, Math.round(fb.top))}px`;
  } else {
    chrome.style.flexDirection = 'row'; chrome.dataset.dir = 'row';
    const w = chrome.offsetWidth || 204;
    chrome.style.left = `${Math.max(8, Math.round(innerWidth - w - 8))}px`;
    chrome.style.top = `${Math.max(4, Math.round(fb.top) - 2)}px`;
  }
  const live = $('#live'), step = $('#stepId');
  const left = Math.max(8, Math.round(fb.left));
  const width = Math.max(160, Math.round(Math.min(fb.width, innerWidth - left - 8)));
  let top = Math.round(fb.bottom + 4);
  const liveH = live && !live.hidden ? (live.offsetHeight || 36) : 20;
  const stepH = step && !step.hidden ? (step.offsetHeight || 16) : 16;
  const floor = floorY();
  if (top + stepH + 2 + liveH > floor) top = Math.max(8, floor - liveH - stepH - 2);
  if (document.documentElement.dataset.orient === 'landscape') {
    // one column of the step id, then the spoken line (step may wrap to two lines in FR)
    const sw = Math.max(80, Math.round((step && !step.hidden ? step.offsetWidth : 92) + 8));
    const rowTop = Math.min(floor - Math.max(liveH, stepH), Math.round(fb.bottom + 3));
    if (step) { step.style.left = `${left}px`; step.style.bottom = 'auto'; step.style.top = `${rowTop + 8}px`; }
    if (live) { live.style.left = `${left + sw}px`; live.style.right = 'auto'; live.style.bottom = 'auto'; live.style.top = `${rowTop}px`; live.style.width = `${Math.max(120, width - sw)}px`; live.style.maxWidth = `${Math.max(120, width - sw)}px`; }
    return;
  }
  if (Number(document.documentElement.dataset.captionGutter || 0) === 0) {
    // No gutter under the case: use the empty corner of the base (below CYD 2, left of the d-pad) so the line never sits on a control.
    const c2 = $('#cyd2')?.getBoundingClientRect(), base = document.querySelector('.base')?.getBoundingClientRect(), kp = $('#keypad')?.getBoundingClientRect();
    if (c2 && base && kp) {
      const l = Math.round(c2.left), w = Math.max(100, Math.round(Math.min(kp.left - c2.left - 6, 190)));
      const t0 = Math.round(c2.bottom + 10), room = Math.round(base.bottom - 10 - t0 - stepH - 2);
      if (step) { step.style.left = `${l}px`; step.style.bottom = 'auto'; step.style.top = `${t0}px`; }
      if (live) { live.style.left = `${l}px`; live.style.right = 'auto'; live.style.bottom = 'auto'; live.style.top = `${t0 + stepH + 2}px`; live.style.width = `${w}px`; live.style.maxWidth = `${w}px`; live.style.maxHeight = `${Math.max(60, room)}px`; }
      return;
    }
  }
  if (live) live.style.maxHeight = '';
  if (step) { step.style.left = `${left}px`; step.style.bottom = 'auto'; step.style.top = `${top}px`; }
  if (live) {
    live.style.left = `${left}px`; live.style.right = 'auto'; live.style.bottom = 'auto';
    live.style.top = `${top + stepH + 2}px`; live.style.width = `${width}px`; live.style.maxWidth = `${width}px`;
  }
}

// Landscape phones: grow each control's invisible hit zone (its ::after) towards 44 CSS px, never past half the gap to a neighbour
// control, so visuals keep their approved size and place. Run once per fit (resize / rotation), not per frame. Portrait: CSS default (--hit-pad).
const LAND_HIT = '#stage .port, #stage .jack:not(.full), #stage .lv-bat, #stage .lv-cover, #stage .lock, #stage .keypad button, #stage .jd, #stage .jp, #stage .knob .kb';
const LAND_FIXED = '#stage .jack.full, #stage .knob .face, #stage .hatch, #stage .tm, #cyd1, #cyd2, .chrome button';   // touch targets that do not grow: their whole gap is free
const HIT_SIDES = ['--hl', '--hr', '--ht', '--hb'];
function clipOf(el) {
  let l = 0, t = 0, r = innerWidth, b = innerHeight;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const cs = getComputedStyle(p); if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
    const q = p.getBoundingClientRect(); l = Math.max(l, q.left); t = Math.max(t, q.top); r = Math.min(r, q.right); b = Math.min(b, q.bottom);
  }
  return { left: l, top: t, right: r, bottom: b };
}
function landHits(orient, s) {
  const els = [...document.querySelectorAll(LAND_HIT)];
  if (orient !== 'landscape') { for (const el of els) for (const k of HIT_SIDES) el.style.removeProperty(k); return; }
  const grows = new Set(els);
  const near = [...document.querySelectorAll(`${LAND_HIT}, ${LAND_FIXED}`)].map((el) => ({ el, r: el.getBoundingClientRect(), share: grows.has(el) ? 0.5 : 1 })).filter((o) => o.r.width > 1 && o.r.height > 1);
  const pad = Math.max(0, parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hit-pad')) || 0) * s;   // today's pad, CSS px
  const WANT = 45;
  for (const el of els) {
    const b = el.getBoundingClientRect(); if (b.width < 1 || b.height < 1) continue;
    const g = { l: Infinity, r: Infinity, t: Infinity, b: Infinity };
    for (const o of near) {
      if (o.el === el || o.el.contains(el) || el.contains(o.el)) continue;
      const q = o.r, ovx = q.left < b.right && q.right > b.left, ovy = q.top < b.bottom && q.bottom > b.top;
      if (ovx && ovy) continue;                                                                                   // stacked (cover over bat): not a neighbour
      // a fixed neighbour leaves the whole gap; a growing one leaves half of it, and never its own pad zone
      const room = (gp) => Math.max(0, (o.share === 1 ? gp : Math.min(gp / 2, gp - (o.el.matches('.kb') ? 0 : pad))) - 1);
      if (ovy) { if (q.right <= b.left) g.l = Math.min(g.l, room(b.left - q.right)); else g.r = Math.min(g.r, room(q.left - b.right)); }
      if (ovx) { if (q.bottom <= b.top) g.t = Math.min(g.t, room(b.top - q.bottom)); else g.b = Math.min(g.b, room(q.top - b.bottom)); }
    }
    const c = clipOf(el);                                                                                         // the lid / base panels clip their children
    g.l = Math.min(g.l, b.left - c.left); g.r = Math.min(g.r, c.right - b.right); g.t = Math.min(g.t, b.top - c.top); g.b = Math.min(g.b, c.bottom - b.bottom);
    const floor = el.matches('.kb') ? 0 : pad;                                                                   // chevrons had no pad before 0.9.4
    const axis = (size, lo, hi) => {                                                                             // share the missing px, give the rest to the free side
      const need = Math.max(0, WANT - size) / 2;
      let a = Math.min(lo, need), c = Math.min(hi, need);
      a = Math.min(lo, a + (need - c)); c = Math.min(hi, c + (need - a));
      return [Math.max(floor, a), Math.max(floor, c)];                                                                // never below today's pad (no control loses ground)
    };
    const [l, r] = axis(b.width, g.l, g.r), [t, bt] = axis(b.height, g.t, g.b);
    [l, r, t, bt].forEach((px, i) => el.style.setProperty(HIT_SIDES[i], `${(px / s).toFixed(2)}px`));   // ::after lives in design px (stage is scaled)
  }
}

function fitStage() {
  if (fitLock) return; const stage = $('#stage'), fit = $('#fit'); if (!stage || !fit) return;
  const orient = orientNow();
  let [dw] = DESIGN[orient];
  const html = document.documentElement, cs = $('#case');
  if (html.dataset.orient !== orient) html.dataset.orient = orient;
  stage.style.height = 'auto';
  // Real hit size H (design px) = 44.4 CSS px / scale. Knob stack, keypad pitch and d-pad cells are built from H, so the case grows
  // when the scale shrinks; the scale is then re-solved from the measured case height (fixed point in a few passes).
  let pdw = DESIGN.portrait[0];   // portrait design width: grows when the case is height-bound so the spare screen width is used
  const HMIN = 33, hmax = () => (orient === 'landscape' ? (html.dataset.land === 'wide' ? 72 : 56) : 64 + Math.max(0, pdw - 412) / 4), TARGET = 45.4;   // capped so CYD 2 keeps >= ~120 design px next to the keypad (portrait) and the case stays readable (landscape)
  const setHit = (H) => {
    const st = html.style;
    st.setProperty('--H', `${H.toFixed(2)}px`); st.setProperty('--P', `${Math.max(45, H).toFixed(2)}px`); st.setProperty('--Hf', `${Math.max(48, H).toFixed(2)}px`);
    st.setProperty('--hit-pad', `${(Math.max(0, H - 45) / 2).toFixed(3)}px`);
    // landscape: lid column (5 jacks) and keypad (4 columns) widen with the hit size; portrait width is fixed
    const P = Math.max(45, H), lidW = Math.max(248, 5 * P + 26);
    // 0.9.4 wide landscape (data-land=wide): lid | knobs+levers | keypad+CYD 2 | d-pad. Width = padding + lid + 5 knob tracks + keypad + d-pad (see case09.css)
    dw = orient === 'landscape' ? (html.dataset.land === 'wide' ? lidW + 5 * H + 7 * P + 98 : 915 - 248 + lidW + 5 * (P - 45)) : pdw;
    st.setProperty('--design-w', `${dw.toFixed(1)}px`);
    st.setProperty('--lidw', `${lidW.toFixed(1)}px`); st.setProperty('--cw', `${dw.toFixed(1)}px`);
    stage.style.width = `${dw}px`;
  };
  const solve = (gutter, caption) => {
    const ah = innerHeight - 2 - caption;
    pdw = DESIGN.portrait[0];
    let s = (innerWidth - 2 - gutter) / DESIGN[orient][0], dh = 0, sw = s;
    for (let i = 0; i < 10; i++) {
      setHit(Math.min(hmax(), Math.max(HMIN, TARGET / s)));
      sw = (innerWidth - 2 - gutter) / dw;
      dh = cs.offsetHeight || 1;
      const s2 = Math.min(sw, ah / dh);
      if (orient === 'portrait') pdw = Math.min(620, Math.max(DESIGN.portrait[0], (innerWidth - 2 - gutter) / s2));
      const done = Math.abs(s2 - s) < 0.002; s = s2; if (done) break;
    }
    setHit(Math.min(hmax(), Math.max(HMIN, TARGET / s))); dh = cs.offsetHeight || dh; sw = (innerWidth - 2 - gutter) / dw;
    s = Math.min(sw, ah / dh);
    return { s, dh, H: Math.min(hmax(), Math.max(HMIN, TARGET / s)) };
  };
  // Landscape: keep the original layout whenever it already gives 44 CSS px hit boxes (desktop, tablets). On a phone it cannot (3 stacked
  // knob boxes + a 4-row keypad need more than the screen height), so try the wide layout; if neither reaches 44, keep the original.
  const HIT_OK = 44.2;
  const solveLand = (gutter, caption) => {
    if (orient !== 'landscape') { html.dataset.land = ''; return solve(gutter, caption); }
    html.dataset.land = '';
    const a = solve(gutter, caption);
    if (a.H * a.s >= HIT_OK) return a;
    html.dataset.land = '';
    if (gutter > 0) {   // the wide case with the chrome column dropped would put the buttons over the keypad / d-pad: never
      html.dataset.land = 'wide';
      const w = solve(gutter, caption);
      if (w.H * w.s >= HIT_OK) return w;
      html.dataset.land = '';
    }
    return solve(gutter, caption);
  };
  // Prefer the chrome + caption gutters so buttons and the spoken line never sit on the case; drop them only when the case would get tiny.
  // Drop a gutter only when it buys a clearly bigger case (>= 5 %); otherwise the chrome / caption stay off the case.
  let gutter = CHROME_GUTTER, caption = orient === 'landscape' ? CAPTION_LAND : CAPTION_GUTTER, r = solveLand(gutter, caption);
  if (r.s < 0.62 && !(orient === 'landscape' && r.H * r.s >= HIT_OK)) {   // a landscape result that already gives 44 px is never traded for a bigger case
    const noCap = orient === 'landscape' ? r : solveLand(gutter, 0);
    if (noCap.s > r.s * 1.05) { caption = 0; r = noCap; }
    const noGut = solveLand(0, caption);
    if (noGut.s > r.s * 1.05) { gutter = 0; r = noGut; }
    else if (caption === 0 || gutter === CHROME_GUTTER) r = solveLand(gutter, caption);
  }
  let { s, dh } = r;
  if (!isFinite(s) || s <= 0) s = 1;
  if (s > 0.995 && s < 1.005) s = 1;
  html.style.setProperty('--chrome-gutter', `${gutter}px`);
  html.dataset.chromeGutter = String(gutter);
  html.dataset.captionGutter = String(caption);
  if (fitScale === s && lastDh === dh && lastDw === dw && html.dataset.orient === orient) { hitsGen++; layoutHits(); placeArmHint(); placeChrome(); return; }
  fitLock = true;
  lastDh = dh; lastDw = dw;
  stage.style.height = `${dh}px`;
  stage.style.width = `${dw}px`;
  fit.style.width = `${Math.ceil(dw * s)}px`;
  fit.style.height = `${Math.ceil(dh * s)}px`;
  stage.style.transformOrigin = '0 0';
  stage.style.transform = s === 1 ? 'none' : `scale(${s})`;
  fitScale = s;
  html.style.setProperty('--fit-s', String(s));
  html.dataset.fit = s.toFixed(3);
  wiresDirty = true;
  hitsGen++; layoutHits();
  placeArmHint();
  placeChrome();
  landHits(orient, s);
  requestAnimationFrame(() => { fitLock = false; placeChrome(); });
}

// ---------------- effects + loop ----------------
function onEffect(f) {
  switch (f.t) {
    case 'say': voice.say(f.id, f.vars, f.file); break;
    case 'stopVoice': voice.stop(); break;
    case 'tone': audio.tone(f.k); break;
    case 'note': audio.note(f.n); eye1?.pulse(); break;
    case 'pulse': eye1?.pulse(); break;
    case 'vibe': try { navigator.vibrate?.(f.ms); } catch { /* none */ } $('#case').classList.remove('vibe'); void $('#case').offsetWidth; $('#case').classList.add('vibe'); break;
    case 'hatch': if (f.act === 'wiggle') { audio.sfx('hatch_open'); const el = $(`#hatch${f.h}`); el.classList.remove('wiggle'); void el.offsetWidth; el.classList.add('wiggle'); setTimeout(() => el.classList.remove('wiggle'), 600); } break;
    default: break;
  }
}
// ---------------- music director + clock ticks (sim-side only; reads the engine view, sends nothing) ----------------
// Briefing/menu until ARM; act 1 = J1-J4, act 2 = J5-J7, act 3 = fake call + J8-J10 (also the last 60 s); stings on win / lose.
const ACT1 = new Set(['j1', 'j2', 'j3', 'j4']), ACT2 = new Set(['j5', 'j6', 'j7']);
let lastSecs = -1;
// ---------------- voice prefetch window (0.9.4): the current step + the next one, not all 119 files ----------------
let winKey = '', winRetryAt = 0;
function prefetchVoices(secs) {
  if (voiceModeOf() === 'tts') { winKey = 'tts'; return; }             // speech synthesis: do not download recorded voice files
  const key = `${S.phase}|${S.game}|${S.phase === 'play' && secs >= 0 && secs <= LOSE_SOON_S}`;
  if (key === winKey || performance.now() < winRetryAt) return;
  winKey = key;
  audio.voiceFiles().then((all) => {
    if (winKey !== key || !alive) return;
    if (!all.length) { winKey = ''; winRetryAt = performance.now() + 5000; return; }   // manifest failed: ask again in 5 s (files still load on demand)
    audio.prefetch(voiceWindow(all, { phase: S.phase, game: S.game, secs, dry: DRY }));
  });
}
function musicAndClock(v) {
  if (!audio.ready) return;
  const m = /^(\d+):(\d+)$/.exec(v.tm?.text || ''), secs = m ? +m[1] * 60 + +m[2] : -1;
  let key = 'm1';
  if (S.phase === 'won') key = 'm5';
  else if (S.phase === 'lost') key = 'm6';
  else if (S.phase === 'play') {
    const g = S.game;
    if (secs >= 0 && secs <= 60 && g !== 'cal') key = 'm4';
    else if (ACT1.has(g)) key = 'm2';
    else if (ACT2.has(g)) key = 'm3';
    else if (g && g !== 'cal') key = 'm4';
  }
  audio.setMusic(key);
  prefetchVoices(secs);
  if (S.phase === 'play' && secs !== lastSecs) {
    lastSecs = secs;
    if (secs > 0 && secs <= 10) audio.sfx('alarm_last10');
    else if (secs > 10 && secs <= 60) audio.sfx('clock_tick', 0.5);
  }
}
function frame() {
  if (!alive) return;
  const now = performance.now();
  engine.tick(now);
  for (const f of engine.drain()) onEffect(f);
  const v = E.view(S, now);
  if (eye1) { eye1.setMood(v.cyd1.mood || 'idle'); eye1.lookAt(v.cyd1.look?.x || 0, v.cyd1.look?.y || 0); const vc = voice.cur; eye1.setVoice(vc && vc.who === 'entity' && v.cyd1.mode === 'eye' ? 0.35 + 0.3 * Math.abs(Math.sin((now - vc.t0) / 90)) : 0); }
  if (eye2) eye2.setMood(v.game === 'call' || v.cyd2.holding ? 'angry' : 'watching');
  drawScreen1(v, now); drawScreen2(v, now); renderDom(v, now); layoutHits(v);
  musicAndClock(v);
  if (alive) frameRaf = requestAnimationFrame(frame);
}

async function main() {
  const load = async (l) => { try { return await (await fetch(`strings/v09-${l}.json?v=0.9.5`)).json(); } catch { return {}; } };
  const [en, fr] = await Promise.all([load('en'), load('fr')]);
  STRS = { en, fr }; STR = STRS[LANG]?.sim ? STRS[LANG] : STRS.en;
  voice.refresh();
  try { await document.fonts.load(FONT(60)); } catch { /* fallback font */ }
  build();
  manual = createManual({ order: E.ORDER, state: S, str, getLang: () => LANG, setLang, voiceMode: voiceModeOf, setVoiceMode });
  if (LANG !== 'fr') applyStatic();
  if (!S.arm) showVoiceLine(t('armHint') || 'Lift the blue cover, then flip ARM.');
  eye1 = createEye($('#eye1'), { config: eyeCfg, reducedMotion: reduced, fpsCap: 30 }); eye1.start();
  eye2 = createEye($('#eye2'), { config: eye2Cfg, reducedMotion: reduced, fpsCap: 24 }); eye2.start();
  const refit = () => { fitStage(); };
  addEventListener('resize', refit);
  addEventListener('orientationchange', refit);
  fitStage();
  if (DEBUG) window.__case09 = { E, engine, S, SEED, view: () => E.view(S, performance.now()), send: (type, extra) => send(type, extra), voice, audio, fitScale: () => fitScale, armHint: () => armHint, shutdown };
  addEventListener('pagehide', shutdown);
  frameRaf = requestAnimationFrame(() => { fitStage(); frame(); });
}
function shutdown() {
  if (!alive) return;
  alive = false;
  cancelAnimationFrame(frameRaf); frameRaf = 0;
  try { eye1?.stop(); } catch { /* unloading */ }
  try { eye2?.stop(); } catch { /* unloading */ }
  try { voice.stop(); } catch { /* unloading */ }
  try { audio.shutdown(); } catch { /* unloading */ }
}
main();
