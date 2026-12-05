// tests/v09-v094.mjs : the 0.9.4 fixes.
//  1. voice prefetch window (current + next step) and retry after a failed fetch, failures not cached
//  2. music on its own 32 kHz context (?musicrate=main = old path)
//  3. no per-frame style writes (CDP RecalcStyleCount over 12 s)
//  4. mute kept across reloads (localStorage; ?mute=0/1 still wins)
// Landscape hit zones (item 5) are in tests/v09-hits.mjs. usage: node tests/v09-v094.mjs
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { voiceWindow, ANY_STEP } from '../js/v09/prefetch.js';
import { ORDER } from '../js/v09/engine.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const chromePath = process.env.CI ? undefined : (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const fail = [], untested = [];
const note = (ok, msg) => { if (!ok) fail.push(msg); console.log(ok ? 'OK ' : 'FAIL', msg); };
const skip = (msg) => { untested.push(msg); console.log('UNTESTED', msg); };

// ---- 1a. the window itself (pure) ----
const manifest = JSON.parse(readFileSync(path.join(ROOT, 'audio/manifest.json'), 'utf8'));
const ALL = manifest.voices.map((v) => v.file.replace(/^audio\//, ''));
const BYTES = Object.fromEntries(manifest.voices.map((v) => [v.file.replace(/^audio\//, ''), v.bytes]));
const idle = voiceWindow(ALL, { phase: 'idle', game: null });
note(['v/brief.mp3', 'v/armCue.mp3', 'v/arm.mp3', 'v/calib.mp3', 'v/j1.intro.mp3'].every((f) => idle.includes(f)), `idle window: brief, armCue, arm, calib + J1 intro (${idle.length} files)`);
note(!idle.some((f) => /^v\/j[2-9]|^v\/j10/.test(f)), 'idle window: nothing from J2..J10');
for (let i = 0; i < ORDER.length; i++) {
  const g = ORDER[i], nx = ORDER[i + 1], w = voiceWindow(ALL, { phase: 'play', game: g, secs: 600 });
  const steps = new Set(w.map((f) => (/^v\/(j\d+)\./.exec(f) || [])[1]).filter(Boolean));
  const allowed = new Set([g, nx].filter((x) => x && x !== 'call'));
  const bad = [...steps].filter((s) => !allowed.has(s));
  const mine = g === 'call' ? ['v/call.mp3', 'v/callTrap.mp3'] : ALL.filter((f) => f.startsWith(`v/${g}.`));
  const nextVariants = nx && nx !== 'call' ? w.filter((f) => f.startsWith(`v/${nx}.h3-`)) : [];
  note(bad.length === 0 && mine.every((f) => w.includes(f)) && nextVariants.length === 0 && w.every((f) => ALL.includes(f)),
    `window ${g}: all of ${g} (${mine.length}) + ${nx || '-'} base lines, no other step, no next-step hint-3 variants (${w.length} files, ${(w.reduce((a, f) => a + (BYTES[f] || 0), 0) / 1e6).toFixed(2)} MB)${bad.length ? ' extra: ' + bad.join(',') : ''}`);
}
note(voiceWindow(ALL, { phase: 'play', game: 'j5', secs: 600 }).includes('v/lose.mp3') === false && voiceWindow(ALL, { phase: 'play', game: 'j5', secs: 120 }).includes('v/lose.mp3'), '"lose" joins the window only when the clock is low');
note(voiceWindow(ALL, { phase: 'play', game: 'j7', secs: 600 }).includes('v/call.mp3'), 'J7 window has the fake call (next step)');
note(voiceWindow(ALL, { phase: 'won', game: 'j10' }).length === 0, 'won/lost: empty window');
note(ANY_STEP.every((id) => voiceWindow(ALL, { phase: 'play', game: 'j3', secs: 600 }).includes(`v/${id}.mp3`)), 'any-step lines (taunts, noHint, txTrap) always in the window');

// ---- browser ----
const portOpen = (port) => new Promise((r) => { const s = net.connect({ host: '127.0.0.1', port }, () => { s.end(); r(true); }); s.on('error', () => r(false)); });
async function serve() {
  const port = 8937;
  if (await portOpen(port)) return { base: `http://127.0.0.1:${port}/`, stop() {} };
  const child = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 80 && !(await portOpen(port)); i++) await new Promise((r) => setTimeout(r, 100));
  return { base: `http://127.0.0.1:${port}/`, stop() { child.kill(); } };
}
const server = await serve();
const browser = await chromium.launch(chromePath ? { executablePath: chromePath } : { args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errors = [], reqs = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.includes('/audio/')) reqs.push(u.pathname.replace(/^.*\/audio\//, '')); });
const tapSel = async (sel) => { const b = await page.locator(sel).first().boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
const open = async (suffix) => { reqs.length = 0; const q = /(?:^|&)lang=/.test(suffix) ? suffix : `${suffix}&lang=en`; await page.goto(`${server.base}case09.html?${q}`, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__case09?.audio); await page.waitForTimeout(300); };
const st = () => page.evaluate(() => { const a = window.__case09.audio; return { fetched: [], ...a.stats, state: a.ctxState, muted: a.muted, loaded: a.loaded || [] }; });

// 1b. retry: J1 intro (in the idle window) fails twice with 503, then loads; taunt3 always fails: given up, not cached, asked again later
let introHits = 0, tauntHits = 0;
await page.route('**/audio/v/j1.intro.mp3', (r) => { introHits++; return introHits <= 2 ? r.fulfill({ status: 503, body: 'busy' }) : r.continue(); });
await page.route('**/audio/v/taunt3.mp3', (r) => { tauntHits++; return r.fulfill({ status: 503, body: 'busy' }); });
let missHits = 0;   // a 404 (file that does not exist) is asked once, then remembered for the visit, whatever later windows say
await page.route('**/audio/v/taunt2.mp3', (r) => { missHits++; return r.fulfill({ status: 404, body: 'no' }); });
await open('seed=1&debug=1');
await tapSel('#cyd2');                                   // first gesture (START: brief)
await page.waitForTimeout(6500);
let s = await st();
if (s.state !== 'running') skip(`AudioContext not running (state=${s.state}): window/retry checks may be partial`);
note(s.fetched.includes('v/j1.intro.mp3') && introHits === 3, `503 x2 on v/j1.intro.mp3 then loaded on the 3rd try (requests ${introHits}, fetchFail ${s.fetchFail})`);
note(tauntHits === 3 && !s.loaded.includes('v/taunt3.mp3') && s.fetchGaveUp >= 1, `always-503 v/taunt3.mp3: 3 tries, then dropped from the cache (tries ${tauntHits}, gaveUp ${s.fetchGaveUp})`);
await page.evaluate(() => window.__case09.audio.prefetch?.(['v/taunt3.mp3']));
await page.waitForTimeout(400);
note(tauntHits === 4, `a failed file is fetched again when asked again (requests ${tauntHits})`);
const voiceReqs = [...new Set(reqs.filter((p) => p.startsWith('v/')))];
const off = voiceReqs.filter((f) => /^v\/(j[2-9]|j10)\./.test(f));
note(off.length === 0 && voiceReqs.length <= 16, `after the first tap only the idle window loads: ${voiceReqs.length} voice files, none from J2..J10 (${off.slice(0, 4).join(',') || 'none'})`);
note(s.musicRate === 32000 && s.musicKey === 'm1', `music on its own 32 kHz context, m1 playing (rate ${s.musicRate}, key ${s.musicKey}, music ctx ${s.musicCtx})`);
const musicReqs = reqs.filter((p) => p.startsWith('music/'));
note(musicReqs.length === 1 && musicReqs[0].includes('m1'), `only m1 fetched in the first 6.5 s (${musicReqs.join(',')})`);
await page.waitForTimeout(3000);
const musicReqs2 = [...new Set(reqs.filter((p) => p.startsWith('music/')))];
note(musicReqs2.length === 2 && musicReqs2.some((p) => p.includes('m2')), `next section (m2) fetched ~8 s after m1 starts (${musicReqs2.join(',')})`);
const mb = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => e.name.includes('/audio/')).reduce((a, e) => a + (e.decodedBodySize || e.encodedBodySize || 0), 0) / 1e6);
console.log(`INFO audio body loaded 10 s after the first tap: ${mb.toFixed(2)} MB (${reqs.length} requests)`);
note(mb < 4, `audio loaded 10 s after the first tap < 4 MB (${mb.toFixed(2)} MB; 0.9.3 measured ~10 MB)`);
await page.unrouteAll({ behavior: 'ignoreErrors' });

// window moves with the game: J3 -> J3 + J4 files requested
await page.evaluate(() => { const S = window.__case09.S; S.phase = 'play'; S.game = 'j3'; S.armAt = performance.now(); });
await page.waitForTimeout(3500);
const j3 = [...new Set(reqs.filter((p) => /^v\/j[34]\./.test(p)))];
note(j3.some((f) => f.startsWith('v/j3.')) && j3.some((f) => f.startsWith('v/j4.')), `J3 in play: J3 + J4 lines fetched (${j3.length})`);
note(!reqs.some((p) => /^v\/j[5-9]\.|^v\/j10\./.test(p)), 'J3 in play: nothing from J5..J10');
await page.evaluate(() => window.__case09.audio.prefetch?.(['v/taunt2.mp3']));
await page.waitForTimeout(500);
const missReqs = reqs.filter((p) => p === 'v/taunt2.mp3').length;   // counted at the network, so it also sees requests after the route was removed
note(missHits === 1 && missReqs === 1, `404 on v/taunt2.mp3: requested once, not asked again by later windows or a direct ask (route hits ${missHits}, network requests ${missReqs})`);

// 2b. ?musicrate=main: old path (music on the main context)
await open('seed=1&debug=1&musicrate=main');
await tapSel('#cyd2'); await page.waitForTimeout(2500);
s = await st();
note(s.musicRate !== 32000 && s.musicRate > 0 && s.musicKey === 'm1', `?musicrate=main: music on the main context (rate ${s.musicRate})`);

// 3. style writes: count left/top/width/height writes (all elements) and CDP RecalcStyleCount, after the first tap, 12 s
// Chrome keeps left/top/... as own properties of each style object, so count what reaches them: .style reads on the CYD 2 hit
// boxes (#hits) and getBoundingClientRect() on the CYD 2 glass (a forced layout read every frame in 0.9.3).
await page.addInitScript(() => {
  window.__styleWrites = 0;
  const sd = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'style');
  Object.defineProperty(HTMLElement.prototype, 'style', { ...sd, get() { if (this.closest?.('#hits')) window.__styleWrites++; return sd.get.call(this); } });
  const gb = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function () { if (this.matches?.('#cyd2 .glass')) window.__styleWrites++; return gb.call(this); };
});
await open('seed=1&debug=1');
await tapSel('#cyd2');
await page.waitForTimeout(1500);
const cdp = await ctx.newCDPSession(page);
await cdp.send('Performance.enable');
const metric = async (n) => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === n)?.value ?? NaN;
const r0 = await metric('RecalcStyleCount'), l0 = await metric('LayoutCount'), w0 = await page.evaluate(() => window.__styleWrites);
await page.waitForTimeout(12000);
const r1 = await metric('RecalcStyleCount'), l1 = await metric('LayoutCount'), w1 = await page.evaluate(() => window.__styleWrites);
note(w1 - w0 < 60, `CYD 2 hit-box style writes + glass rect reads over 12 s after the first tap: ${w1 - w0} (0.9.3 rewrote 12 hit boxes every frame; need < 60)`);
// RecalcStyleCount also counts the CSS animations (ARM pulse, talking case): reported, compared by hand with 0.9.3, not asserted.
console.log(`INFO over 12 s after the first tap: RecalcStyleCount ${r1 - r0}, LayoutCount ${l1 - l0}`);
// in play too (timer + eye running), J9 digits on CYD 2
await page.evaluate(() => { const S = window.__case09.S; S.phase = 'play'; S.game = 'j9'; S.stage = 'play'; S.armAt = performance.now(); });
await page.waitForTimeout(1000);
const p0 = await page.evaluate(() => window.__styleWrites); await page.waitForTimeout(6000); const p1 = await page.evaluate(() => window.__styleWrites);
note(p1 - p0 < 60, `CYD 2 hit-box style writes + glass rect reads over 6 s in play (J9 digits on CYD 2): ${p1 - p0} (need < 60)`);
// hit targets still follow CYD 2 after a resize
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(600);
const follow = await page.evaluate(() => { const g = document.querySelector('#cyd2 .glass').getBoundingClientRect(), h = document.querySelector('#digitHits .hit').getBoundingClientRect(); return h.left >= g.left - 1 && h.right <= g.right + 30 && h.top >= g.top - 30 && h.bottom <= g.bottom + 30; });
note(follow, 'after a resize the J9 digit hit boxes are re-placed on CYD 2');

// 4. mute across reloads
await page.evaluate(() => localStorage.removeItem('entite-mallette.v09.muted'));
await open('seed=1&debug=1');
note((await st()).muted === false, 'fresh visit: not muted');
await tapSel('#btnMute'); await page.waitForTimeout(150);
await open('seed=1&debug=1');
s = await st();
const pressed = await page.getAttribute('#btnMute', 'aria-pressed');
note(s.muted === true && pressed === 'true', `muted, reload: still muted (muted=${s.muted}, aria-pressed=${pressed})`);
await tapSel('#cyd2'); await page.waitForTimeout(800);
const g = await page.evaluate(() => [window.__case09.audio.gainNow, window.__case09.audio.musicGainNow]);
note(g[0] === 0 && g[1] === 0, `restored mute silences both contexts (gain ${g.join('/')})`);
await open('seed=1&debug=1&mute=0');
note((await st()).muted === false, '?mute=0 wins over the stored mute');
await open('seed=1&debug=1');
await tapSel('#btnMute'); await page.waitForTimeout(150);   // unmute (stored was muted)
await open('seed=1&debug=1');
note((await st()).muted === false, 'unmuted, reload: unmuted');
await page.evaluate(() => localStorage.removeItem('entite-mallette.v09.muted'));

note(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
await browser.close(); server.stop();
console.log(`\nv094: ${fail.length ? 'FAIL ' + fail.length : 'PASS'}${untested.length ? `  (UNTESTED: ${untested.length})` : ''}`);
process.exit(fail.length ? 1 : 0);
