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
const { chromium, firefox } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SEEDS = arg('--seeds', '1,3').split(',').map(Number);
const OUT = arg('--out', process.env.CI ? path.join(ROOT, 'qa-out/v09') : '/workspace/qa/entite-mallette/v0.9/fullrun');
const MOUSE = process.argv.includes('--mouse');
const BROWSER = arg('--browser', 'chromium');
const viewArg = arg('--views', '');
const VIEWS = viewArg
  ? viewArg.split(',').map((s) => { const [w, h] = s.split('x').map(Number); return [w < h ? 'portrait' : 'landscape', w, h]; })
  : [['portrait', 412, 915], ['landscape', 915, 412]];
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

const HIT_SEL = '.port, .port .plug, .jack, .kb, .face, .lv-bat, .lv-cover, .lock, .keypad button, .jd, .jp, .chrome button, #hintHit, #pupilHit, #digitHits .hit';
const ignoreConsole = (txt) => false;

async function assertFit(page, tag) {
  const r = await page.evaluate((sel) => {
    const se = document.scrollingElement || document.documentElement;
    const pad = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hit-pad')) || 0;
    const s = parseFloat(document.documentElement.dataset.fit) || 1;
    const p = pad * s;
    const MINHIT = innerWidth > innerHeight && innerHeight <= 420 ? 32 : 44;   // landscape phones: hit size capped (see v09-hits LIMIT)
    const hits = [...document.querySelectorAll(sel)].map((el) => {
      const b = el.getBoundingClientRect();
      const w = b.width + 2 * p, h = b.height + 2 * p;
      const inView = b.left >= -1 && b.top >= -1 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1;   // the visible box must be on screen; its invisible hit padding may overhang
      return { id: el.id || el.className.toString().trim().slice(0, 40), w: +w.toFixed(2), h: +h.toFixed(2), l: +(b.left - p).toFixed(1), t: +(b.top - p).toFixed(1), r: +(b.right + p).toFixed(1), b: +(b.bottom + p).toFixed(1), ok: w + 0.05 >= (el.matches('#digitHits .hit') ? 20 : MINHIT) && h + 0.05 >= MINHIT && inView };
    });
    return {
      inner: [innerWidth, innerHeight],
      scroll: [se.scrollWidth, se.scrollHeight],
      body: [document.body.scrollWidth, document.body.scrollHeight],
      fit: document.documentElement.dataset.fit || '',
      hits,
    };
  }, HIT_SEL);
  const overX = r.scroll[0] - r.inner[0], overY = r.scroll[1] - r.inner[1];
  if (overX > 1 || overY > 1) throw new Error(`scroll not 0 on ${tag}: scroll ${r.scroll.join('×')} vs inner ${r.inner.join('×')} (overflow ${overX}×${overY}, fit ${r.fit})`);
  const bad = r.hits.filter((h) => !h.ok);
  if (bad.length) throw new Error(`hits < 44 CSS px on ${tag} (fit ${r.fit}): ${JSON.stringify(bad)}`);
  return r;
}

async function play(browser, base, seed, [orient, w, h]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: !MOUSE, isMobile: !MOUSE && w < h });
  const page = await ctx.newPage(); const errors = [];
  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    const txt = m.text();
    if (ignoreConsole(txt)) return;
    errors.push(txt);
  });
  page.on('pageerror', (e) => { if (!ignoreConsole(String(e))) errors.push(String(e)); });
  await page.goto(`${base}case09.html?seed=${seed}&debug=1&fast=1`);
  await page.waitForFunction(() => window.__case09);
  const tag = `seed${seed}-${orient}`; let shots = 0, misses = 0;
  await page.waitForTimeout(200);
  const fit = await assertFit(page, tag);
  const sizes = await page.evaluate(() => {
    const box = (el) => { const r = el.getBoundingClientRect(); return [+r.width.toFixed(1), +r.height.toFixed(1)]; };
    return {
      cyd2: box(document.querySelector('#cyd2 .glass')),
      hint: box(document.getElementById('hintHit')),
      digit: box(document.querySelector('#digitHits .hit')),
      pupil: box(document.getElementById('pupilHit')),
      tm: document.getElementById('tmText')?.textContent,
      eye: document.getElementById('cyd1')?.dataset.eye,
    };
  });
  if (sizes.tm !== '12:00') throw new Error(`clock shows ${sizes.tm}, expected 12:00`);
  const wig = await page.evaluate(async () => {
    const seen = [];
    for (let i = 0; i < 8; i++) {
      seen.push([...document.querySelectorAll('.hatch')].map((el) => el.className));
      await new Promise((r) => requestAnimationFrame(r));
    }
    return seen;
  });
  if (wig.some((frame) => frame.some((c) => /\bwiggle\b/.test(c) || /\bshake\b/.test(c)))) throw new Error(`hatch class flipped at idle: ${JSON.stringify(wig)}`);
  if (sizes.hint[0] < 44 || sizes.hint[1] < 44) throw new Error(`? hit target ${sizes.hint.join('×')} CSS px < 44 on ${tag} (CYD2 ${sizes.cyd2.join('×')})`);
  if (sizes.digit[1] < 44 || sizes.digit[0] < 20) throw new Error(`J9 digit ${sizes.digit.join('×')} CSS px (need h>=44, w>=20; 6 digits share the CYD 2 width) on ${tag}`);
  if (sizes.pupil[0] < 44 || sizes.pupil[1] < 44) throw new Error(`J10 pupil ${sizes.pupil.join('×')} CSS px < 44 on ${tag}`);
  console.log(`  fit ${tag}: scale ${fit.fit}, scroll ${fit.scroll.join('×')} vs ${fit.inner.join('×')}, CYD2 ${sizes.cyd2.join('×')}, ? ${sizes.hint.join('×')}, J9 ${sizes.digit.join('×')}, J10 pupil ${sizes.pupil.join('×')}, tm ${sizes.tm}, eye ${sizes.eye}, hits ${fit.hits.length}`);
  const shot = async (name) => { await page.screenshot({ path: path.join(OUT, `${tag}-${String(++shots).padStart(2, '0')}-${name}.png`) }); };
  const S = (expr) => page.evaluate(`(() => { const { S, E } = window.__case09; return ${expr}; })()`);
  const until = (expr, timeout = 60000) => page.waitForFunction(`(() => { const { S, E } = window.__case09; return ${expr}; })()`, null, { timeout, polling: 'raf' }).catch(async (e) => { const st = await page.evaluate(() => { const { S } = window.__case09; return JSON.stringify({ game: S.game, stage: S.stage, phase: S.phase, enc: S.enc, sub: S.g && S.g.sub, live: document.getElementById('live')?.textContent?.slice(0, 80) }); }).catch(() => '?'); e.message = `${e.message.split('\n')[0]} waiting for ${expr} state=${st}`; throw e; });
  const inPlay = (g) => until(`S.game === '${g}' && S.stage === 'play'`);
  const P = await S('S.P');
  const ALPHA = await S('E.ALPHA');
  const scr2 = async (x, y) => { const b = await page.locator('#scr2').boundingBox(); return { x: b.x + (x / 320) * b.width, y: b.y + (y / 240) * b.height }; };
  const tap2 = async (x, y) => { const p = await scr2(x, y); await page.mouse.click(p.x, p.y); };
  const stroke2 = async (x0, y0, x1, y1) => { const a = await scr2(x0, y0), b = await scr2(x1, y1); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 12 }); await page.mouse.up(); };
  const clickLoc = async (loc) => {
    if (!MOUSE) { await loc.evaluate((el) => { if (!el) throw new Error('missing'); el.click(); }); return; }
    const b = await loc.boundingBox(); if (!b) throw new Error('no box');
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  };
  const tapSel = (sel) => clickLoc(page.locator(sel).first());
  const knob = (i) => page.locator('.knob').nth(i);

  const setWord = async (word) => {
    for (let i = 0; i < 5; i++) {
      const cur = await S(`S.enc[${i}]`), want = ALPHA.indexOf(word[i]); let d = (want - cur + 20) % 20; const sel = d <= 10 ? '.kb.up' : '.kb.dn'; if (d > 10) d = 20 - d;
      for (let k = 0; k < d; k++) await clickLoc(knob(i).locator(sel));
    }
  };
  const press = (i) => clickLoc(knob(i).locator('.face'));
  const keys = async (s) => { for (const k of s) await clickLoc(page.locator('#keypad').getByText(k, { exact: true })); };

  await shot('start');
  await tap2(160, 120);                                     // ▶ = briefing
  await tapSel('#arm .lv-cover'); await tapSel('#arm .lv-bat');
  await until(`S.game === 'cal'`); await shot('cal'); await press(4);
  // J1 + one free hint tap (level 1) to prove the '?' icon
  await inPlay('j1'); await page.waitForTimeout(300); await shot('j1');
  await page.waitForFunction(() => !document.getElementById('hintHit')?.classList.contains('off'));
  await clickLoc(page.locator('#hintHit'));
  const hint1 = await S('S.hintsUsed');
  if (hint1 !== 1) throw new Error('hint tap did not count, hintsUsed=' + hint1);

  await setWord(P.j1.word); await press(4);
  await inPlay('j2'); await shot('j2');
  for (let j = 0; j < 5; j++) { await clickLoc(page.locator('.port').nth(P.j2.counts[j] - 1)); await clickLoc(page.locator('.jack').nth(j)); }
  await page.waitForTimeout(150); await shot('j2-done');
  await inPlay('j3');
  for (let r = 0; r < 2; r++) { await until(`S.g.sub === 'input' && S.g.round === ${r}`); if (r === 0) await shot('j3'); for (const n of P.j3.rounds[r]) await press(n); }
  await inPlay('j4'); await shot('j4');
  let pen = await S('S.penalty');
  await clickLoc(page.locator('.jp'));
  const j4pen = await S('S.penalty');
  if (j4pen < pen + 5) throw new Error(`J4 map press did not add 5 s penalty (was ${pen}, now ${j4pen})`);
  const j4eye = await page.evaluate(() => document.getElementById('cyd1')?.dataset.eye);
  await shot('j4-map');
  const pathDirs = await S('E.mazePath(S.P.j4)');
  for (const d of pathDirs) await clickLoc(page.locator(`.jd.${d}`));
  await inPlay('j5'); await page.waitForTimeout(800); await shot('j5');
  await keys(await S('E.j5Code(S.P)')); await keys('#');
  await inPlay('j6'); await setWord('ROGUA'); await shot('j6'); await setWord('ROGUE');
  await inPlay('j7'); await until(`S.g.sub === 'input'`); await shot('j7');
  const wrongJack = P.j7.order[1], wrongPort = P.j2.counts[wrongJack] - 1;
  await clickLoc(page.locator('.jack').nth(wrongJack));
  const j7red = await S('S.g.red === ' + wrongJack + ' || (S.g.replug && S.g.replug.has && S.g.replug.has(' + wrongJack + ')) || S.g.replug?.size > 0');
  if (!j7red) throw new Error(`J7 wrong cut of jack ${wrongJack} was not flagged for replug`);
  await shot('j7-wrong');
  await clickLoc(page.locator('.port').nth(wrongPort)); await clickLoc(page.locator('.jack').nth(wrongJack));
  await until(`S.g.sub === 'input' && (!S.g.replug || S.g.replug.size === 0)`);
  for (const j of P.j7.order) await clickLoc(page.locator('.jack').nth(j));
  await inPlay('call'); await shot('call');
  await inPlay('j8'); await stroke2(160, 24, 160, 220); await page.waitForTimeout(100); await shot('j8-trace'); await stroke2(24, 120, 296, 120);
  const j8Ready = (aligned) => `S.game !== 'j8' || (S.g.sub === 'turns' && S.g.armed && performance.now() >= (S.g.rearmAt || 0) && ${aligned}E.crossAligned(S, performance.now()))`;
  await until(j8Ready(''), 20000);
  if ((await S('S.game')) === 'j8') {
    await until(j8Ready('!'), 20000);
    if ((await S('S.game')) === 'j8') {
      pen = await S('S.penalty');
      await tapSel('#lock0'); await tapSel('#lock1');
      const j8pen = await S('S.penalty');
      if (j8pen < pen + 5) throw new Error(`J8 early/apart keys did not add 5 s penalty (was ${pen}, now ${j8pen})`);
      misses++;
      await shot('j8-miss');
    }
  }
  for (let k = 0; k < 10 && (await S(`S.game`)) === 'j8'; k++) {
    await until(j8Ready(''), 20000);
    if ((await S('S.game')) !== 'j8') break;
    if (k === 0) await shot('j8-cross');
    pen = await S('S.penalty');
    await tapSel('#lock0'); await tapSel('#lock1');
    if ((await S('S.penalty')) > pen) misses++;
  }
  await inPlay('j9'); await shot('j9');
  const twin = await page.evaluate(() => document.getElementById('cyd1')?.dataset.eye);
  if (twin !== 'twin') throw new Error(`J9 6th eye state should be twin, got ${twin}`);
  const own = await page.evaluate(() => [...document.querySelectorAll('#digitHits .hit')].map((el, i) => { const b = el.getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return e === el; }));
  const dw = await page.evaluate(() => [...document.querySelectorAll('#digitHits .hit')].map((el) => Math.round(el.getBoundingClientRect().width * 10) / 10));
  console.log(`  J9 digit hit widths ${dw.join('/')} x h ${(await page.evaluate(() => Math.round(document.querySelector('#digitHits .hit').getBoundingClientRect().height)))} on ${tag}`);
  if (own.some((o) => !o)) throw new Error(`J9 digit hit boxes overlap (centre owned: ${JSON.stringify(own)}) on ${tag}`);
  const trueIdx = P.j9.screen.findIndex((k) => k !== 4);
  const Rt = await S(`E.C.J9_DIGIT_RECTS[${trueIdx}]`);
  pen = await S('S.penalty');
  await tap2(Rt[0] + Rt[2] / 2, Rt[1] + Rt[3] / 2);
  const j9pen = await S('S.penalty');
  if (j9pen < pen + 5) throw new Error(`J9 true-digit tap did not add 5 s penalty (was ${pen}, now ${j9pen})`);
  await shot('j9-wrong');
  const fake = P.j9.screen.indexOf(4), R = await S(`E.C.J9_DIGIT_RECTS[${fake}]`);
  await tap2(R[0] + R[2] / 2, R[1] + R[3] / 2); await page.waitForTimeout(700); await shot('j9-unmasked');
  await keys(await S('E.j9Code(S.P)')); await keys('#');
  await inPlay('j10'); await setWord('EUGOR'); await press(4);
  await until('S.g.step === 1');
  if (MOUSE) {
    await page.waitForFunction(() => {
      const el = document.getElementById('holdHint');
      return el && !el.hidden && /(Click the eye to hold it, then pull TRANSMIT|Touche l.œil pour le tenir, puis tire TRANSMIT)/i.test(el.textContent || '');
    }, null, { timeout: 5000 }).catch(async (err) => {
      const cue = await page.evaluate(() => ({
        hidden: !!document.getElementById('holdHint')?.hidden,
        text: document.getElementById('holdHint')?.textContent || '',
        exists: !!document.getElementById('holdHint'),
        game: window.__case09?.S?.game,
        stage: window.__case09?.S?.stage,
        step: window.__case09?.S?.g?.step,
        holding: window.__case09?.S?.g?.holding,
      }));
      throw new Error(`J10 mouse hold hint missing: ${JSON.stringify(cue)}`);
    });
    const pup = await page.locator('#pupilHit').boundingBox();
    if (!pup) throw new Error('J10 pupil hit missing');
    await page.mouse.click(pup.x + pup.width / 2, pup.y + pup.height / 2);
  } else {
    await page.evaluate(() => { const el = document.getElementById('pupilHit'); el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true })); });
  }
  await until('S.g.step === 2 && S.g.holding', 5000); await shot('j10-hold');
  if (MOUSE) {
    const still = await page.evaluate(() => window.__case09.S.g.holding);
    if (!still) throw new Error('J10 mouse click did not latch the pupil hold');
  }
  await tapSel('#tx .lv-cover'); await tapSel('#tx .lv-bat');
  await until(`S.phase === 'won'`, 10000); await page.waitForTimeout(1500); await shot('end');
  const defused = await page.evaluate(() => document.getElementById('cyd1')?.dataset.eye);
  if (defused !== 'defused') throw new Error(`end eye should be defused, got ${defused}`);
  const res = await S('({ phase: S.phase, penalty: S.penalty, hints: S.hintsUsed, elapsed: S.endElapsed })');
  await assertFit(page, tag + '-end');
  // Errors after Reset are Firefox unloading AudioContext promises; count only play-time ones.
  const playErrors = errors.slice();
  // Replay from the end screen of a normal run (no ?ep=)
  await page.evaluate(() => document.getElementById('btnAgain').click());
  await page.waitForFunction(() => window.__case09 && window.__case09.S.phase !== 'won');
  const after = await page.evaluate(() => ({ url: location.href, phase: window.__case09.S.phase, game: window.__case09.S.game, tm: document.getElementById('tmText')?.textContent }));
  if (/[?&]ep=/.test(after.url)) throw new Error(`replay kept ep in URL: ${after.url}`);
  if (/[?&]seed=\d+/.test(after.url)) throw new Error(`replay kept seed in URL: ${after.url}`);
  if (after.tm !== '12:00') throw new Error(`replay clock shows ${after.tm}`);
  if (after.phase === 'won' || after.game === 'j10') throw new Error(`replay did not restart (phase ${after.phase}, game ${after.game})`);
  await shot('replay');
  await ctx.close();
  return { tag, ...res, misses, hint1, errors: playErrors, shots, j4pen, j4eye, j8misses: misses, eyeEnd: defused, j9twin: twin, replay: after.phase };
}

const srv = await serve();
const chromePath = existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : (existsSync('/opt/google/chrome/chrome') ? '/opt/google/chrome/chrome' : undefined);
const browser = BROWSER === 'firefox'
  ? await firefox.launch()
  : await chromium.launch(process.env.CI ? {} : { executablePath: chromePath });
let fails = 0;
for (const seed of SEEDS) for (const v of VIEWS) {
  const t0 = Date.now();
  try {
    const r = await play(browser, srv.base, seed, v);
    const ok = r.phase === 'won' && r.errors.length === 0 && r.hint1 === 1;
    if (!ok) fails++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${r.tag}: ${r.phase}, clock used ${(r.elapsed / 1000).toFixed(1)} s, penalty ${r.penalty} s (J8 key misses ${r.misses}), hints ${r.hints}, console errors ${r.errors.length}${r.errors.length ? ' ' + JSON.stringify(r.errors.slice(0, 3)) : ''}, ${r.shots} shots, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  } catch (e) { fails++; console.log(`FAIL seed${seed}-${v[0]}: ${e.message.split("\n")[0]} @ ${(e.stack||"").split("\n").filter((l)=>l.includes("v09-fullrun")).slice(0,2).join(" | ")}`); }
}
// 6th-state counterpart: boom must be visually distinct (data-eye=boom) after a time-up
try {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(`${srv.base}case09.html?seed=1&debug=1&fast=1`);
  await page.waitForFunction(() => window.__case09);
  const ev = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
  const g2 = await page.locator('#scr2').boundingBox();
  await page.mouse.click(g2.x + g2.width / 2, g2.y + g2.height / 2);
  await ev('#arm .lv-cover'); await ev('#arm .lv-bat');
  await page.waitForFunction(() => window.__case09.S.armAt);
  await page.evaluate(() => { window.__case09.S.armAt = performance.now() - 721000; });
  await page.waitForFunction(() => window.__case09.S.phase === 'lost');
  await page.waitForTimeout(400);
  const boom = await page.evaluate(() => document.getElementById('cyd1')?.dataset.eye);
  if (boom !== 'boom') throw new Error(`time-up eye should be boom, got ${boom}`);
  await page.screenshot({ path: path.join(OUT, 'boom-eye.png') });
  console.log('PASS boom-eye: data-eye=boom');
  await ctx.close();
} catch (e) { fails++; console.log(`FAIL boom-eye: ${e.message.split('\n')[0]}`); }

await browser.close(); srv.stop();
console.log(`screenshots: ${OUT}`);
console.log(fails ? `V09-FULLRUN FAIL (${fails})` : (MOUSE ? 'V09-FULLRUN-MOUSE PASS' : 'V09-FULLRUN PASS'));
process.exit(fails ? 1 : 0);
