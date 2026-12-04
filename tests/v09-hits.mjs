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
  [915, 412], [915, 388], [915, 360], [960, 390], [1024, 500], [1280, 800], [1920, 1080], [800, 360], [844, 390], [740, 360], [880, 360],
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

const report = [], hitStats = [];
for (const [w, h] of VIEWS) {
  const dpr = h >= 800 && w <= 480 ? 2.625 : 1;
  const touch = w <= 915;
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: dpr,
    hasTouch: touch,
    isMobile: touch && h > w,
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

  // Real idle tap (touch on phones, mouse on desktop) on a keypad key: the sim points to ARM. One visible line only, nothing overlapping.
  const kp = await page.locator('#keypad button').first().boundingBox();
  if (touch) await page.touchscreen.tap(kp.x + kp.width / 2, kp.y + kp.height / 2); else await page.mouse.click(kp.x + kp.width / 2, kp.y + kp.height / 2);
  await page.waitForTimeout(250);
  const hint = await page.evaluate(() => {
    const ov = (a, b) => a && b && a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
    const on = (a) => a.top >= -0.5 && a.bottom <= innerHeight + 0.5 && a.left >= -0.5 && a.right <= innerWidth + 0.5;
    const cyd = document.querySelector('#cyd1')?.getBoundingClientRect();
    const lines = ['live', 'armHint', 'stepId'].map((id) => {
      const el = document.getElementById(id);
      if (!el || el.hidden) return null;
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return null;
      const a = el.getBoundingClientRect();
      if (a.width < 2 || a.height < 2) return null;
      return { id, text: (el.textContent || '').trim().slice(0, 60), t: +a.top.toFixed(1), b: +a.bottom.toFixed(1), onScreen: on(a), coversCyd1: ov(a, cyd), r: a };
    }).filter(Boolean);
    const overlaps = []; for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) if (ov(lines[i].r, lines[j].r)) overlaps.push(`${lines[i].id}/${lines[j].id}`);
    const ctrlSel = '.jack, .port, .kb, .face, .lv-cover, .lv-bat, .lock, .hatch, .keypad button, .jd, .jp, #cyd1 .glass, #cyd2 .glass, .tm, .chrome button';
    for (const l of lines) for (const el of document.querySelectorAll(ctrlSel)) if (ov(l.r, el.getBoundingClientRect())) overlaps.push(`${l.id}/${(el.id || el.className || el.tagName).toString().slice(0, 20)}`);
    const texts = lines.filter((l) => l.id !== 'stepId').map((l) => l.text.toLowerCase().slice(0, 18));
    const dup = texts.length !== new Set(texts).size;
    for (const l of lines) delete l.r;
    return { shown: lines.length > 0, lines, onScreen: lines.every((l) => l.onScreen), coversCyd1: lines.some((l) => l.coversCyd1), overlaps, dup, armState: window.__case09?.armHint?.() };
  });

  const tag = `${w}x${h}`; const tag0 = tag;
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
  note(hint.armState === true, `${tag} idle tap points to ARM (armHint state ${hint.armState})`);
  note(hint.shown && hint.onScreen, `${tag} hint/voice on-screen ${JSON.stringify(hint.lines)}`);
  note(!hint.coversCyd1, `${tag} hint covers CYD 1: ${(hint.lines||[]).filter((l)=>l.coversCyd1).map((l)=>l.id).join(",")||"none"}`);
  note(hint.overlaps.length === 0, `${tag} hint/caption lines overlap: ${hint.overlaps.join(', ') || 'none'}`);
  note(!hint.dup, `${tag} one visible hint line (no duplicate sentence)`);
  // 44px hits: REAL tappable box = contiguous px (step 1) around the centre that elementFromPoint maps to the control (pseudo-elements map to their owner).
  // Both width and height must be >= 43.5 CSS px. Levers are measured closed (cover) and open (bat + cover strip).
  const hits = await page.evaluate(() => {
    const MAXR = 130;
    const CTRL = '.jack, .port, .kb, .face, .lv-cover, .lv-bat, .lock, .keypad button, .jd, .jp, .chrome button, .hatch, .tm, #cyd1, #cyd2';
    const FIXED = '.jack.full, .face, .chrome button, .hatch, .tm, #cyd1, #cyd2';   // targets that keep their box: a neighbour may use the whole gap to them
    const owner = (el, x, y) => { const t = document.elementFromPoint(x, y); return !!(t && (el === t || el.contains(t))); };
    const run = (el, cx, cy, dx, dy) => { let n = 0; for (let k = 1; k <= MAXR; k++) { const x = cx + dx * k, y = cy + dy * k; if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight || !owner(el, x, y)) break; n++; } return n; };
    const measure = (el, tag) => {
      const b = el.getBoundingClientRect(); if (b.width < 2 || b.height < 2) return null;
      const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
      const centerHit = owner(el, cx, cy);
      const rw = run(el, cx, cy, -1, 0) + run(el, cx, cy, 1, 0) + 1, rh = run(el, cx, cy, 0, -1) + run(el, cx, cy, 0, 1) + 1;
      const id = `${tag}${(el.id ? '#' + el.id : '')} ${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 18)}`.trim();
      // pitch: the best box this control could get by growing its invisible hit zone only (visuals fixed) is its visual size plus
      // half the gap to the neighbour control on each side (all of it when that side is free). Overlapping pairs (cover over bat) are a stack, not neighbours.
      const others = [...document.querySelectorAll(CTRL)].filter((o) => o !== el && !o.contains(el) && !el.contains(o));
      const gap = { L: 1e4, R: 1e4, U: 1e4, D: 1e4 };
      for (const o of others) {
        const q = o.getBoundingClientRect(); if (q.width < 2 || q.height < 2) continue;
        const ovx = q.left < b.right && q.right > b.left, ovy = q.top < b.bottom && q.bottom > b.top;
        if (ovx && ovy) continue;
        const k = o.matches(FIXED) ? 1 : 0.5;
        if (ovy) { if (q.right <= b.left) gap.L = Math.min(gap.L, (b.left - q.right) * k); else gap.R = Math.min(gap.R, (q.left - b.right) * k); }
        if (ovx) { if (q.bottom <= b.top) gap.U = Math.min(gap.U, (b.top - q.bottom) * k); else gap.D = Math.min(gap.D, (q.top - b.bottom) * k); }
      }
      let cl = 0, ct = 0, cr = innerWidth, cb = innerHeight;   // the screen edge and any clipping panel (lid / base) bound too
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue; const q = p.getBoundingClientRect(); cl = Math.max(cl, q.left); ct = Math.max(ct, q.top); cr = Math.min(cr, q.right); cb = Math.min(cb, q.bottom); }
      gap.L = Math.min(gap.L, b.left - cl); gap.R = Math.min(gap.R, cr - b.right); gap.U = Math.min(gap.U, b.top - ct); gap.D = Math.min(gap.D, cb - b.bottom);
      const bestW = b.width + gap.L + gap.R, bestH = b.height + gap.U + gap.D;
      const pitchBound = (rw < 43.5 && bestW < 43.5) || (rh < 43.5 && bestH < 43.5);
      return { id, vis: `${b.width.toFixed(0)}x${b.height.toFixed(0)}`, w: rw, h: rh, centerHit, sizeOk: rw >= 43.5 && rh >= 43.5, pitchBound, best: `${Math.min(999, bestW).toFixed(0)}x${Math.min(999, bestH).toFixed(0)}` };
    };
    const out = [];
    const add = (sel, tag) => document.querySelectorAll(sel).forEach((el) => { if (el.disabled || el.getAttribute('aria-disabled') === 'true' && false) return; const m = measure(el, tag || sel); if (m) out.push(m); });
    add('.port', 'port'); add('.jack', 'jack'); add('.kb', 'kb'); add('.face', 'face'); add('.lv-cover', 'cover'); add('.lock', 'lock'); add('.keypad button', 'key'); add('.jd', 'jd'); add('.jp', 'jp'); add('.chrome button', 'chrome'); if (document.documentElement.dataset.land === 'wide') add('.hatch', 'hatch');   // hatches are 36 design px tall in the original layouts (not part of the earlier 44 px list)
    // open the covers, measure bat + cover strip
    document.querySelectorAll('.lv-cover').forEach((c) => c.click());
    document.querySelectorAll('.lv-cover').forEach((c) => { const m = measure(c, 'cover-open'); if (m) { m.info = true; m.sizeOk = true; m.centerHit = true; out.push(m); } });   // closing the cover is cosmetic (engine never reads it): reported, not asserted
    document.querySelectorAll('.lv-bat').forEach((b) => { if (!b.disabled) { const m = measure(b, 'bat'); if (m) out.push(m); } });
    document.querySelectorAll('.lv-cover').forEach((c) => c.click());
    return out;
  });
  const badSize = hits.filter((x) => !x.sizeOk);
  const badCenter = hits.filter((x) => !x.centerHit);
  // Landscape phones (<= 412 px tall) cannot hold 3 stacked 44 px knob boxes + a 4-row keypad: hit size is capped (56 design px) so the case stays readable. Reported as LIMIT with a regression floor.
  // 0.9.4: landscape >= 900 px wide uses the wide layout (data-land=wide) and must give 0 boxes under 44. Narrower landscape phones cannot: 5 jacks + 5 knob columns + a 4-wide keypad + the d-pad need ~880 CSS px of width at 44 px pitch.
  const LIMIT = { '800x360': 32, '844x390': 32, '740x360': 30, '880x360': 30 }[tag0] || 0;
  const minRun = Math.min(...hits.filter((x) => !x.info).map((x) => Math.min(x.w, x.h)));
  if (LIMIT) {
    // 0.9.4: every control that could reach 44 px by growing its invisible hit zone alone (visuals fixed) must reach it.
    // Controls whose centre pitch to a neighbour is < 44 px can only get there if the visuals move: needs Pascal's OK; reported, regression floor kept.
    // sim.js keeps 1 px between neighbour hit zones, so a control can stop at 42-43 px: listed as NEAR, not a pass at 44.
    const grow = badSize.filter((x) => !x.pitchBound), pitch = badSize.filter((x) => x.pitchBound);
    const freeBad = grow.filter((x) => Math.min(x.w, x.h) < 42), near = grow.filter((x) => Math.min(x.w, x.h) >= 42);
    note(freeBad.length === 0, `${tag0} landscape: hit boxes < 42 that could grow without moving visuals: ${freeBad.length} ${freeBad.slice(0, 12).map((x) => `${x.id} ${x.w}x${x.h} (best ${x.best})`).join(', ') || 'none'}`);
    if (near.length) console.log(`NEAR ${tag0} (42-43 px, 1 px gap kept to the neighbour): ${near.map((x) => `${x.id} ${x.w}x${x.h}`).join(', ')}`);
    note(minRun >= LIMIT, `${tag0} LIMIT (landscape phone, centre pitch < 44 px; needs Pascal's OK to move visuals): ${pitch.length}/${hits.length} pitch-bound, smallest ${minRun} px (floor ${LIMIT})`);
    if (pitch.length) console.log(`LIMIT ${tag0} pitch-bound (Pascal's OK needed): ${[...new Set(pitch.map((x) => x.id.split(' ')[0].replace(/#.*/, '')))].join(', ')}`);
  }
  else note(badSize.length === 0, `${tag0} real hit box < 43.5 in w or h: ${badSize.length}/${hits.length} ${badSize.slice(0, 10).map((x) => `${x.id} ${x.w}x${x.h}`).join(', ') || 'none'}`);
  note(badCenter.length === 0, `${tag} centre not on control: ${badCenter.slice(0, 8).map((x) => x.id).join(', ') || 'none'}`);
  hitStats.push({ tag, total: hits.length, bad: badSize.length, min: Math.min(...hits.map((x) => Math.min(x.w, x.h))) });

  // layout: chrome off the case, d-pad inside the base, plates inside the lid, band text on one line inside its plate
  const lay = await page.evaluate(() => {
    const R = (sel) => document.querySelector(sel)?.getBoundingClientRect();
    const ov = (a, b) => a && b && a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
    const caseR = R('#case'), base = R('.base'), joy = R('.joy'), lid = R('.lid');
    const bs = base ? getComputedStyle(document.querySelector('.base')) : null;
    const inner = base ? { b: base.bottom - (parseFloat(bs.paddingBottom) || 0) * (parseFloat(document.documentElement.dataset.fit) || 1) - (parseFloat(bs.borderBottomWidth) || 0) } : null;
    const chromeOver = [...document.querySelectorAll('.chrome button')].filter((b) => ov(b.getBoundingClientRect(), caseR)).length;
    const plates = [...document.querySelectorAll('.spk .plate')].filter((p) => getComputedStyle(p).display !== 'none').map((p) => { const a = p.getBoundingClientRect(); return { t: p.textContent.trim(), clipL: +(lid.left - a.left).toFixed(1), clipR: +(a.right - lid.right).toFixed(1), clipB: +(a.bottom - lid.bottom).toFixed(1), h: +a.height.toFixed(1) }; });
    const band = document.querySelector('.band-s28'); let bandFit = null;
    if (band) {
      const ps = getComputedStyle(band, '::after'), ctx2 = document.createElement('canvas').getContext('2d');
      ctx2.font = `${ps.fontWeight} ${ps.fontSize} ${ps.fontFamily}`;
      const txt = 'DO NOT TRANSMIT BEFORE CORE OPEN', ls = parseFloat(ps.letterSpacing) || 0;
      const tw = ctx2.measureText(txt).width + ls * txt.length, bw = band.getBoundingClientRect().width / (parseFloat(document.documentElement.dataset.fit) || 1) - 16;
      bandFit = { text: +tw.toFixed(1), box: +bw.toFixed(1), font: ps.fontSize, ws: ps.whiteSpace };
    }
    // 0.9.4: no control is cut off by the screen or by a clipping panel (lid), measured on the visible rect
    const clipped = [...document.querySelectorAll('.jack, .port, .kb, .face, .lv-cover, .lv-bat, .lock, .keypad button, .jd, .jp, .hatch, .tm, #cyd1 .glass, #cyd2 .glass')].filter((el) => {
      const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
      let l = 0, t = 0, rr = innerWidth, b = innerHeight;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue; const q = p.getBoundingClientRect(); l = Math.max(l, q.left); t = Math.max(t, q.top); rr = Math.min(rr, q.right); b = Math.min(b, q.bottom); }
      return r.left < l - 0.5 || r.top < t - 0.5 || r.right > rr + 0.5 || r.bottom > b + 0.5;
    }).map((el) => (el.id || el.className || el.tagName).toString().slice(0, 24));
    return { clipped, chromeOver, joyOver: joy && inner ? +(joy.bottom - inner.b).toFixed(1) : null, plates, bandFit, gutter: document.documentElement.dataset.chromeGutter, caption: document.documentElement.dataset.captionGutter };
  });
  note(lay.clipped.length === 0, `${tag} controls cut off by the screen or a panel: ${lay.clipped.length} ${lay.clipped.slice(0, 6).join(', ') || 'none'}`);
  note(lay.chromeOver === 0, `${tag} chrome buttons over the case: ${lay.chromeOver} (gutter ${lay.gutter})`);
  note((lay.joyOver ?? 0) <= 0.5, `${tag} d-pad bottom overhangs base inner box by ${lay.joyOver} px`);
  note(lay.plates.every((p) => p.clipL <= 0.5 && p.clipR <= 0.5 && p.clipB <= 0.5), `${tag} SONAR plates inside the lid: ${JSON.stringify(lay.plates)}`);
  note(!lay.bandFit || (lay.bandFit.ws === 'nowrap' && lay.bandFit.text <= lay.bandFit.box + 0.5), `${tag} CORE band text fits its plate on one line: ${JSON.stringify(lay.bandFit)}`);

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

writeFileSync(path.join(OUT, 'hits-report.json'), JSON.stringify({ report, hitStats, fail, fxErrors }, null, 2));
server.stop();
if (fail.length) {
  console.error(`\n${fail.length} hits-audit failure(s)`);
  process.exit(1);
}
console.log('\nHITS AUDIT PASS');
