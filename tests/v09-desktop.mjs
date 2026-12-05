// Layout letterbox + idle ARM hint. Real mouse (no touch, no el.click) on desktop;
// touch path at 412×915. Usage: node tests/v09-desktop.mjs [--base http://...]
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium, firefox } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = arg('--out', process.env.CI ? path.join(ROOT, 'qa-out/v09-desktop') : '/workspace/qa/entite-mallette/v0.9.2/desktop-bug');
mkdirSync(OUT, { recursive: true });

const SIZES = [
  [412, 915], [915, 412],
  [480, 854], [854, 480],
  [566, 917], [917, 566],
  [768, 1024], [1024, 768],
  [1024, 500],
  [1280, 800], [800, 1280],
  [1920, 1080], [1080, 1920],
];

const portOpen = (port) => new Promise((r) => { const s = net.connect({ host: '127.0.0.1', port }, () => { s.end(); r(true); }); s.on('error', () => r(false)); });
async function serve() {
  const base = arg('--base', ''); if (base) return { base: base.replace(/\/?$/, '/'), stop() {} };
  const port = 8913;
  if (await portOpen(port)) return { base: `http://127.0.0.1:${port}/`, stop() {} };
  const child = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 80 && !(await portOpen(port)); i++) await new Promise((r) => setTimeout(r, 100));
  return { base: `http://127.0.0.1:${port}/`, stop() { child.kill(); } };
}

const chromeOpts = process.env.CI ? {} : { executablePath: existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : (existsSync('/opt/google/chrome/chrome') ? '/opt/google/chrome/chrome' : undefined) };

const mouseClick = async (page, sel) => {
  const b = await page.locator(sel).first().boundingBox();
  if (!b) throw new Error('no box for ' + sel);
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
};

async function layoutCheck(browser, base) {
  const notes = [];
  for (const [w, h] of SIZES) {
    const land = w >= h;
    const [dw, dh] = land ? [915, 412] : [412, 915];
    const s = Math.min((w - 2) / dw, (h - 2) / dh);
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: false });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${base}case09.html?fast=1`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(400);
    const tag = `${w}x${h}`;
    await page.screenshot({ path: path.join(OUT, `after-${tag}.png`) });
    const m = await page.evaluate(() => {
      const se = document.scrollingElement || document.documentElement;
      const stage = document.getElementById('stage');
      const cyd2 = document.querySelector('#cyd2 .glass')?.getBoundingClientRect();
      const arm = document.getElementById('arm')?.getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hit-pad')) || 0;
      const s = parseFloat(document.documentElement.dataset.fit) || 1;
      const p = pad * s;
      const hitBox = (el) => {
        const b = el.getBoundingClientRect();
        return { left: b.left - p, top: b.top - p, right: b.right + p, bottom: b.bottom + p, w: b.width + 2 * p, h: b.height + 2 * p };
      };
      const hits = [...document.querySelectorAll('.port, .jack, .kb, .face, .lv-bat, .lv-cover, .lock, .keypad button, .jd, .jp, .chrome button')].map((el) => {
        const b = hitBox(el);
        return { id: el.id || el.className.toString().trim().slice(0, 32), w: +b.w.toFixed(2), h: +b.h.toFixed(2), ok: b.w + 0.05 >= 44 && b.h + 0.05 >= 44 };
      });
      const base = document.querySelector('.base')?.getBoundingClientRect();
      const keys = [...document.querySelectorAll('.keypad button')].map((el) => {
        const b = el.getBoundingClientRect();
        const midX = b.right - Math.min(4, b.width / 5);
        const midY = b.top + b.height / 2;
        const top = document.elementFromPoint(midX, midY);
        const hit = top && (el === top || el.contains(top) || top === el);
        return { id: el.textContent, right: +b.right.toFixed(1), baseRight: base ? +base.right.toFixed(1) : null, hit, inside: base ? b.right <= base.right - 1 && b.bottom <= base.bottom - 1 && b.left >= base.left + 1 : false };
      });
      return {
        orient: document.documentElement.dataset.orient,
        fit: document.documentElement.dataset.fit,
        hitPad: pad,
        stage: [stage.offsetWidth, stage.offsetHeight],
        scroll: [se.scrollWidth, se.scrollHeight],
        inner: [innerWidth, innerHeight],
        cyd2: cyd2 ? [+cyd2.width.toFixed(1), +cyd2.height.toFixed(1)] : null,
        arm: arm ? [+arm.width.toFixed(1), +arm.height.toFixed(1)] : null,
        hits,
        keys,
        triangle: document.querySelector('#scr2') != null,
      };
    });
    if (errors.length) throw new Error(`layout ${tag} JS error: ${errors[0]}`);
    if (m.orient !== (land ? 'landscape' : 'portrait')) throw new Error(`layout ${tag}: orient ${m.orient}`);
    // v0.9.3: the design box grows (adaptive hit cells, --H = 44 CSS px / scale), so the stage is >= the base design and must fit the viewport once scaled.
    if (m.stage[0] < dw - 1 || m.stage[1] < dh - 1) throw new Error(`layout ${tag}: stage ${m.stage} smaller than design ${dw}x${dh}`);
    if (m.stage[0] * parseFloat(m.fit) > w + 1 || m.stage[1] * parseFloat(m.fit) > h + 1) throw new Error(`layout ${tag}: scaled stage ${m.stage} x ${m.fit} exceeds ${w}x${h}`);
    const overX = m.scroll[0] - w, overY = m.scroll[1] - h;
    if (overX > 1 || overY > 1) throw new Error(`layout ${tag}: scroll ${m.scroll} vs ${w}x${h}`);
    if (!m.cyd2 || m.cyd2[0] < 100 || m.cyd2[1] < 75) throw new Error(`layout ${tag}: CYD2 too small ${m.cyd2}`);
    // landscape phone (<= 500 px tall; 854x480 gets 43.4): the case cannot grow, hits are capped (floor 37 px, same floor as v09-hits.mjs LIMIT); everything else must be >= 44
    const bad = m.hits.filter((x) => !x.ok && !(land && h <= 500 && Math.min(x.w, x.h) >= 37));
    if (bad.length) throw new Error(`layout ${tag}: hits < 44 (s=${s.toFixed(3)}, pad=${m.hitPad}): ${JSON.stringify(bad.slice(0, 6))}`);
    const clipped = (m.keys || []).filter((k) => !k.inside || !k.hit);
    if (clipped.length) throw new Error(`layout ${tag}: keypad clipped by base: ${JSON.stringify(clipped)}`);
    if (land) {
      const box = await page.locator('#scr2').boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(200);
      const over = await page.evaluate(() => {
        const hint = document.getElementById('armHint');
        if (!hint || hint.hidden) return { shown: false };
        const a = hint.getBoundingClientRect(), up = document.querySelector('.jd.up')?.getBoundingClientRect();
        const overlap = up && a.left < up.right && a.right > up.left && a.top < up.bottom && a.bottom > up.top;
        return { shown: true, overlap, hint: [+a.left.toFixed(1), +a.top.toFixed(1), +a.right.toFixed(1), +a.bottom.toFixed(1)], up: up && [+up.left.toFixed(1), +up.top.toFixed(1), +up.right.toFixed(1), +up.bottom.toFixed(1)] };
      });
      if (!over.shown) throw new Error(`layout ${tag}: ARM hint did not show after triangle click`);
      if (over.overlap) throw new Error(`layout ${tag}: ARM hint overlaps dpad up: ${JSON.stringify(over)}`);
    }
    console.log(`PASS layout ${tag}: orient ${m.orient} stage ${m.stage.join('×')} fit ${m.fit} CYD2 ${m.cyd2.join('×')} arm ${m.arm && m.arm.join('×')} hits ${m.hits.length} pad ${m.hitPad}`);
    await ctx.close();
  }
  return notes;
}

async function armHintPath(browserName, launch, base, { w, h, hasTouch, useTouch }) {
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch, isMobile: !!useTouch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}case09.html?seed=1&debug=1&fast=1`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => window.__case09);
  await page.waitForTimeout(300);
  const tag = `${browserName}-${w}x${h}-${useTouch ? 'touch' : 'mouse'}`;

  // triangle / CYD2 must not start the clock
  const box = await page.locator('#scr2').boundingBox();
  if (useTouch) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(250);
  const afterTap = await page.evaluate(() => ({
    hint: !document.getElementById('armHint')?.hidden,
    text: document.getElementById('armHint')?.textContent || '',
    pulse: document.getElementById('arm')?.classList.contains('pulse-arm'),
    arm: window.__case09.S.arm,
    phase: window.__case09.S.phase,
    tm: document.getElementById('tmText')?.textContent,
  }));
  await page.screenshot({ path: path.join(OUT, `arm-hint-${tag}.png`) });
  if (afterTap.arm || afterTap.phase !== 'idle') throw new Error(`${tag}: triangle auto-started (phase ${afterTap.phase})`);
  if (afterTap.tm !== '12:00') throw new Error(`${tag}: clock moved after triangle (${afterTap.tm})`);
  if (!afterTap.hint || !afterTap.pulse) throw new Error(`${tag}: no ARM hint after triangle (hint=${afterTap.hint} pulse=${afterTap.pulse})`);
  if (!/(Lift the blue cover, then flip ARM|Lève le capot bleu, puis bascule ARM)/i.test(afterTap.text)) throw new Error(`${tag}: hint text was ${afterTap.text}`);
  const overJoy = await page.evaluate(() => {
    const a = document.getElementById('armHint')?.getBoundingClientRect();
    const up = document.querySelector('.jd.up')?.getBoundingClientRect();
    if (!a || !up) return false;
    return a.left < up.right && a.right > up.left && a.top < up.bottom && a.bottom > up.top;
  });
  if (overJoy) throw new Error(`${tag}: ARM hint overlaps dpad up`);

  // cover + lever starts the clock
  if (useTouch) {
    const c = await page.locator('#arm .lv-cover').boundingBox();
    await page.touchscreen.tap(c.x + c.width / 2, c.y + c.height / 2);
    await page.waitForTimeout(80);
    const l = await page.locator('#arm .lv-bat').boundingBox();
    await page.touchscreen.tap(l.x + l.width / 2, l.y + l.height / 2);
  } else {
    await mouseClick(page, '#arm .lv-cover');
    await page.waitForTimeout(80);
    await mouseClick(page, '#arm .lv-bat');
  }
  await page.waitForFunction(() => window.__case09.S.arm && window.__case09.S.phase === 'play' && document.getElementById('armHint')?.hidden !== false, null, { timeout: 8000 });
  const started = await page.evaluate(() => ({
    arm: window.__case09.S.arm,
    phase: window.__case09.S.phase,
    hint: document.getElementById('armHint')?.hidden !== false,
    pulse: document.getElementById('arm')?.classList.contains('pulse-arm'),
    game: window.__case09.S.game,
  }));
  if (!started.arm || started.phase !== 'play') throw new Error(`${tag}: ARM did not start the clock (${JSON.stringify(started)})`);
  if (!started.hint) throw new Error(`${tag}: hint line stayed after ARM`);
  await page.screenshot({ path: path.join(OUT, `arm-started-${tag}.png`) });
  if (errors.length) throw new Error(`${tag}: JS error ${errors[0]}`);
  console.log(`PASS arm-hint ${tag}: triangle shows hint, cover+lever starts ${started.game}`);
  await ctx.close();
  await browser.close();
}


const OVERLAP_SIZES = [
  [412, 915], [915, 412], [1024, 500], [1280, 800], [1920, 1080],
];

async function overlapCheck(browser, base) {
  for (const [w, h] of OVERLAP_SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: false });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${base}case09.html?fast=1`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(400);
    const tag = `${w}x${h}`;
    const r = await page.evaluate(() => {
      const box = (el) => {
        const b = el.getBoundingClientRect();
        return { left: +b.left.toFixed(1), top: +b.top.toFixed(1), right: +b.right.toFixed(1), bottom: +b.bottom.toFixed(1) };
      };
      const visible = (el) => {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
        const b = el.getBoundingClientRect();
        return b.width >= 1 && b.height >= 1;
      };
      const hits = (a, b, eps = 1) => a.left < b.right - eps && a.right > b.left + eps && a.top < b.bottom - eps && a.bottom > b.top + eps;
      const label = (el) => ((el.textContent || '').trim() || el.id || el.className.toString()).slice(0, 28);
      const plates = [...document.querySelectorAll('.plate, .silk')].filter(visible);
      const controls = [...document.querySelectorAll('.port, .jack, .kb, .face, .lv-bat, .lv-cover, .lock, .keypad button, .jd, .jp, .chrome button, .plug, .glass')].filter(visible);
      const clashes = [];
      // chevron hit cells (.kb) are invisible and span the whole cell: only the drawn arrow glyph (14x10) counts as visible
      const vbox = (c) => { const b = box(c); if (!c.matches('.kb')) return b; const cx = (b.left + b.right) / 2, cy = (b.top + b.bottom) / 2; return { left: cx - 7, right: cx + 7, top: cy - 5, bottom: cy + 5 }; };
      for (const p of plates) {
        const pb = box(p);
        for (const c of controls) {
          if (p === c || c.contains(p) || p.contains(c)) continue;
          if (hits(pb, vbox(c))) clashes.push({ plate: label(p), control: c.id || c.className.toString().trim().slice(0, 32), plateBox: pb, ctrlBox: vbox(c) });
        }
      }
      const caseEl = document.getElementById('case');
      const caseBox = box(caseEl);
      const chromeHits = [...document.querySelectorAll('.chrome button')].filter(visible).flatMap((btn) => {
        const b = box(btn);
        return hits(b, caseBox) ? [{ id: btn.id, btn: b, case: caseBox }] : [];
      });
      return { clashes: clashes.slice(0, 12), clashCount: clashes.length, chromeHits };
    });
    if (errors.length) throw new Error(`overlap ${tag} JS error: ${errors[0]}`);
    if (r.clashCount) throw new Error(`overlap ${tag}: ${r.clashCount} plate/control intersections: ${JSON.stringify(r.clashes)}`);
    if (r.chromeHits.length) throw new Error(`overlap ${tag}: chrome intersects #case: ${JSON.stringify(r.chromeHits)}`);
    console.log(`PASS overlap ${tag}`);
    await ctx.close();
  }
}

const srv = await serve();
let fails = 0;
const chrome = await chromium.launch(chromeOpts);
try {
  const notes = await layoutCheck(chrome, srv.base);
  if (notes.length) console.log('NOTES:', notes.join(' | '));
  writeFileSync(path.join(OUT, 'layout-notes.txt'), notes.join('\n') + '\n');
} catch (e) { fails++; console.log('FAIL layout:', e.message.split('\n')[0]); }
try {
  await overlapCheck(chrome, srv.base);
} catch (e) { fails++; console.log('FAIL overlap:', e.message.split('\n')[0]); }
await chrome.close();

try {
  await armHintPath('chromium', () => chromium.launch(chromeOpts), srv.base, { w: 1280, h: 800, hasTouch: false, useTouch: false });
} catch (e) { fails++; console.log('FAIL arm-chromium-mouse:', e.message.split('\n')[0]); }

try {
  await armHintPath('chromium', () => chromium.launch(chromeOpts), srv.base, { w: 412, h: 915, hasTouch: true, useTouch: true });
} catch (e) { fails++; console.log('FAIL arm-chromium-touch:', e.message.split('\n')[0]); }

try {
  await armHintPath('firefox', () => firefox.launch(), srv.base, { w: 1280, h: 800, hasTouch: false, useTouch: false });
} catch (e) {
  const msg = e.message.split('\n')[0];
  if (/Executable doesn't exist|browserType.launch/i.test(msg) || /firefox/i.test(msg) && /not found|doesn't exist/i.test(msg)) {
    console.log('SKIP arm-firefox-mouse: Firefox not installed (' + msg + ')');
  } else { fails++; console.log('FAIL arm-firefox-mouse:', msg); }
}

srv.stop();
console.log(fails ? `V09-DESKTOP FAIL (${fails})` : 'V09-DESKTOP PASS');
process.exit(fails ? 1 : 0);
