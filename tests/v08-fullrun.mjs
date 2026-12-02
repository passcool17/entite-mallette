// v0.8 full game, chained: intro → ARM (cover + lever) → 12 épreuves in the round-3 order → end screen.
// Plays like a careful player (the same drivers as the sandbox QA, right moves only). On "extra" seeds it also pulls the
// TRANSMIT trap once (−8 s, 1 error) and takes hints 1, 2, 3 on épreuve 1 (0 + 15 + 30 s), then checks the end screen.
// Usage: node tests/v08-fullrun.mjs [base|-] [seeds=1,2,3] [size=412x915] [shotDir]   (base '-' = built-in local server, for CI)
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
const WL = await import(new URL('../js/v08/ep-wordlock.js', import.meta.url));
let BASE = process.argv[2] || '-';
let server = null;
if (BASE === '-') {   // tiny static server on the repo folder
  const { createServer } = await import('node:http'); const { readFile } = await import('node:fs/promises'); const path = await import('node:path');
  const ROOT = new URL('..', import.meta.url).pathname;
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml' };
  server = createServer(async (req, res) => {
    let f = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (f.endsWith('/')) f += 'index.html';
    const full = path.join(ROOT, path.normalize(f)); if (!full.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    try { const b = await readFile(full); res.writeHead(200, { 'content-type': TYPES[path.extname(full)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  BASE = `http://127.0.0.1:${server.address().port}/`;
}
const SEEDS = (process.argv[3] || '1,2,3').split(',').map(Number);
const [W, H] = (process.argv[4] || '412x915').split('x').map(Number);
const SHOTS = process.argv[5] || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const CHROME = existsSync('/opt/google/chrome/chrome') ? '/opt/google/chrome/chrome' : undefined;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clickN = async (page, sel, n) => { for (let i = 0; i < n; i++) await page.click(sel); };
const DRIVE = {
  async codebreaker(page, p) { for (const k of p.answer + '#') await page.click(`.keypad button:text-is("${k}")`); },
  async liar(page, p) { await page.click(`[data-dir=${p.answer === 'A' ? 'left' : 'right'}]`); await page.click('.joy .stick'); },
  async nextinline(page, p) {
    await clickN(page, '.knob >> nth=0 >> button >> nth=2', p.answer.count);
    await clickN(page, '.knob >> nth=1 >> button >> nth=2', ['red', 'green', 'blue', 'yellow', 'purple'].indexOf(p.answer.colour));
    await page.click('.knob >> nth=1 >> .cap');
  },
  async jacklogic(page, p) { for (let j = 0; j < 5; j++) { await page.click(`.port[data-c="${p.answer[j]}"]`); await page.click(`.sock[data-j="${j}"]`); } },
  async wordlock(page, p, step) {
    let S = p.words.slice(), k = p.budget, cur = 0;
    while (k > 0) {
      const g = S.length === 1 ? S[0] : p.words.find((w) => WL.firstOk(p.words, S, w, k));
      const to = p.words.indexOf(g), d = to - cur;
      await clickN(page, `.knob button >> nth=${d > 0 ? 2 : 0}`, Math.abs(d)); cur = to;
      await page.click('.knob .cap'); await page.waitForTimeout(200);
      if (await page.evaluate((s) => window.__entite08.R.idx !== s || window.__entite08.G.done, step)) return;
      const fb = await page.evaluate(() => [...document.querySelectorAll('.jcol')].map((c) => { const i = c.querySelector('.ledstick i.on'); return !i ? 0 : i.classList.contains('c-green') ? 2 : 1; }));
      S = S.filter((w) => w !== g && WL.feedback(g, w).join() === fb.join()); k--;
    }
  },
  async barflip(page, p) { for (let j = p.n - 1; j >= 0; j--) for (let i = 0; i < p.answer[j]; i++) await page.click(`.sock[data-j="${j}"]`); },
  async safecracker(page, p) {
    for (let d = 0; d < 3; d++) {
      let lo = 0, hi = 19, v = p.start[d];
      for (;;) {
        const m = (lo + hi) >> 1, diff = m - v;
        await clickN(page, `.knob >> nth=${d} >> button >> nth=${diff > 0 ? 2 : 0}`, Math.abs(diff)); v = m;
        await page.click(`.knob >> nth=${d} >> .cap`);
        const t = p.target[d]; if (m === t) break; if (m < t) lo = m + 1; else hi = m - 1;
      }
    }
  },
  async simon(page, p) {
    for (let r = 0; r < p.rounds.length; r++) {
      await page.waitForFunction((r) => document.getElementById('simon-st')?.textContent.includes(`Round ${r + 1} of 3: your`), r, { timeout: 20000 });
      for (const j of p.answer[r]) await page.click(`.sock[data-j="${j}"]`);
    }
  },
  async gaze(page, p) { for (const k of p.answer + '#') await page.click(`.keypad button:text-is("${k}")`); },
  async clocklock(page, p, step) {
    // turn both keys right after the last digit becomes the answer (a slow remote page can miss a 1 s window: retry)
    for (let attempt = 0; attempt < 3; attempt++) {
      await page.waitForFunction((a) => +document.getElementById('tm').textContent.slice(-1) !== a, p.answer, { timeout: 15000, polling: 20 });
      await page.waitForFunction((a) => +document.getElementById('tm').textContent.slice(-1) === a, p.answer, { timeout: 15000, polling: 20 });
      await page.click('.key >> nth=0'); await page.click('.key >> nth=1');
      await page.waitForTimeout(300);
      if (await page.evaluate((s) => window.__entite08.R.idx !== s || window.__entite08.R.phase !== 'play' || window.__entite08.G.done, step)) return;
    }
  },
  async lastcut(page, p) {
    const lit = () => page.evaluate((j) => document.querySelectorAll(`.jcol:nth-child(${j + 1}) .ledstick i.on`).length, p.answer.jack);
    for (let i = 0; i < 200; i++) { const n = await lit(); if (n > 0 && n <= 2) break; await sleep(100); }
    await page.click(`.sock[data-j="${p.answer.jack}"]`);
  },
  async handshake(page, p) {
    for (const a of p.answer) {
      if (a === 'keys') { await page.click('.key >> nth=0'); await page.click('.key >> nth=1'); }
      else if (a === 'cable') await page.click('.sock[data-j="4"]');
      else if (a === 'knob') await page.click('.hs-row .knob .cap');
      else if (a === 'stick') await page.click('.stick.solo');
      else await page.click('.lever');
      await page.waitForTimeout(350);
    }
  },
};
const audit = (page) => page.evaluate(() => {
  const de = document.documentElement;
  const small = [...document.querySelectorAll('button, a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 43.5 || r.height < 43.5); }).length;
  return { scrollY: de.scrollHeight > innerHeight + 1, scrollX: de.scrollWidth > innerWidth + 1, small };
});

const browser = await chromium.launch({ executablePath: CHROME, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
let fails = 0;
for (const seed of SEEDS) {
  const extra = seed % 2 === 0;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: W < H, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { speechSynthesis.speak = (u) => setTimeout(() => u.onend && u.onend(), 900); speechSynthesis.cancel = () => {}; } catch {} });
  const errs = [];
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/blocked by Playwright/.test(m.text())) errs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  const t0 = Date.now(), steps = [], layout = [];
  let res;
  try {
    await page.goto(`${BASE}index.html?seed=${seed}`, { waitUntil: 'networkidle' });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/s${seed}-intro-${W}x${H}.png` });
    layout.push(['intro', await audit(page)]);
    await page.click('#btnStart');
    layout.push(['arm', await audit(page)]);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/s${seed}-arm-${W}x${H}.png` });
    await page.click('#gtArm'); await page.click('#gtArm');
    const ORDER = await page.evaluate(() => window.__entite08.ORDER);
    for (let i = 0; i < ORDER.length; i++) {
      await page.waitForFunction((i) => { const R = window.__entite08.R; return (R.idx === i && R.phase === 'play' && !window.__entite08.G.done) || R.phase === 'end'; }, i, { timeout: 20000 });
      if (await page.evaluate(() => window.__entite08.R.phase === 'end')) break;
      await page.waitForTimeout(300);
      layout.push([ORDER[i], await audit(page)]);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/s${seed}-${String(i + 1).padStart(2, '0')}-${ORDER[i]}-${W}x${H}.png` });
      const p = await page.evaluate(() => window.__entite08.G.p);
      if (extra && i === 0) {
        await page.click('#gtTx'); await page.click('#gtTx'); await page.waitForTimeout(500);
        for (let k = 0; k < 3; k++) { await page.click('#btnHint'); await page.waitForTimeout(150); }
        steps.push('trap+3hints:' + (await page.evaluate(() => document.getElementById('msg').textContent)).slice(0, 60));
      }
      const s0 = Date.now();
      await DRIVE[ORDER[i]](page, p, i);
      await page.waitForFunction((i) => { const R = window.__entite08.R; return R.idx !== i || R.phase === 'end' || R.phase === 'between'; }, i, { timeout: 20000 });
      steps.push(`${i + 1}.${ORDER[i]}:${((Date.now() - s0) / 1000).toFixed(1)}s`);
    }
    await page.waitForSelector('#endStats', { timeout: 10000 });
    layout.push(['end', await audit(page)]);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/s${seed}-end-${W}x${H}.png` });
    const st = await page.evaluate(() => window.__entite08.R.endStats);
    const rows = await page.evaluate(() => [...document.querySelectorAll('#endStats .end-row')].map((r) => r.textContent));
    const want = extra ? { hints: 3, hintPen: 45, errors: 1, errPen: 8 } : { hints: 0, hintPen: 0, errors: 0, errPen: 0 };
    const bad = [];
    if (!st.win || st.step !== 12) bad.push('not won at 12');
    for (const k in want) if (st[k] !== want[k]) bad.push(`${k}=${st[k]} want ${want[k]}`);
    const lay = layout.filter(([, a]) => a.scrollY || a.scrollX || a.small).map(([n, a]) => `${n}:${JSON.stringify(a)}`);
    if (lay.length) bad.push('layout ' + lay.join(' '));
    if (errs.length) bad.push('console ' + errs.join(' | '));
    res = { seed, ok: !bad.length, bad, st, rows, steps, wallS: Math.round((Date.now() - t0) / 1000) };
  } catch (e) {
    res = { seed, ok: false, error: e.message.split('\n')[0], steps, errs, state: await page.evaluate(() => ({ idx: window.__entite08?.R.idx, phase: window.__entite08?.R.phase, msg: document.getElementById('msg')?.textContent })).catch(() => null) };
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/s${seed}-FAIL-${W}x${H}.png` }).catch(() => {});
  }
  if (!res.ok) fails++;
  console.log(JSON.stringify(res));
  await ctx.close();
}
await browser.close(); server?.close();
console.log(fails ? `FAIL ${fails}/${SEEDS.length}` : `PASS ${SEEDS.length}/${SEEDS.length} (${W}x${H})`);
process.exit(fails ? 1 : 0);
