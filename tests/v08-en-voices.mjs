// Load, decode, play the 15 English mp3s; TTS fallback on a hint; offline cache play.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
function loadChromium() {
  for (const id of ['playwright', 'playwright-core']) {
    try { return require(id).chromium; } catch { /* next */ }
  }
  throw new Error('playwright introuvable');
}
const chromium = loadChromium();
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IDS = ['game_outcomeWin', 'game_outcomeBoom', 'codebreaker_voice', 'nextinline_voice', 'jacklogic_voice', 'wordlock_voice', 'barflip_voice', 'safecracker_voice', 'simon_voice', 'gaze_voice', 'clocklock_voice', 'lastcut_voice', 'handshake_voice', 'gaze_claimL', 'gaze_claimR'];
const VER = '0.8.3-en1';

function chromePath() {
  for (const p of ['/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium']) {
    if (existsSync(p)) return p;
  }
  return '';
}

function portFree(port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port }, () => { s.end(); resolve(false); });
    s.on('error', () => resolve(true));
  });
}
async function startServer() {
  let port = 8898;
  while (!(await portFree(port))) port++;
  const child = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], {
    cwd: ROOT, stdio: 'ignore',
  });
  for (let i = 0; i < 40; i++) {
    if (!(await portFree(port))) return { port, base: `http://127.0.0.1:${port}/`, stop: () => { try { child.kill('SIGKILL'); } catch {} } };
    await new Promise((r) => setTimeout(r, 50));
  }
  try { child.kill('SIGKILL'); } catch {}
  throw new Error('http server timeout');
}

const server = await startServer();
const base = server.base;
let failed = 0;
const report = { http: [], decode: [], play: [], hint: null, offline: null };
try {
  const browser = await chromium.launch({
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-dev-shm-usage', '--no-sandbox'],
    ...(chromePath() ? { executablePath: chromePath() } : {}),
  });

  // --- HTTP 200 ---
  const ctx0 = await browser.newContext();
  const p0 = await ctx0.newPage();
  for (const id of IDS) {
    const url = `${base}voix/en/${id}.mp3?v=${VER}`;
    const res = await p0.goto(url, { timeout: 15000 });
    const st = res?.status();
    const ok = st === 200;
    if (!ok) failed++;
    report.http.push({ id, status: st, ok });
  }
  await ctx0.close();

  // --- decode + play in a same-origin page ---
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  const cons = [];
  page.on('console', (m) => { if (m.type() === 'error') cons.push(m.text()); });
  page.on('pageerror', (e) => cons.push('pageerror ' + e.message));
  await page.goto(`${base}index.html?seed=1&ep=codebreaker`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => window.__case08, { timeout: 15000 });

  const decoded = await page.evaluate(async ({ ids, ver }) => {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const out = [];
    for (const id of ids) {
      const url = `voix/en/${id}.mp3?v=${ver}`;
      const res = await fetch(url);
      const status = res.status;
      let duration = 0, ok = false, err = '';
      try {
        const buf = await res.arrayBuffer();
        const audio = await ac.decodeAudioData(buf.slice(0));
        duration = audio.duration;
        ok = status === 200 && duration > 0;
      } catch (e) { err = String(e); }
      out.push({ id, status, duration, ok, err });
    }
    await ac.close();
    return out;
  }, { ids: IDS, ver: VER });
  report.decode = decoded;
  if (decoded.some((d) => !d.ok)) failed++;

  const played = await page.evaluate(async ({ ids, ver }) => {
    const out = [];
    for (const id of ids) {
      const url = `voix/en/${id}.mp3?v=${ver}`;
      const a = new Audio(url);
      a.muted = true;
      const rec = await new Promise((resolve) => {
        const t = setTimeout(() => resolve({ id, ok: false, err: 'timeout', duration: a.duration || 0, ended: false }), 20000);
        a.onended = () => { clearTimeout(t); resolve({ id, ok: a.duration > 0, duration: a.duration, ended: true }); };
        a.onerror = () => { clearTimeout(t); resolve({ id, ok: false, err: 'error', duration: 0, ended: false }); };
        a.play().catch((e) => { clearTimeout(t); resolve({ id, ok: false, err: String(e), duration: a.duration || 0, ended: false }); });
      });
      out.push(rec);
    }
    return out;
  }, { ids: IDS, ver: VER });
  report.play = played;
  if (played.some((d) => !d.ok || !d.ended)) failed++;

  // --- intro uses mp3, hint uses TTS ---
  await page.addInitScript(() => {
    // too late if already loaded; hook now on this page which is already loaded
  });
  // hook speechSynthesis on the live page
  await page.evaluate(() => {
    window.__ttsCalls = [];
    const orig = speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak = (u) => { window.__ttsCalls.push(u && u.text); return orig(u); };
  });
  await page.click('#coverArm');
  await page.waitForTimeout(200);
  await page.click('#leverArm');
  await page.waitForFunction(() => window.__case08?.ep === 'codebreaker' && window.__case08?.R?.phase === 'play', { timeout: 15000 });
  await page.waitForTimeout(600);
  const intro = await page.evaluate(() => ({ last: window.__voiceEnLast, tts: window.__ttsCalls.slice(), ep: window.__case08.ep }));
  await page.click('#btnHint');
  await page.waitForTimeout(400);
  const hint = await page.evaluate(() => ({ last: window.__voiceEnLast, tts: window.__ttsCalls.slice() }));
  const introOk = intro.last?.mode === 'mp3' && intro.last?.id === 'codebreaker_voice';
  const hintOk = hint.last?.mode === 'tts' && (hint.tts.length > 0 || (hint.last && hint.last.mode === 'tts'));
  report.hint = { intro, hint, introOk, hintOk, cons };
  if (!introOk || !hintOk) failed++;

  // --- SW + offline play ---
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready)?.active, { timeout: 20000 });
  await page.waitForTimeout(1500);
  const swInfo = await page.evaluate(async ({ ver }) => {
    const ready = await navigator.serviceWorker.ready;
    const keys = await caches.keys();
    const cacheName = keys.find((k) => k.includes('v0.8.2-case')) || keys[0];
    const cache = cacheName ? await caches.open(cacheName) : null;
    const url = `voix/en/codebreaker_voice.mp3?v=${ver}`;
    const abs = new URL(url, location.href).href;
    const hit = cache ? !!(await cache.match(url) || await cache.match(abs) || await cache.match('./' + url)) : false;
    let cachedUrls = [];
    if (cache) {
      const reqs = await cache.keys();
      cachedUrls = reqs.map((r) => r.url).filter((u) => u.includes('voix/en/'));
    }
    return { keys, cacheName, hit, cached: cachedUrls.length, controller: !!navigator.serviceWorker.controller };
  }, { ver: VER });

  await ctx.setOffline(true);
  const offline = await page.evaluate(async ({ ver }) => {
    const url = `voix/en/codebreaker_voice.mp3?v=${ver}`;
    let fetchStatus = 0, fromCache = false, duration = 0, played = false, err = '';
    try {
      const res = await fetch(url);
      fetchStatus = res.status;
      fromCache = res.ok;
      const buf = await res.arrayBuffer();
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const audio = await ac.decodeAudioData(buf.slice(0));
      duration = audio.duration;
      await ac.close();
      const a = new Audio(url);
      a.muted = true;
      played = await new Promise((resolve) => {
        const t = setTimeout(() => resolve(false), 15000);
        a.onended = () => { clearTimeout(t); resolve(true); };
        a.onerror = () => { clearTimeout(t); resolve(false); };
        a.play().catch(() => { clearTimeout(t); resolve(false); });
      });
    } catch (e) { err = String(e); }
    return { fetchStatus, fromCache, duration, played, err };
  }, { ver: VER });
  report.offline = { swInfo, offline };
  if (!(offline.fromCache && offline.duration > 0 && offline.played && offline.fetchStatus === 200)) failed++;

  report.consoleErrors = cons;
  if (cons.length) failed++;

  await browser.close();
} finally {
  server.stop();
}

console.log(JSON.stringify(report, null, 2));
if (failed) {
  console.log('V08-EN-VOICES FAIL', failed);
  process.exit(1);
}
console.log('V08-EN-VOICES PASS');
