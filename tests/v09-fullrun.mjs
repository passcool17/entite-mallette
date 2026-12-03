// tests/v09-fullrun.mjs : plays the whole v0.9 chain in Chromium on case09.html with the simulator's own controls
// (ports, jacks, knobs, keypad, joystick, levers, key locks, CYD2 touch). Default: seeds 1 and 3, portrait 412x915
// then landscape 915x412. Voice is shortened (?fast=1); every other timing is real. Screenshots per game.
// Usage: node tests/v09-fullrun.mjs [--seeds 1,3] [--out /workspace/qa/entite-mallette/v0.9/fullrun] [--base http://...]
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SEEDS = arg('--seeds', '1,3').split(',').map(Number);
const OUT = arg('--out', process.env.CI ? path.join(ROOT, 'qa-out/v09') : '/workspace/qa/entite-mallette/v0.9/fullrun');
const VIEWS = [['portrait', 412, 915], ['landscape', 915, 412]];
mkdirSync(OUT, { recursive: true });

const portOpen = (port) => new Promise((r) => { const s = net.connect({ host: '127.0.0.1', port }, () => { s.end(); r(true); }); s.on('error', () => r(false)); });
async function serve() {
  const base = arg('--base', ''); if (base) return { base: base.replace(/\/?$/, '/'), stop() {} };
  const port = 8796;
  if (await portOpen(port)) return { base: `http://127.0.0.1:${port}/`, stop() {} };
  const child = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 80 && !(await portOpen(port)); i++) await new Promise((r) => setTimeout(r, 100));
  return { base: `http://127.0.0.1:${port}/`, stop() { child.kill(); } };
}

async function play(browser, base, seed, [orient, w, h]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: w < h });
  const page = await ctx.newPage(); const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}case09.html?seed=${seed}&debug=1&fast=1`);
  await page.waitForFunction(() => window.__case09);
  const tag = `seed${seed}-${orient}`; let shots = 0, misses = 0;
  const shot = async (name) => { await page.screenshot({ path: path.join(OUT, `${tag}-${String(++shots).padStart(2, '0')}-${name}.png`), fullPage: true }); };
  const S = (expr) => page.evaluate(`(() => { const { S, E } = window.__case09; return ${expr}; })()`);
  const until = (expr, timeout = 60000) => page.waitForFunction(`(() => { const { S, E } = window.__case09; return ${expr}; })()`, null, { timeout, polling: 'raf' });
  const inPlay = (g) => until(`S.game === '${g}' && S.stage === 'play'`);
  const P = await S('S.P');
  const ALPHA = await S('E.ALPHA');
  const scr2 = async (x, y) => { const b = await page.locator('#scr2').boundingBox(); return { x: b.x + (x / 320) * b.width, y: b.y + (y / 240) * b.height }; };
  const tap2 = async (x, y) => { await page.locator('#scr2').scrollIntoViewIfNeeded(); const p = await scr2(x, y); await page.mouse.click(p.x, p.y); };
  const stroke2 = async (x0, y0, x1, y1) => { await page.locator('#scr2').scrollIntoViewIfNeeded(); const a = await scr2(x0, y0), b = await scr2(x1, y1); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 12 }); await page.mouse.up(); };
  const knob = (i) => page.locator('.knob').nth(i);
  const setWord = async (word) => {
    for (let i = 0; i < 5; i++) {
      const cur = await S(`S.enc[${i}]`), want = ALPHA.indexOf(word[i]); let d = (want - cur + 20) % 20; const sel = d <= 10 ? '.kb.up' : '.kb.dn'; if (d > 10) d = 20 - d;
      for (let k = 0; k < d; k++) await knob(i).locator(sel).click();
    }
  };
  const press = (i) => knob(i).locator('.face').click();
  const keys = async (s) => { for (const k of s) await page.locator('#keypad').getByText(k, { exact: true }).click(); };

  await shot('start');
  await tap2(160, 120);                                     // ▶ = briefing
  await page.click('#arm .lv-cover'); await page.click('#arm .lv-bat');
  await until(`S.game === 'cal'`); await shot('cal'); await press(4);
  // J1 + one free hint tap (level 1) to prove the '?' icon
  await inPlay('j1'); await page.waitForTimeout(300); await shot('j1');
  await tap2(290, 30); const hint1 = await S('S.hintsUsed');
  await setWord(P.j1.word); await press(4);
  await inPlay('j2'); await shot('j2');
  for (let j = 0; j < 5; j++) { await page.locator('.port').nth(P.j2.counts[j] - 1).click(); await page.locator('.jack').nth(j).click(); }
  await page.waitForTimeout(150); await shot('j2-done');
  await inPlay('j3');
  for (let r = 0; r < 2; r++) { await until(`S.g.sub === 'input' && S.g.round === ${r}`); if (r === 0) await shot('j3'); for (const n of P.j3.rounds[r]) await press(n); }
  await inPlay('j4'); await shot('j4');
  const pathDirs = await S('E.mazePath(S.P.j4)');
  for (const d of pathDirs) await page.locator(`.jd.${d}`).click();
  await inPlay('j5'); await page.waitForTimeout(800); await shot('j5');
  await keys(await S('E.j5Code(S.P)')); await keys('#');
  await inPlay('j6'); await setWord('ROGUA'); await shot('j6'); await setWord('ROGUE');
  await inPlay('j7'); await until(`S.g.sub === 'input'`); await shot('j7');
  for (const j of P.j7.order) await page.locator('.jack').nth(j).click();
  await inPlay('call'); await shot('call');
  await inPlay('j8'); await stroke2(160, 24, 160, 220); await page.waitForTimeout(100); await shot('j8-trace'); await stroke2(24, 120, 296, 120);
  for (let k = 0; k < 10 && (await S(`S.game`)) === 'j8'; k++) {
    await until(`S.game !== 'j8' || (S.g.sub === 'turns' && S.g.armed && !S.keys[0] && !S.keys[1] && E.crossAligned(S, performance.now()))`, 20000);
    if ((await S('S.game')) !== 'j8') break;
    if (k === 0) await shot('j8-cross');
    const pen = await S('S.penalty');
    await page.click('#lock0'); await page.click('#lock1');
    if ((await S('S.penalty')) > pen) misses++;
  }
  await inPlay('j9'); await shot('j9');
  const fake = P.j9.screen.indexOf(4), R = await S(`E.C.J9_DIGIT_RECTS[${fake}]`);
  await tap2(R[0] + R[2] / 2, R[1] + R[3] / 2); await page.waitForTimeout(700); await shot('j9-unmasked');
  await keys(await S('E.j9Code(S.P)')); await keys('#');
  await inPlay('j10'); await setWord('EUGOR'); await press(4);
  await until('S.g.step === 1'); await page.locator('#scr2').scrollIntoViewIfNeeded();
  const pc = await scr2(160, 132);
  await page.evaluate(({ x, y }) => { document.querySelector('#scr2').dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, pointerType: 'touch', isPrimary: false, clientX: x, clientY: y, bubbles: true })); }, pc);
  await page.waitForTimeout(200); await shot('j10-hold');
  await page.click('#tx .lv-cover'); await page.click('#tx .lv-bat');
  await until(`S.phase === 'won'`, 10000); await page.waitForTimeout(1500); await shot('end');
  const res = await S('({ phase: S.phase, penalty: S.penalty, hints: S.hintsUsed, elapsed: S.endElapsed })');
  await ctx.close();
  return { tag, ...res, misses, hint1, errors, shots };
}

const srv = await serve();
const browser = await chromium.launch(process.env.CI ? {} : { executablePath: existsSync('/opt/google/chrome/chrome') ? '/opt/google/chrome/chrome' : undefined });
let fails = 0;
for (const seed of SEEDS) for (const v of VIEWS) {
  const t0 = Date.now();
  try {
    const r = await play(browser, srv.base, seed, v);
    const ok = r.phase === 'won' && r.errors.length === 0 && r.hint1 === 1;
    if (!ok) fails++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${r.tag}: ${r.phase}, clock used ${(r.elapsed / 1000).toFixed(1)} s, penalty ${r.penalty} s (J8 key misses ${r.misses}), hints ${r.hints}, console errors ${r.errors.length}${r.errors.length ? ' ' + JSON.stringify(r.errors.slice(0, 3)) : ''}, ${r.shots} shots, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  } catch (e) { fails++; console.log(`FAIL seed${seed}-${v[0]}: ${e.message.split('\n')[0]}`); }
}
await browser.close(); srv.stop();
console.log(`screenshots: ${OUT}`);
console.log(fails ? `V09-FULLRUN FAIL (${fails})` : 'V09-FULLRUN PASS');
process.exit(fails ? 1 : 0);
