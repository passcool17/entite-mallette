// Entité v0.9 sim audio: samples (SFX, music, voices) over the old synth tones.
// Samples load lazily after the first user gesture (voices that open the game are warmed at idle); anything missing falls back
// to the synth tones / browser TTS, so a failed fetch or decode never stalls the game. The engine is not involved: this only
// plays what the sim asks for (parity unchanged).
// 0.9.4: voices load as a window (the sim asks for the current + next step, see prefetch()); a failed fetch is retried with
// backoff and never cached. Music decodes in its own 32 kHz AudioContext (stereo kept; the MP3s hold nothing above ~14 kHz),
// so a decoded loop needs 2/3 of the memory of a 48 kHz one. ?musicrate=main (option musicRate 0) puts music back on the main context.
import { voiceGainFor } from './voice-gain.js?v=0.9.5';
export const SFX_NAMES = ['alarm_last10', 'bump', 'clock_tick', 'cover_flip', 'encoder_click', 'encoder_press', 'eye_glitch', 'fail_buzz', 'fake_call_ring', 'hatch_open',
  'hold', 'jack_plug', 'jack_unplug', 'key_turn', 'keypad_press', 'keys_cross', 'lever_arm', 'lever_transmit', 'shatter', 'sonar_do', 'sonar_la', 'sonar_mi', 'sonar_re',
  'sonar_sol', 'step', 'tone_ok', 'tone_win', 'wire_cut'];
const TONE_SFX = { ok: 'tone_ok', ko: 'fail_buzz', win: 'tone_win', bump: 'bump', step: 'step', key: 'keypad_press', cut: 'wire_cut', cross: 'keys_cross', shatter: 'shatter', hold: 'hold' };
const NOTE_SFX = ['sonar_do', 'sonar_re', 'sonar_mi', 'sonar_sol', 'sonar_la'];                 // C5 files (Pascal: "Sonar en C5"); engine NOTES_HZ stays C4
const SYNTH_FOR = { ...Object.fromEntries(Object.entries(TONE_SFX).map(([k, v]) => [v, k])), cover_flip: 'key', jack_plug: 'key', lever_arm: 'key', lever_transmit: 'key', encoder_click: 'step', encoder_press: 'key', key_turn: 'key', jack_unplug: 'step' };
export const MUSIC_FILES = { m1: 'm1-briefing-menu', m2: 'm2-acte1', m3: 'm3-acte2', m4: 'm4-acte3-countdown', m5: 'm5-sting-win', m6: 'm6-sting-lose' };
const MUSIC_NEXT = { m1: ['m2'], m2: ['m3'], m3: ['m4', 'm5', 'm6'], m4: ['m5', 'm6'] };
const STING = new Set(['m5', 'm6']);
const LEVEL = { master: 0.7, music: 0.5, sting: 0.8, sfx: 0.8, voice: 1 };
const DUCK = { music: 0.12, sting: 0.35 };                                                         // under a voice
const WARM = ['v/brief.mp3', 'v/armCue.mp3', 'v/arm.mp3', 'v/calib.mp3'];
const SFX_FIRST = ['keypad_press', 'encoder_click', 'encoder_press', 'cover_flip', 'lever_arm', 'step', 'tone_ok', 'fail_buzz', 'bump', 'jack_plug', 'hatch_open'];   // what the first taps use
const RETRY_MS = [600, 2000];                                                                        // fetch tries: now, +0.6 s, +2 s; then given up until asked again
const MUSIC_NEXT_DELAY_MS = 8000;                                                                    // next section's music: fetched (not decoded) once the current one plays
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Apple WebKit: a second AudioContext at a non-hardware rate has a history of crackle; keep music on the main context there (untested on iOS).
const isAppleWebKit = () => typeof navigator !== 'undefined' && /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent);

export function createAudio({ muted: muted0 = false, assets = true, musicRate = 32000, base = new URL('../../audio/', import.meta.url).href } = {}) {
  let ac = null, mc = null, master = null, mMaster = null, busMusic = null, busSting = null, busSfx = null, busVoice = null;
  let muted = !!muted0, dead = false, duckT = 0, vSrc = null, vTok = 0, mTok = 0, curKey = null, curSrc = null, curGain = null, wantKey = null, nextT = 0;
  const resumeP = new Map();                                                                         // one in-flight resume() per context
  const stats = { ctx: 'none', musicCtx: 'none', musicRate: 0, sfxLoaded: 0, sfxPlayed: 0, sfxFallback: 0, voiceFile: 0, voiceMiss: 0, musicKey: null, musicStarts: 0, musicErr: 0,
    ducked: false, files: [], sfxLast: [], voiceGain: 1, fetchTry: 0, fetchFail: 0, fetchGaveUp: 0, fetched: [], window: [] };
  const sfxBuf = new Map(), lastAt = new Map(), raw = new Map(), decoded = new Map();
  const missing = new Set();                                                                         // 404 for this visit: optional variants that do not exist are not asked again by later windows
  let voiceDir = 'v/';                                                                               // 'v/' = English; '../audio-fr/v/' = French recordings
  const mapVoice = (rel) => (rel.startsWith('v/') ? voiceDir + rel.slice(2) : rel);
  const setVoiceDir = (dir) => { voiceDir = dir.endsWith('/') ? dir : `${dir}/`; };

  // Fetch with retry. A failure is never kept: the next ask (playVoice, a new prefetch window) fetches again.
  // 404 = the file does not exist (an optional variant): not retried.
  const fetchRaw = (rel) => {
    rel = mapVoice(rel);
    if (!assets || dead || missing.has(rel)) return Promise.resolve(null);
    let p = raw.get(rel);
    if (!p) {
      p = (async () => {
        for (let i = 0; i <= RETRY_MS.length; i++) {
          if (i) await sleep(RETRY_MS[i - 1]);
          if (dead) return null;
          stats.fetchTry++;
          try {
            const r = await fetch(base + rel);
            if (r.ok) { const ab = await r.arrayBuffer(); stats.fetched.push(rel); return ab; }
            stats.fetchFail++; if (r.status === 404) { missing.add(rel); stats.missing = missing.size; break; }
          } catch { stats.fetchFail++; }
        }
        return null;
      })();
      raw.set(rel, p);
      p.then((ab) => { if (!ab && raw.get(rel) === p) { raw.delete(rel); stats.fetchGaveUp++; } });
    }
    return p;
  };
  const getBuf = (rel, keep, ctx0) => {                                                               // ctx0: the music context for music
    const ctx = ctx0 || ac;
    if (!ctx) return Promise.resolve(null);
    let p = keep ? decoded.get(rel) : null;
    if (!p) {
      p = fetchRaw(rel).then((ab) => (ab ? new Promise((res) => {
        try { const r = ctx.decodeAudioData(ab.slice(0), res, () => res(null)); r?.then?.(res, () => res(null)); } catch { res(null); }
      }) : null));
      if (keep) decoded.set(rel, p);
    }
    return p;
  };

  // ---- synth fallback (the original v0.9 tones) ----
  const osc = (type, f, t0, dur, gain, f1) => {
    if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.connect(g); g.connect(busSfx); o.start(t0); o.stop(t0 + dur + 0.05);
  };
  const noise = (t0, dur, gain, hp = 1000) => {
    if (!ac) return; const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'highpass'; f.frequency.value = hp; g.gain.value = gain; s.buffer = b; s.connect(f); f.connect(g); g.connect(busSfx); s.start(t0);
  };
  const TONES = {
    ok: (n) => { osc('sine', 660, n, 0.12, 0.25); osc('sine', 990, n + 0.1, 0.18, 0.25); },
    ko: (n) => osc('square', 110, n, 0.32, 0.18, 80),
    win: (n) => [523, 659, 784, 1047].forEach((f, i) => osc('triangle', f, n + i * 0.09, 0.35, 0.2)),
    bump: (n) => osc('sine', 90, n, 0.12, 0.35, 60),
    step: (n) => osc('sine', 1400, n, 0.03, 0.08),
    key: (n) => osc('square', 1800, n, 0.025, 0.05),
    cut: (n) => noise(n, 0.12, 0.35, 2500),
    cross: (n) => [392, 494, 587].forEach((f) => osc('sawtooth', f, n, 0.5, 0.07)),
    shatter: (n) => { noise(n, 0.35, 0.5, 3000); osc('sine', 2200, n, 0.2, 0.08, 900); },
    hold: (n) => osc('sine', 70, n, 0.6, 0.2),
  };
  const HZ = [261.63, 293.66, 329.63, 392.0, 440.0];

  const playBuf = (buf, bus, gain = 1, loop = false) => {
    const s = ac.createBufferSource(); s.buffer = buf; s.loop = loop;
    if (gain !== 1) { const g = ac.createGain(); g.gain.value = gain; s.connect(g); g.connect(bus); } else s.connect(bus);
    s.start(ac.currentTime + 0.005); return s;
  };

  const chain = (ctx, out) => {                                                                      // master gain -> safety limiter -> speakers
    const m = ctx.createGain(); m.gain.value = muted ? 0 : LEVEL.master;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.003; lim.release.value = 0.12;
    m.connect(lim); lim.connect(out); return m;
  };
  function build() {
    master = chain(ac, ac.destination);
    const AC = window.AudioContext || window.webkitAudioContext;
    mc = null;
    if (musicRate > 0 && musicRate !== ac.sampleRate && !isAppleWebKit()) {
      try { mc = new AC({ sampleRate: musicRate, latencyHint: 'playback' }); } catch { mc = null; }
      if (mc && mc.sampleRate !== musicRate) { try { mc.close(); } catch { /* none */ } mc = null; }
    }
    if (mc) { mMaster = chain(mc, mc.destination); watch(mc); } else { mc = ac; mMaster = master; }
    stats.musicRate = mc.sampleRate;
    const bus = (ctx, out, v) => { const g = ctx.createGain(); g.gain.value = v; g.connect(out); return g; };
    busMusic = bus(mc, mMaster, LEVEL.music); busSting = bus(mc, mMaster, LEVEL.sting); busSfx = bus(ac, master, LEVEL.sfx); busVoice = bus(ac, master, LEVEL.voice);
  }
  // SFX: tiny (28 files, ~0.2 MB), decoded 4 at a time, the first-tap sounds first.
  async function loadSfx() {
    const list = [...SFX_FIRST, ...SFX_NAMES.filter((n) => !SFX_FIRST.includes(n))];
    let i = 0;
    const worker = async () => { while (!dead && i < list.length) { const n = list[i++]; const b = await getBuf(`sfx/${n}.mp3`, false); if (b && !dead) { sfxBuf.set(n, b); stats.sfxLoaded++; } } };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }
  function onFirstUnlock() {
    loadSfx();
    if (wantKey) setMusic(wantKey);
    pumpWindow();
    if (mc !== ac) setTimeout(checkMusicCtx, 2500);
  }
  // If the browser keeps the 32 kHz music context suspended while the main one runs, music would stay silent: move it back to the main context.
  function checkMusicCtx() {
    if (dead || !ac || mc === ac || ac.state !== 'running' || mc.state === 'running') return;
    stats.musicFallback = mc.state;
    try { curSrc?.stop(); } catch { /* none */ }
    try { const p = mc.close(); p?.catch?.(() => {}); } catch { /* none */ }
    mc = ac; mMaster = master; stats.musicRate = ac.sampleRate; stats.musicCtx = ac.state;
    busMusic = ac.createGain(); busMusic.gain.value = LEVEL.music; busMusic.connect(master);
    busSting = ac.createGain(); busSting.gain.value = LEVEL.sting; busSting.connect(master);
    curSrc = null; curGain = null; curKey = null; mTok++;
    if (wantKey) setMusic(wantKey);
  }

  // ---- prefetch window: the sim names the files for the current + next step; 2 fetches at a time, paused while hidden ----
  let want = [], pumping = 0, manifestP = null;
  function prefetch(list) {
    stats.window = list.slice();
    want = list.filter((f) => !raw.has(f));
    pumpWindow();
  }
  function pumpWindow() {
    if (!ac || dead || !assets) return;
    const worker = async () => {
      pumping++;
      try {
        while (!dead && want.length) {
          if (document.hidden) { await sleep(1000); continue; }
          const f = want.shift(); if (!raw.has(f)) await fetchRaw(f);
        }
      } finally { pumping--; }
    };
    while (pumping < 2 && want.length) worker();
  }
  const voiceFiles = () => {
    if (!manifestP) {
      manifestP = (assets && !dead ? fetch(base + 'manifest.json').then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null))
        .then((m) => { const l = (m?.voices || []).map((v) => v.file.replace(/^audio\//, '')); if (!l.length) manifestP = null; return l; });   // failed: ask again next time
    }
    return manifestP;
  };

  function watch(ctx) {
    document.addEventListener('visibilitychange', () => {
      if (dead || ctx.state === 'closed' || (ctx !== ac && ctx !== mc)) return;
      if (document.hidden) { if (ctx.state === 'running') { try { ctx.suspend().catch(() => {}); } catch { /* none */ } } } else unlock();
    });
  }
  // One in-flight resume() per context. Firefox keeps AudioContext suspended until a gesture settles; stacked resume() calls
  // rejected with InvalidStateError "Navigated away from page" / "Closed before resume completed" on Reset.
  const wake = (ctx) => {
    if (!ctx || ctx.state === 'closed' || ctx.state === 'closing') return;
    if (ctx.state === 'suspended' && !resumeP.has(ctx) && !document.hidden) {
      try { resumeP.set(ctx, ctx.resume().catch(() => {}).finally(() => { resumeP.delete(ctx); stats.ctx = ac ? ac.state : 'none'; stats.musicCtx = mc ? mc.state : 'none'; })); } catch { resumeP.delete(ctx); }
    }
  };
  const unlock = () => {
    if (dead) return;
    if (!ac) {
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); build(); }
      catch { ac = null; return; }
      watch(ac);
      onFirstUnlock();
    }
    stats.ctx = ac.state; stats.musicCtx = mc.state;
    wake(ac); if (mc !== ac) wake(mc);
  };

  function sfx(name, gain = 1) {
    if (dead || !ac) return;
    const nowMs = performance.now();
    if (nowMs - (lastAt.get(name) || 0) < 45) return;                                            // engine tone + local feel on the same press
    lastAt.set(name, nowMs);
    stats.sfxLast.push(name); if (stats.sfxLast.length > 40) stats.sfxLast.shift();
    const b = sfxBuf.get(name);
    if (b) { playBuf(b, busSfx, gain); stats.sfxPlayed++; return; }
    const fb = SYNTH_FOR[name]; if (fb) { TONES[fb](ac.currentTime + 0.01); stats.sfxFallback++; }
  }

  function setMusic(key) {
    wantKey = key;
    if (!ac || dead || !assets || key === curKey || !MUSIC_FILES[key]) return;
    curKey = key; const tok = ++mTok;
    const rel = `music/${MUSIC_FILES[key]}.mp3`;
    getBuf(rel, false, mc).then((buf) => {
      if (tok !== mTok || dead || !ac) return;
      if (!buf) { stats.musicErr++; curKey = null; return; }
      const sting = STING.has(key), t = mc.currentTime;
      const g = mc.createGain(); g.connect(sting ? busSting : busMusic);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + (sting ? 0.05 : 1.8));
      const s = mc.createBufferSource(); s.buffer = buf; s.loop = !sting; s.connect(g); s.start(t);
      if (curSrc) fadeOut(curSrc, curGain, sting ? 0.4 : 1.8);
      curSrc = s; curGain = g; stats.musicKey = key; stats.musicStarts++;
      clearTimeout(nextT);
      nextT = setTimeout(() => { if (tok === mTok && !dead) for (const nk of MUSIC_NEXT[key] || []) fetchRaw(`music/${MUSIC_FILES[nk]}.mp3`); }, MUSIC_NEXT_DELAY_MS);
    });
  }
  function fadeOut(s, g, d) {
    const t = mc.currentTime;
    try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0.0001, t + d); s.stop(t + d + 0.05); } catch { /* ended */ }
    s.onended = () => { try { g.disconnect(); } catch { /* gone */ } };
  }
  function duck(on, releaseMs = 700) {
    if (!ac || dead) return;
    clearTimeout(duckT);
    const apply = (d) => { if (!ac || !mc) return; const t = mc.currentTime; busMusic.gain.setTargetAtTime(d ? DUCK.music : LEVEL.music, t, 0.12); busSting.gain.setTargetAtTime(d ? DUCK.sting : LEVEL.sting, t, 0.12); stats.ducked = d; };
    if (on) apply(true); else duckT = setTimeout(() => apply(false), releaseMs);
  }

  // Try each candidate file in order. 'file' = playing (onEnd fires at the end), 'none' = use TTS, 'stale' = cancelled meanwhile.
  async function playVoice(rels, onEnd, timeoutMs = 1500) {
    if (dead || !ac || !assets) return { status: 'none' };
    const tok = ++vTok, until = performance.now() + timeoutMs;
    if (ac.state === 'suspended' && resumeP.has(ac)) await Promise.race([resumeP.get(ac), sleep(700)]);   // first tap: context is still resuming
    if (tok !== vTok || dead || !ac) return { status: 'stale' };
    if (ac.state !== 'running') return { status: 'none' };
    for (const rel of rels) {
      const left = Math.max(50, until - performance.now());
      const buf = await Promise.race([getBuf(rel, false), new Promise((r) => setTimeout(() => r('timeout'), left))]);
      if (tok !== vTok || dead || !ac) return { status: 'stale' };
      if (buf && buf !== 'timeout') {
        const used = mapVoice(rel);
        const g = voiceGainFor(used);
        const s = playBuf(buf, busVoice, g); vSrc = s; stats.voiceFile++; stats.voiceGain = g; stats.files.push(used); if (stats.files.length > 40) stats.files.shift();
        s.onended = () => { if (vSrc === s) { vSrc = null; onEnd(); } };
        return { status: 'file', dur: buf.duration, rel: used };
      }
      if (buf === 'timeout') break;
    }
    stats.voiceMiss++; return { status: 'none' };
  }
  function stopVoice() {
    vTok++;
    if (vSrc) { const s = vSrc; vSrc = null; s.onended = null; try { s.stop(); } catch { /* ended */ } }
  }

  return {
    unlock, sfx, setMusic, duck, playVoice, stopVoice, stats, prefetch, voiceFiles, setVoiceDir,
    get muted() { return muted; },
    get ctxState() { return ac ? ac.state : 'none'; },
    get ready() { return !!ac; },
    get gainNow() { return master ? master.gain.value : null; },
    get musicGainNow() { return mMaster ? mMaster.gain.value : null; },
    get loaded() { return [...raw.keys()]; },
    get voiceDir() { return voiceDir; },
    setMuted(m) { muted = m; for (const g of new Set([master, mMaster])) if (g) g.gain.value = m ? 0 : LEVEL.master; },
    tone(k) { if (dead || !ac) return; const n = TONE_SFX[k]; if (n) sfx(n); else TONES[k]?.(ac.currentTime + 0.01); },
    note(n) {
      if (dead || !ac) return;
      if (sfxBuf.has(NOTE_SFX[n])) { sfx(NOTE_SFX[n]); return; }
      const f = HZ[n], t0 = ac.currentTime + 0.01; osc('sine', f, t0, 0.9, 0.35); osc('sine', f * 2, t0, 0.25, 0.06); osc('sine', f, t0 + 0.28, 0.7, 0.08);
    },
    warm() { for (const f of WARM) fetchRaw(f); },
    shutdown() {
      dead = true; resumeP.clear(); clearTimeout(duckT); clearTimeout(nextT); mTok++; vTok++; want = [];
      if (!ac) return;
      for (const c of new Set([ac, mc])) { try { const p = c?.close?.(); p?.catch?.(() => {}); } catch { /* unloading */ } }
      ac = null; mc = null; master = null; mMaster = null;
    },
  };
}
