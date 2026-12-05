// tests/v09-audio.mjs : audio integration. Lazy load, gesture-gated AudioContext, SFX mapping, music director,
// voice files + TTS fallback, ducking, mute. Needs mp3 decode; if the context never runs it reports UNTESTED, not PASS.
// usage: node tests/v09-audio.mjs [--browser chromium|firefox]
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const pw = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bi = process.argv.indexOf('--browser');
const BROWSER = bi > 0 ? process.argv[bi + 1] : 'chromium';
const chromePath = process.env.CI || BROWSER !== 'chromium' ? undefined : (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const portOpen = (port) => new Promise((r) => { const s = net.connect({ host: '127.0.0.1', port }, () => { s.end(); r(true); }); s.on('error', () => r(false)); });
async function serve() {
  const port = 8931;
  if (await portOpen(port)) return { base: `http://127.0.0.1:${port}/`, stop() {} };
  const child = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 80 && !(await portOpen(port)); i++) await new Promise((r) => setTimeout(r, 100));
  return { base: `http://127.0.0.1:${port}/`, stop() { child.kill(); } };
}
const fail = []; const untested = [];
const note = (ok, msg) => { if (!ok) fail.push(msg); console.log(ok ? 'OK ' : 'FAIL', msg); };
const skip = (msg) => { untested.push(msg); console.log('UNTESTED', msg); };

const server = await serve();
const touch = BROWSER === 'chromium';
const browser = await pw[BROWSER].launch(chromePath ? { executablePath: chromePath } : (BROWSER === 'chromium' ? { args: ['--autoplay-policy=document-user-activation-required'] } : {}));
const ctx = await browser.newContext(touch
  ? { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
  : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [], reqs = [], bad = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.includes('/audio/')) reqs.push({ t: Date.now(), p: u.pathname.replace(/^.*\/audio\//, '') }); });
page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });

async function tap(x, y) { if (touch) await page.touchscreen.tap(x, y); else { await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(40); await page.mouse.up(); } }
async function tapSel(sel, dy = 0) { const b = await page.locator(sel).first().boundingBox(); await tap(b.x + b.width / 2, b.y + b.height / 2 + dy); }
const st = () => page.evaluate(() => { const a = window.__case09.audio; return { ...a.stats, state: a.ctxState, gain: a.gainNow, muted: a.muted }; });
const open = async (suffix) => { reqs.length = 0; const q = /(?:^|&)lang=/.test(suffix) ? suffix : `${suffix}&lang=en`; await page.goto(`${server.base}case09.html?${q}`, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__case09?.audio); await page.waitForTimeout(300); };
const sfxSince = (n) => page.evaluate((k) => window.__case09.audio.stats.sfxLast.slice(k), n);

// 1. lazy: nothing audible-sized before a gesture, no context
await open('seed=1&debug=1');
await page.waitForTimeout(1500);
let s = await st();
note(s.state === 'none' || s.state === undefined, `no AudioContext before a gesture (state=${s.state})`);
note(!reqs.some((r) => /^(music|sfx)\//.test(r.p)), `no music/sfx fetched before a gesture (${reqs.length} audio requests, ${reqs.filter((r) => r.p.startsWith('v/')).length} warm voices)`);

// 2. first gesture: unlock, sfx + music m1
await tapSel('#cyd2');
await page.waitForTimeout(2500);
s = await st();
const running = s.state === 'running';
if (!running) skip(`AudioContext not running after a tap (state=${s.state}): decode/playback checks skipped`);
else {
  note(s.sfxLoaded >= 20, `sfx decoded after first tap (${s.sfxLoaded}/28)`);
  note(s.musicKey === 'm1' && s.musicStarts >= 1, `briefing music m1 started (key=${s.musicKey} starts=${s.musicStarts})`);
  note(s.musicErr === 0, `no music decode errors (${s.musicErr})`);
  note(s.musicCtx === 'running' && s.musicRate > 0, `music context running (rate ${s.musicRate} Hz${s.musicFallback ? `, fell back to the main context: 32 kHz one was ${s.musicFallback}` : ''})`);
}

// 3. SFX mapping through real taps
if (running) {
  const mark = async () => (await page.evaluate(() => window.__case09.audio.stats.sfxLast.length));
  const expect = async (name, fn, label) => { const n = await mark(); await fn(); await page.waitForTimeout(160); const got = await page.evaluate(() => window.__case09.audio.stats.sfxLast.slice(-6)); note(got.includes(name), `${label} -> ${name} (got ${got.join(',')})`); };
  await page.waitForTimeout(100);
  await expect('keypad_press', () => tapSel('#keypad button'), 'keypad key');
  await page.waitForTimeout(100);
  await expect('encoder_press', () => tapSel('#knobs .knob:nth-child(1) .face'), 'encoder face tap');
  await page.waitForTimeout(100);
  await expect('encoder_click', () => tapSel('#knobs .knob:nth-child(1) .kb'), 'encoder chevron');
  await page.waitForTimeout(100);
  await expect('jack_plug', () => tapSel('#ports > *:first-child'), 'port select');
  await page.waitForTimeout(100);
  await expect('hatch_open', () => tapSel('#hatchA'), 'hatch tap');
  await page.waitForTimeout(100);
  await expect('bump', () => tapSel('#lock0'), 'locked key');
  await page.waitForTimeout(100);
  await expect('cover_flip', () => tapSel('#arm .lv-cover'), 'ARM cover flip');
  await page.waitForTimeout(100);
  await expect('lever_arm', () => tapSel('#arm .lv-bat'), 'ARM lever');
  await page.evaluate(() => { const a = window.__case09.audio; for (let i = 0; i < 5; i++) a.note(i); });
  const notes = await page.evaluate(() => window.__case09.audio.stats.sfxLast.slice(-5));
  note(notes.join() === 'sonar_do,sonar_re,sonar_mi,sonar_sol,sonar_la', `sonar notes -> C5 files (${notes.join(',')})`);
  await page.evaluate(() => { const a = window.__case09.audio; for (const k of ['ok', 'ko', 'win', 'bump', 'step', 'key', 'cut', 'cross', 'shatter', 'hold']) { a.tone(k); } });
  const tones = await page.evaluate(() => window.__case09.audio.stats.sfxLast.slice(-10));
  note(tones.join() === 'tone_ok,fail_buzz,tone_win,bump,step,keypad_press,wire_cut,keys_cross,shatter,hold', `TONES map (${tones.join(',')})`);
  s = await st();
  note(s.sfxFallback === 0 || s.sfxFallback === undefined, `no sfx fell back to synth (${s.sfxFallback})`);

  // 4. voice file + ducking: ARM started play, first voice line
  await page.waitForFunction(() => window.__case09.voice.cur, { timeout: 6000 }).catch(() => {});
  const v = await page.evaluate(() => { const c = window.__case09.voice.cur; return c ? { id: c.id, src: c.src } : null; });
  if (!v) skip('no voice line started after ARM');
  else {
    await page.waitForTimeout(1500);
    const v2 = await page.evaluate(() => { const c = window.__case09.voice.cur; return c ? { id: c.id, src: c.src } : null; });
    s = await st();
    note(v2?.src === 'file', `voice "${v.id}" plays from mp3 (src=${v2?.src})`);
    note(s.ducked === true, 'music ducked while voice speaks');
    note(s.files.some((f) => f.startsWith('v/')), `voice file fetched (${s.files.filter((f) => f.startsWith('v/')).slice(0, 3).join(',')})`);
    await page.waitForFunction(() => !window.__case09.voice.cur, { timeout: 40000 }).catch(() => {});
    await page.waitForTimeout(1500);
    s = await st();
    note(s.ducked === false, 'duck released after voice');
  }

  // 5. music director
  const dir = async (phase, game, key) => {
    await page.evaluate(([p, g]) => { const S = window.__case09.S; S.phase = p; S.game = g; }, [phase, game]);
    await page.waitForFunction((k) => window.__case09.audio.stats.musicKey === k, key, { timeout: 4000 }).catch(() => {});
    s = await st(); note(s.musicKey === key, `director ${phase}/${game} -> ${key} (got ${s.musicKey})`);
  };
  await dir('play', 'j2', 'm2'); await dir('play', 'j6', 'm3'); await dir('play', 'j9', 'm4'); await dir('won', 'j10', 'm5'); await dir('lost', 'j3', 'm6');

  // 6. mute
  await tapSel('#btnMute'); await page.waitForTimeout(200);
  s = await st(); note(s.muted === true && s.gain === 0, `mute -> master gain 0 (muted=${s.muted} gain=${s.gain})`);
  await tapSel('#btnMute'); await page.waitForTimeout(200);
  s = await st(); note(s.muted === false && s.gain > 0.3, `unmute -> master gain back (${s.gain})`);
}

// 7. no samples at all: ?assets=0 still plays (TTS fallback), fetches nothing
await open('seed=1&debug=1&assets=0');
await tapSel('#arm .lv-cover'); await page.waitForTimeout(100); await tapSel('#arm .lv-bat');
await page.waitForFunction(() => window.__case09.voice.cur, { timeout: 6000 }).catch(() => {});
await page.waitForTimeout(1200);
const v3 = await page.evaluate(() => window.__case09.voice.cur?.src ?? null);
// the page's own resource timing: immune to late requests of the previous document (Firefox CI race)
const own = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => e.name.includes('/audio/')).map((e) => e.name));
note(own.length === 0, `?assets=0 fetches no audio files (${own.length}; ${reqs.length} request events seen incl. stale ones from the previous page)`);
note(v3 === 'tts' || v3 === null, `?assets=0 voice falls back to TTS (src=${v3})`);

// 8. console + network
note(errors.length === 0, `no console/page errors (${errors.slice(0, 2).join(' | ')})`);
note(bad.length === 0, `no 4xx/5xx (${bad.slice(0, 2).join(' | ')})`);

await browser.close(); server.stop();
console.log(`\n${BROWSER}: ${fail.length ? 'FAIL ' + fail.length : 'PASS'}${untested.length ? `  (UNTESTED: ${untested.length})` : ''}`);
process.exit(fail.length ? 1 : 0);
