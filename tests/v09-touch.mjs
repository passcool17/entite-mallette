// tests/v09-touch.mjs : real-touch audit (Playwright touchscreen / CDP, not el.click / mouse)
// 412x915, DPR 2.625, Android Chrome UA, hasTouch+isMobile.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.CI ? path.join(ROOT, 'qa-out/v09-touch') : (process.env.TOUCH_OUT || '/workspace/qa/entite-mallette/v0.9.3-da/touch');
mkdirSync(OUT, { recursive: true });
const UA = 'Mozilla/5.0 (Linux; Android 13; SM-G990B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const chromePath = process.env.CI ? undefined : (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : (existsSync('/opt/google/chrome/chrome') ? '/opt/google/chrome/chrome' : undefined));

const portOpen = (port) => new Promise((r) => { const s = net.connect({ host: '127.0.0.1', port }, () => { s.end(); r(true); }); s.on('error', () => r(false)); });
async function serve() {
  const port = 8918;
  if (await portOpen(port)) return { base: `http://127.0.0.1:${port}/`, stop() {} };
  const child = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 80 && !(await portOpen(port)); i++) await new Promise((r) => setTimeout(r, 100));
  return { base: `http://127.0.0.1:${port}/`, stop() { child.kill(); } };
}

const CONTROLS = [
  { id: 'armCover', sel: '#arm .lv-cover' },
  { id: 'txCover', sel: '#tx .lv-cover' },
  { id: 'txBat', sel: '#tx .lv-bat' },
  { id: 'portB1', sel: '.port[data-port="0"]' },
  { id: 'jack1', sel: '.jack[data-jack="0"]' },
  { id: 'encUp1', sel: '#knobs .knob:nth-child(1) .kb.up' },
  { id: 'encFace1', sel: '#knobs .knob:nth-child(1) .face' },
  { id: 'encDn1', sel: '#knobs .knob:nth-child(1) .kb.dn' },
  { id: 'keyI', sel: '#lock0' },
  { id: 'keyII', sel: '#lock1' },
  { id: 'hatchA', sel: '#hatchA' },
  { id: 'hatchB', sel: '#hatchB' },
  { id: 'keypad_5', key: '5' },
  { id: 'dpadUp', sel: '.jd.up' },
  { id: 'dpadCentre', sel: '#joyPress' },
  { id: 'cyd2', sel: '#scr2' },
  { id: 'sound', sel: '#btnMute' },
];

const fail = [];
const note = (ok, msg) => { if (!ok) fail.push(msg); console.log(ok ? 'OK ' : 'FAIL', msg); };

async function boxOf(page, ctrl) {
  if (ctrl.key) {
    return page.evaluate((k) => {
      const b = [...document.querySelectorAll('#keypad button')].find((el) => el.textContent === k);
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    }, ctrl.key);
  }
  return page.locator(ctrl.sel).first().boundingBox();
}

async function hitTop(page, x, y) {
  return page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    if (!el) return { top: null, feel: false };
    return {
      top: el.id || el.className?.toString?.().slice(0, 60) || el.tagName,
      tag: el.tagName,
      pe: getComputedStyle(el).pointerEvents,
      feel: !!(el.closest?.('.feel-press, .feel-wiggle, .feel-flash') || el.classList.contains('feel-press') || el.classList.contains('feel-wiggle') || el.classList.contains('feel-flash')),
    };
  }, { x, y });
}

async function pressAndFeel(page, x, y) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  await page.waitForTimeout(50);
  const mid = await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    const felt = document.querySelector('.feel-press, .feel-wiggle, .feel-flash');
    const hint = !document.getElementById('armHint')?.hidden;
    return {
      top: el ? (el.id || el.className?.toString?.().slice(0, 60) || el.tagName) : null,
      felt: !!(felt),
      feltClass: felt ? felt.className.toString().slice(0, 80) : '',
      hint,
    };
  }, { x, y });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach().catch(() => {});
  await page.waitForTimeout(40);
  return mid;
}

const server = await serve();
const browser = await chromium.launch(chromePath ? { executablePath: chromePath } : {});
const ctx = await browser.newContext({
  viewport: { width: 412, height: 915 },
  deviceScaleFactor: 2.625,
  hasTouch: true,
  isMobile: true,
  userAgent: UA,
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

async function open(pathSuffix) {
  await page.goto(`${server.base}${pathSuffix}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => window.__case09 || document.getElementById('case'), { timeout: 15000 });
  await page.waitForTimeout(200);
}

await open('case09.html?seed=1&debug=1');

const env = await page.evaluate(() => ({
  sha: document.getElementById('buildId')?.textContent || '',
  ta: getComputedStyle(document.getElementById('case')).touchAction,
  us: getComputedStyle(document.getElementById('case')).userSelect,
  sw: !!navigator.serviceWorker?.controller,
}));
note(!!env.sha && env.sha !== '', `visible build id: "${env.sha}"`);
note(env.ta === 'manipulation', `case touch-action is ${env.ta}`);
note(env.us === 'none', `case user-select is ${env.us}`);
note(!env.sw, `no service worker controller on this origin`);

// Encoder face centre must be the face, not the down chevron
const face = await page.locator('#knobs .knob:nth-child(1) .face').boundingBox();
const faceHit = await hitTop(page, face.x + face.width / 2, face.y + face.height / 2);
note(/face/.test(faceHit.top || ''), `encoder face centre top=${faceHit.top}`);

const rows = [];
async function audit(state, skip = []) {
  for (const ctrl of CONTROLS) {
    if (skip.includes(ctrl.id)) continue;
    const box = await boxOf(page, ctrl);
    if (!box) { rows.push({ id: ctrl.id, state, works: 'no', reason: 'no box' }); continue; }
    const x = box.x + box.width / 2, y = box.y + box.height * (ctrl.id.startsWith('encDn') ? 0.8 : 0.5);
    const beforeHit = await hitTop(page, x, y);
    const mid = await pressAndFeel(page, x, y);
    const after = await page.evaluate(() => ({
      hint: !document.getElementById('armHint')?.hidden,
      hatchWiggle: !!(document.querySelector('.hatch.feel-wiggle, .hatch.wiggle')),
      enc: [...document.querySelectorAll('#knobs .face')].map((f) => f.textContent).join(''),
      ports: [...document.querySelectorAll('.port')].map((el) => el.className),
      feltLeft: !!document.querySelector('.feel-press, .feel-wiggle, .feel-flash'),
    }));
    const works = mid.felt || mid.hint || after.hint ? 'works' : 'no';
    rows.push({ id: ctrl.id, state, works, top: beforeHit.top, felt: mid.felt, feltClass: mid.feltClass, hint: mid.hint || after.hint, x, y });
  }
}

await page.screenshot({ path: path.join(OUT, '05-idle-fixed-before.png') });
await audit('idle', ['txBat']); // cover must open first; we still tap txCover
await page.screenshot({ path: path.join(OUT, '06-idle-fixed-after.png') });

// ARM with real touch
await open('case09.html?seed=1&debug=1');
const armCover = await page.locator('#arm .lv-cover').boundingBox();
await page.touchscreen.tap(armCover.x + armCover.width / 2, armCover.y + armCover.height / 2);
await page.waitForTimeout(80);
const armBat = await page.locator('#arm .lv-bat').boundingBox();
await page.touchscreen.tap(armBat.x + armBat.width / 2, armBat.y + armBat.height / 2);
await page.waitForFunction(() => window.__case09?.S?.arm, { timeout: 5000 });
await page.waitForTimeout(300);
const afterArm = await page.evaluate(() => ({
  arm: window.__case09.S.arm, game: window.__case09.S.game, stage: window.__case09.S.stage,
  live: document.getElementById('live')?.textContent || '',
  liveHidden: !!document.getElementById('live')?.hidden,
  step: document.getElementById('stepId')?.textContent || '',
  stepHidden: !!document.getElementById('stepId')?.hidden,
}));
note(afterArm.arm === true, `ARM via touch starts play (game=${afterArm.game})`);
note(!afterArm.liveHidden && afterArm.live.length > 0, `spoken line visible after ARM: "${afterArm.live.slice(0, 80)}"`);
note(!afterArm.stepHidden && /CAL|J1|ARM|Épreuve|Challenge|Mise en route|Start-up|Appel|Call/.test(afterArm.step), `step visible: "${afterArm.step}"`);
await page.screenshot({ path: path.join(OUT, '07-after-arm-fixed.png') });

await audit('after-ARM', []);
await page.screenshot({ path: path.join(OUT, '08-after-arm-taps-fixed.png') });

// Empty jack wiggle (no port selected): clear selection first
await page.evaluate(() => { /* selPort is module-private; tap a jack with none selected after toggling */ });
const jack2 = await page.locator('.jack[data-jack="1"]').boundingBox();
const jmid = await pressAndFeel(page, jack2.x + jack2.width / 2, jack2.y + jack2.height / 2);
note(jmid.felt, `jack without a selected port still feels (${jmid.feltClass})`);

// Hatch wiggle
const hatch = await page.locator('#hatchA').boundingBox();
const hmid = await pressAndFeel(page, hatch.x + hatch.width / 2, hatch.y + hatch.height / 2);
note(hmid.felt, `hatch A wiggles on touch (${hmid.feltClass})`);

// Key I (disabled until hatch) still feels
const keyI = await page.locator('#lock0').boundingBox();
const kmid = await pressAndFeel(page, keyI.x + keyI.width / 2, keyI.y + keyI.height / 2);
note(kmid.felt, `key I feels when hatch is closed (${kmid.feltClass})`);

// Keypad feel
const k5 = await boxOf(page, { key: '5' });
const p5 = await pressAndFeel(page, k5.x + k5.width / 2, k5.y + k5.height / 2);
note(p5.felt, `keypad 5 press feel (${p5.feltClass})`);

// Swipe encoder face turns a letter
const enc0 = await page.evaluate(() => window.__case09.S.enc[0]);
const cdp = await page.context().newCDPSession(page);
const faceNow = await page.locator('#knobs .knob:nth-child(1) .face').boundingBox();   // re-measure: ARM may have refitted the stage
const sx = faceNow.x + faceNow.width / 2, sy = faceNow.y + faceNow.height * 0.9, ey = faceNow.y - faceNow.height * 0.6;   // swipe UP = letter up (down from A would clamp)
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy, id: 1 }] });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx, y: (sy + ey) / 2, id: 1 }] });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx, y: ey, id: 1 }] });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await page.waitForTimeout(120);
const enc1 = await page.evaluate(() => window.__case09.S.enc[0]);
note(enc0 !== enc1, `swipe on encoder face turns letter (${enc0} -> ${enc1})`);

// Overlays must not swallow (plates/stickers pointer-events none)
const swallow = await page.evaluate(() => {
  const bad = [];
  for (const el of document.querySelectorAll('.sticker, .plate, .silk, .band-s28, .latch, .wires, .hatch-plates, .lv-plate, #live, #armHint, #holdHint, #stepId')) {
    const cs = getComputedStyle(el);
    if (cs.pointerEvents !== 'none' && !el.hidden && cs.display !== 'none') bad.push(el.id || el.className.toString().slice(0, 40));
  }
  return bad;
});
note(swallow.length === 0, `DA layers pointer-events none (offenders: ${swallow.join(', ') || 'none'})`);
const cover = await page.evaluate(() => {
  const live = document.getElementById('live');
  const a = live.getBoundingClientRect();
  const overlap = (x, y) => x.left < y.right - 0.5 && x.right > y.left + 0.5 && x.top < y.bottom - 0.5 && x.bottom > y.top + 0.5;
  const hit = [...document.querySelectorAll('.jack, .port, .kb, .face, .lv-cover, .lv-bat, .lock, .hatch, .keypad button, .jd, .jp, #cyd1 .glass, #cyd2 .glass, .tm, .chrome button')].filter((el) => overlap(a, el.getBoundingClientRect())).map((el) => (el.id || el.className || el.tagName).toString().slice(0, 24));
  return { hidden: live.hidden, live: { t: a.top, b: a.bottom, l: a.left, r: a.right }, overControls: hit, inView: a.top >= 0 && a.bottom <= innerHeight && a.left >= 0 && a.right <= innerWidth };
});
note(cover.overControls.length === 0 && cover.inView, `voice line covers no control and is on screen: ${JSON.stringify(cover)}`);


const idleNo = rows.filter((r) => r.state === 'idle' && r.works === 'no').map((r) => r.id);
const playNo = rows.filter((r) => r.state === 'after-ARM' && r.works === 'no').map((r) => r.id);
note(idleNo.length === 0, `idle local feel missing: ${idleNo.join(', ') || 'none'}`);
note(playNo.length === 0, `after-ARM local feel missing: ${playNo.join(', ') || 'none'}`);
note(errors.length === 0, `console pageerrors: ${errors.join(' | ') || 'none'}`);

writeFileSync(path.join(OUT, 'touch-audit-fixed.json'), JSON.stringify({ env, afterArm, rows, idleNo, playNo, errors, fail }, null, 2));
console.log('\nTABLE');
for (const r of rows) console.log(`${r.state.padEnd(10)} ${r.id.padEnd(12)} ${r.works.padEnd(6)} top=${r.top} felt=${r.felt} hint=${r.hint}`);

await ctx.close();
await browser.close();
server.stop();
if (fail.length) {
  console.error(`\n${fail.length} touch audit failure(s)`);
  process.exit(1);
}
console.log('\nTOUCH AUDIT PASS');
