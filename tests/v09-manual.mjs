// tests/v09-manual.mjs : 0.9.5 manual + language, in a real browser (phone sizes).
//  - the ? button (chrome) is >= 44 px, not covered, and sits on nothing else, in 412x915, 360x800, 915x412, 870x412
//  - the manual opens on the current challenge, every page is reachable and fits (no sideways scroll, inside the viewport, all buttons >= 44 px)
//  - the clock keeps running while it is open; opening and closing changes no game state
//  - Esc and the close button both return to the same state; keys typed inside the manual do not reach the game
//  - the language switch works live (no reload, game state kept), ?lang=en and the stored choice both work
// usage: node tests/v09-manual.mjs
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ORDER, generate } from '../js/v09/engine.js';
import { pageIds } from '../js/v09/manual.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const chromePath = process.env.CI ? undefined : (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); console.log(c ? 'OK ' : 'FAIL', m); };
const freePort = () => new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const port = await freePort();
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const base = `http://127.0.0.1:${port}/case09.html`;
const browser = await chromium.launch(chromePath ? { executablePath: chromePath } : {});

const rd = (f) => readFileSync(path.join(ROOT, f), 'utf8');
const FR = JSON.parse(rd('strings/v09-fr.json')), EN = JSON.parse(rd('strings/v09-en.json'));
const jackMentions = (s) => [...String(s).matchAll(/\b(?:barre|bar|jack)\s+([1-5])\b/gi)].map((m) => Number(m[1]) - 1);
{
  for (const [name, ex] of [['fr', FR.manual.pages.j7.example], ['en', EN.manual.pages.j7.example]]) {
    const seq = jackMentions(ex);
    let hit = null;
    for (let s = 0; s < 10000 && !hit; s++) {
      const o = generate(s).j7.order;
      for (let n = 2; n <= seq.length; n++) {
        const pre = seq.slice(0, n);
        if (pre.every((v, i) => o[i] === v)) { hit = { seed: s, pre: pre.map((v) => v + 1).join(',') }; break; }
      }
    }
    ok(!hit, `j7 ${name} example is never a real cut-order prefix (seeds 0..9999)${hit ? ` but matches seed ${hit.seed} start ${hit.pre}` : ''}`);
    ok(ex.trim().length > 20, `j7 ${name} example is present`);
  }
}

const ids = pageIds(ORDER);
try {
  for (const [w, h] of [[412, 915], [360, 800], [915, 412], [870, 412]]) {
    const tag = `${w}x${h}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true });
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(`${base}?seed=3&debug=1&mute=1&ep=j3`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__case09 && document.querySelector('#btnManual'), null, { timeout: 8000 });
    await page.waitForTimeout(700);
    const btn = await page.evaluate(() => {
      const b = document.querySelector('#btnManual'), r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const top = document.elementFromPoint(cx, cy);
      const others = [...document.querySelectorAll('.chrome button')].filter((x) => x !== b).map((x) => x.getBoundingClientRect());
      const hit = others.some((o) => !(o.right <= r.left || o.left >= r.right || o.bottom <= r.top || o.top >= r.bottom));
      return { w: r.width, h: r.height, onTop: top === b || b.contains(top), inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, hit, label: b.getAttribute('aria-label') };
    });
    ok(btn.w >= 44 && btn.h >= 44, `${tag}: ? button ${btn.w.toFixed(1)}x${btn.h.toFixed(1)} >= 44`);
    ok(btn.onTop && btn.inView && !btn.hit, `${tag}: ? button reachable, in view, no overlap with the other chrome buttons`);
    ok(/Ouvrir le manuel/.test(btn.label), `${tag}: ? button label in French ("${btn.label}")`);
    const before = await page.evaluate(() => { const { S } = window.__case09; return { game: S.game, stage: S.stage, phase: S.phase, enc: S.enc.join(), tm: document.querySelector('#tmText').textContent }; });
    const step = await page.evaluate(() => document.getElementById('stepId')?.textContent || '');
    if (w === 412 && h === 915) ok(/^Épreuve 3/.test(step) && !/^J3\b/.test(step), `${tag}: step label is French (${JSON.stringify(step)})`);
    await page.click('#btnManual'); await page.waitForTimeout(350);
    const open = await page.evaluate(() => ({ open: document.querySelector('#manual').open, sel: document.querySelector('#manSel').selectedOptions[0]?.textContent, idx: document.querySelector('#manSel').value }));
    ok(open.open, `${tag}: manual opens`);
    ok(Number(open.idx) === ids.indexOf('j3'), `${tag}: opens on the current challenge (${open.sel})`);
    // the clock keeps running (armed run): compare the clock shown in the manual after a pause
    const c1 = await page.evaluate(() => document.querySelector('#manClock').textContent); await page.waitForTimeout(2300);
    const c2 = await page.evaluate(() => document.querySelector('#manClock').textContent);
    ok(c1 !== c2, `${tag}: clock keeps running while the manual is open (${c1} -> ${c2})`);
    // every page reachable and fits
    let worst = null;
    for (let i = 0; i < ids.length; i++) {
      await page.selectOption('#manSel', String(i));
      const m = await page.evaluate(() => {
        const d = document.querySelector('#manual'), r = d.getBoundingClientRect(), b = document.querySelector('#manBody');
        const btns = [...d.querySelectorAll('button, select')].filter((x) => x.getClientRects().length).map((x) => { const q = x.getBoundingClientRect(); return { id: x.id || x.className, w: q.width, h: q.height, inBody: !!x.closest('.man-body'), in: q.left >= -0.5 && q.right <= innerWidth + 0.5 && q.top >= -0.5 && q.bottom <= innerHeight + 0.5 }; });
        const secs = [...b.querySelectorAll('.man-sec')].length;
        return { inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, hs: b.scrollWidth > b.clientWidth + 1, secs, small: btns.filter((x) => x.h < 43.5 || x.w < 43.5), out: btns.filter((x) => !x.in && !x.inBody), title: b.querySelector('h2')?.textContent };
      });
      if (!m.inView || m.hs || m.secs < 6 || m.small.length || m.out.length) worst = { i, ...m };
    }
    ok(!worst, `${tag}: all ${ids.length} pages fit (in view, no sideways scroll, 6 sections, controls >= 44 px)` + (worst ? ' ' + JSON.stringify(worst) : ''));
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    const closed = await page.evaluate(() => ({ open: document.querySelector('#manual').open, focus: document.activeElement?.id }));
    ok(!closed.open && closed.focus === 'btnManual', `${tag}: Esc closes and focus returns to the ? button (${closed.focus})`);
    await page.click('#btnManual'); await page.waitForTimeout(250);
    await page.keyboard.press('5'); await page.keyboard.press('ArrowUp');
    await page.click('#manClose'); await page.waitForTimeout(250);
    const after = await page.evaluate(() => { const { S } = window.__case09; return { game: S.game, stage: S.stage, phase: S.phase, enc: S.enc.join(), open: document.querySelector('#manual').open }; });
    ok(!after.open && after.game === before.game && after.stage === before.stage && after.phase === before.phase && after.enc === before.enc, `${tag}: close button returns to the same game state (${after.game}/${after.stage}, knobs unchanged, keys typed in the manual ignored)`);
    ok(errs.length === 0, `${tag}: no console error${errs.length ? ' ' + errs.join(' | ') : ''}`);
    await ctx.close();
  }

  // language: live switch, no reload, state kept; ?lang=en; stored choice
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(`${base}?seed=3&debug=1&mute=1&ep=j1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__case09 && document.querySelector('#btnManual'), null, { timeout: 8000 }); await page.waitForTimeout(500);
  await page.evaluate(() => { window.__marker = 42; });
  await page.click('#btnManual'); await page.waitForTimeout(250);
  ok(await page.evaluate(() => /Chrono/.test(document.querySelector('.man-clock').textContent)), 'FR manual header');
  await page.click('#manLang'); await page.waitForTimeout(300);
  const en = await page.evaluate(() => ({ lang: document.documentElement.lang, marker: window.__marker, band: document.querySelector('.band-s28').dataset.text, title: document.title, h: document.querySelector('#manBody h2').textContent, stored: localStorage.getItem('entite-mallette.v09.lang'), btn: document.querySelector('#manLang').textContent, plate: document.querySelector('.hatch-plates .plate').textContent, aria: document.querySelector('#btnManual').getAttribute('aria-label') }));
  ok(en.lang === 'en' && en.marker === 42 && en.band === 'DO NOT TRANSMIT BEFORE CORE OPEN' && /Case/.test(en.title) && en.stored === 'en' && en.btn === 'Français' && en.plate === 'HATCH A' && en.aria === 'Open the manual', `live switch to EN, no reload, page kept (${JSON.stringify(en)})`);
  await page.click('#manClose'); await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__case09, null, { timeout: 8000 });
  ok(await page.evaluate(() => document.documentElement.lang === 'en'), 'stored choice (EN) survives a reload');
  await page.goto(`${base}?seed=3&mute=1&lang=fr`, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(800);
  ok(await page.evaluate(() => document.documentElement.lang === 'fr' && document.querySelector('.hatch-plates .plate').textContent === 'TRAPPE A'), '?lang=fr wins over the stored EN choice');
  await page.evaluate(() => localStorage.removeItem('entite-mallette.v09.lang'));
  await page.goto(`${base}?seed=3&mute=1`, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(500);
  ok(await page.evaluate(() => document.documentElement.lang === 'fr'), 'default language is French');
  await ctx.close();

  // Real touch (not mouse click): the dialog must stay open 1 s, and #manSel must not take the leftover click.
  for (const { w, h, q, tag } of [
    { w: 412, h: 915, q: '&ep=j6', tag: 'touch 412x915 j6' },
    { w: 390, h: 844, q: '', tag: 'touch 390x844 menu' },
    { w: 915, h: 412, q: '', tag: 'touch 915x412' },
    { w: 870, h: 412, q: '', tag: 'touch 870x412' },
  ]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(`${base}?seed=3&debug=1&mute=1${q}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__case09 && document.querySelector('#btnManual'), null, { timeout: 8000 });
    await page.waitForTimeout(700);
    await page.evaluate(() => { try { document.getElementById('manual')?.close(); } catch { /* none */ } });
    await page.locator('#btnManual').tap();
    await page.waitForTimeout(1000);
    const st = await page.evaluate(() => {
      const dlg = document.getElementById('manual'), sel = document.getElementById('manSel'), ae = document.activeElement;
      const openSize = sel && sel.size > 1;
      return { open: !!(dlg && dlg.open), focus: ae && ae.id, selFocus: ae === sel, selOpen: !!openSize };
    });
    ok(st.open, `${tag}: dialog stays open 1 s after a real tap (open=${st.open})`);
    ok(!st.selFocus && !st.selOpen, `${tag}: #manSel is not focused or opened after the tap (focus=${st.focus}, open=${st.selOpen})`);
    ok(errs.length === 0, `${tag}: no console error${errs.length ? ' ' + errs.join(' | ') : ''}`);
    await ctx.close();
  }
} finally { await browser.close(); srv.kill(); }
if (fail.length) { console.error(`\n${fail.length} FAIL`); process.exit(1); }
console.log('\nv09-manual: all checks pass');
