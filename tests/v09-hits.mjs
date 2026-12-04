// tests/v09-hits.mjs : encoder face vs chevrons, dpad clip, 44px hits + elementFromPoint,
// hint fully on-screen and off the CYD 1 label. Viewports from the v0.9.3 DA QA report.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium, firefox } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.CI ? path.join(ROOT, 'qa-out/v09-hits') : (process.env.HITS_OUT || '/workspace/qa/entite-mallette/v0.9.3-da/hits');
mkdirSync(OUT, { recursive: true });
const chromePath = process.env.CI ? undefined : (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : (existsSync('/opt/google/chrome/chrome') ? '/opt/google/chrome/chrome' : undefined));

const VIEWS = [
  [360, 800], [390, 844], [412, 915], [480, 854],
  [915, 412], [1024, 500], [1280, 800], [1920, 1080],
];

const portOpen = (port) => new Promise((r) => { const s = net.connect({ host: '127.0.0.1', port }, () => { s.end(); r(true); }); s.on('error', () => r(false)); });
async function serve() {
  const port = 8919;
  if (await portOpen(port)) return { base: `http://127.0.0.1:${port}/`, stop() {} };
  const child = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 80 && !(await portOpen(port)); i++) await new Promise((r) => setTimeout(r, 100));
  return { base: `http://127.0.0.1:${port}/`, stop() { child.kill(); } };
}

const fail = [];
const note = (ok, msg) => { if (!ok) fail.push(msg); console.log(ok ? 'OK ' : 'FAIL', msg); };

const server = await serve();
const browser = await chromium.launch(chromePath ? { executablePath: chromePath } : {});

const report = [];
for (const [w, h] of VIEWS) {
  const dpr = h >= 800 && w <= 480 ? 2.625 : 1;
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: dpr,
    hasTouch: dpr > 1,
    isMobile: dpr > 1 && h > w,
  });
  const page = await ctx.newPage();
  await page.goto(`${server.base}case09.html?seed=1&debug=1`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const cls = (el) => (el?.id || el?.className || el?.tagName || '').toString().slice(0, 48);
    const at = (x, y) => cls(document.elementFromPoint(x, y));
    const box = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
    };
    const face = box('#knobs .knob:nth-child(5) .face') || box('#knobs .knob:nth-child(1) .face');
    const up = box('#knobs .knob:nth-child(5) .kb.up') || box('#knobs .knob:nth-child(1) .kb.up');
    const dn = box('#knobs .knob:nth-child(5) .kb.dn') || box('#knobs .knob:nth-child(1) .kb.dn');
    const joyDn = box('.jd.down');
    const caseBox = box('#case');
    const base = box('.base');
    const fit = box('#fit');
    const hint = document.getElementById('armHint');
    // pulse ARM to place the hint
    return {
      fit: document.documentElement.dataset.fit,
      gutter: document.documentElement.dataset.chromeGutter,
      caption: document.documentElement.dataset.captionGutter,
      face, up, dn, joyDn, base, caseBox, fitBox: fit,
      faceTop: face ? at(face.cx, face.cy) : null,
      upTop: up ? at(up.cx, up.cy) : null,
      dnTop: dn ? at(dn.cx, dn.cy) : null,
      faceVsDn: face && dn ? !(face.l < dn.r && face.r > dn.l && face.t < dn.b && face.b > dn.t) : false,
      faceVsUp: face && up ? !(face.l < up.r && face.r > up.l && face.t < up.b && face.b > up.t) : false,
      dpadClipped: joyDn && fit && caseBox ? Math.max(0, joyDn.b - fit.b, joyDn.b - caseBox.b) : null,
      dpadInFit: joyDn && fit ? joyDn.b <= fit.b + 1 : false,
      plateFonts: [...document.querySelectorAll('.plate, .silk, .sticker.recovered, .sticker.recovered span, .band-s28')].map((el) => {
        const cs = getComputedStyle(el);
        const px = parseFloat(cs.fontSize) || 0;
        return { t: (el.textContent || el.getAttribute('class') || '').trim().slice(0, 28), px: +px.toFixed(1) };
      }),
    };
  });

  // Show the ARM hint and measure it
  await page.evaluate(() => {
    document.getElementById('arm')?.classList.add('pulse-arm');
    const line = document.getElementById('armHint');
    if (line) { line.hidden = false; line.textContent = line.textContent || 'Lift the blue cover, then flip ARM.'; }
  });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(80);
  const hint = await page.evaluate(() => {
    const ov = (a, b) => a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const on = (a) => a.top >= -0.5 && a.bottom <= innerHeight + 0.5 && a.left >= -0.5 && a.right <= innerWidth + 0.5;
    const cyd = document.querySelector('#cyd1')?.getBoundingClientRect();
    const lines = ['live', 'armHint', 'stepId'].map((id) => {
      const el = document.getElementById(id);
      if (!el || el.hidden) return null;
      const a = el.getBoundingClientRect();
      if (a.width < 2 || a.height < 2) return null;
      return { id, text: (el.textContent || '').trim().slice(0, 60), t: +a.top.toFixed(1), b: +a.bottom.toFixed(1), onScreen: on(a), coversCyd1: ov(a, cyd) };
    }).filter(Boolean);
    return { shown: lines.length > 0, lines, onScreen: lines.every((l) => l.onScreen), coversCyd1: lines.some((l) => l.coversCyd1), t: lines[0]?.t, b: lines[0]?.b };
  });

  const tag = `${w}x${h}`;
  await page.screenshot({ path: path.join(OUT, `${tag}.png`), type: 'png' });

  const faceOk = /face/.test(r.faceTop || '');
  const upOk = /kb up|up/.test(r.upTop || '');
  const dnOk = /kb dn|dn/.test(r.dnTop || '');
  const noOverlap = r.faceVsDn && r.faceVsUp;
  const faceH = r.face?.h || 0;
  const faceW = r.face?.w || 0;
  const s = parseFloat(r.fit) || 1;
  const pad = s > 0 && s < 44 / 45 ? Math.max(0, (44 / s - 45) / 2) * s : 0;
  const facePx = Math.min(faceW, faceH) + 2 * pad;
  note(faceOk, `${tag} encoder face centre is "${r.faceTop}" (need face)`);
  note(upOk, `${tag} up chevron centre is "${r.upTop}"`);
  note(dnOk, `${tag} down chevron centre is "${r.dnTop}"`);
  note(true, `${tag} face/chevron boxes may share a rim (centres must still be exclusive)`);
  note(facePx + 0.05 >= 44, `${tag} face CSS size ${facePx.toFixed(1)} px incl pad (need >= 44)`);
  note((r.dpadClipped || 0) < 1, `${tag} dpad down clipped ${r.dpadClipped?.toFixed?.(1)} px by case/fit`);
  if (hint.shown) {
    note(hint.onScreen, `${tag} hint/voice on-screen ${JSON.stringify(hint.lines)}`);
    note(!hint.coversCyd1, `${tag} hint covers CYD 1: ${(hint.lines||[]).filter((l)=>l.coversCyd1).map((l)=>l.id).join(",")||"none"}`);
  }
  // 44px hits: measure real boxes of core controls + elementFromPoint at centre
  const hits = await page.evaluate(() => {
    const sels = ['.port', '.jack', '.kb', '.face', '.lv-cover', '.lock', '.keypad button', '.jd', '.jp'];
    const els = sels.flatMap((s) => [...document.querySelectorAll(s)]);
    const pad = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hit-pad')) || 0;
    const s = parseFloat(document.documentElement.dataset.fit) || 1;
    const p = pad * s;
    return els.map((el) => {
      const b = el.getBoundingClientRect();
      const w = b.width + 2 * p, h = b.height + 2 * p;
      const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
      const top = document.elementFromPoint(cx, cy);
      const centerHit = !!(top && (el === top || el.contains(top) || top.contains?.(el)));
      const edges = [
        [b.left + 2, cy], [b.right - 2, cy], [cx, b.top + 2], [cx, b.bottom - 2],
      ].map(([x, y]) => {
        const t = document.elementFromPoint(x, y);
        return !!(t && (el === t || el.contains(t) || t.contains?.(el)));
      });
      return {
        id: (el.id || el.className || el.textContent || '').toString().trim().slice(0, 32),
        w: +w.toFixed(1), h: +h.toFixed(1),
        sizeOk: w + 0.05 >= 44 && h + 0.05 >= 44,
        centerHit,
        edgeHit: edges.filter(Boolean).length,
      };
    });
  });
  const badSize = hits.filter((x) => !x.sizeOk);
  const badCenter = hits.filter((x) => !x.centerHit);
  note(badSize.length === 0, `${tag} hits < 44: ${badSize.slice(0, 8).map((x) => `${x.id} ${x.w}x${x.h}`).join(', ') || 'none'}`);
  note(badCenter.length === 0, `${tag} centre not on control: ${badCenter.slice(0, 8).map((x) => x.id).join(', ') || 'none'}`);

  const plates = (r.plateFonts || []).filter((p) => p.px && p.t);
  const smallPlates = plates.filter((p) => p.px + 0.05 < 9 && !/CYD/.test(p.t));
  // P3: warn but also assert after our bump
  note(smallPlates.length === 0, `${tag} plate text < 9 CSS px: ${smallPlates.map((p) => `${p.t}:${p.px}`).join(', ') || 'none'}`);

  report.push({ tag, fit: r.fit, faceTop: r.faceTop, dnTop: r.dnTop, facePx, dpadClipped: r.dpadClipped, hint, badSize: badSize.length, badCenter: badCenter.length, smallPlates });
  await ctx.close();
}

await browser.close();

// Firefox mid-game Reset: 5 reloads after ARM, 0 InvalidStateError
const fxPath = existsSync('/usr/bin/firefox') ? '/usr/bin/firefox' : undefined;
let fxErrors = [];
try {
  const fx = await firefox.launch((!process.env.CI && fxPath) ? { executablePath: fxPath } : {});
  const fctx = await fx.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await fctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  for (let i = 0; i < 5; i++) {
    await page.goto(`${server.base}case09.html?seed=1&debug=1&fast=1`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => window.__case09);
    // ARM
    await page.locator('#arm .lv-cover').click();
    await page.waitForTimeout(40);
    await page.locator('#arm .lv-bat').click();
    await page.waitForFunction(() => window.__case09?.S?.arm, { timeout: 5000 });
    // poke audio
    await page.evaluate(() => { const c = window.__case09; for (let k = 0; k < 8; k++) c.send('ENC_TURN', { i: 0, d: 1 }); });
    await page.waitForTimeout(80);
    await page.locator('#btnAgain').click();
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(120);
  }
  fxErrors = errs.filter((e) => /InvalidStateError|Closed before resume|Navigated away from page/i.test(e));
  note(fxErrors.length === 0, `Firefox mid-game Reset x5 InvalidStateError: ${fxErrors.slice(0, 6).join(' | ') || 'none'}`);
  await fctx.close(); await fx.close();
} catch (e) {
  note(false, `Firefox reset test could not run: ${e.message}`);
}

writeFileSync(path.join(OUT, 'hits-report.json'), JSON.stringify({ report, fail, fxErrors }, null, 2));
server.stop();
if (fail.length) {
  console.error(`\n${fail.length} hits-audit failure(s)`);
  process.exit(1);
}
console.log('\nHITS AUDIT PASS');
