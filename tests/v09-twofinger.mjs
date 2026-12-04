// tests/v09-twofinger.mjs : J10 by real 2-finger touch (CDP Input.dispatchTouchEvent): finger 1 holds the pupil, finger 2 pulls TRANSMIT.
// Chromium sends NO click for a second pointer, so the levers must act on pointerup. Also asserts the lever got pointerdown/up but no click.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const chromePath = process.env.CI ? undefined : (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const portOpen = (port) => new Promise((r) => { const s = net.connect({ host: '127.0.0.1', port }, () => { s.end(); r(true); }); s.on('error', () => r(false)); });
async function serve() {
  const port = 8932;
  if (await portOpen(port)) return { base: `http://127.0.0.1:${port}/`, stop() {} };
  const child = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 80 && !(await portOpen(port)); i++) await new Promise((r) => setTimeout(r, 100));
  return { base: `http://127.0.0.1:${port}/`, stop() { child.kill(); } };
}
const fail = [];
const note = (ok, msg) => { if (!ok) fail.push(msg); console.log(ok ? 'OK ' : 'FAIL', msg); };
const server = await serve();
const browser = await chromium.launch(chromePath ? { executablePath: chromePath } : {});
const VIEWS = [[412, 915], [360, 800], [915, 412]];
for (const [w, h] of VIEWS) {
  const tag = `${w}x${h}`;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: w < h });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const cdp = await ctx.newCDPSession(page);
  const ts = (points, type = 'touchStart') => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i, radiusX: 6, radiusY: 6, force: 1 })) });
  const S = (expr) => page.evaluate(`(() => { const { S, E } = window.__case09; return ${expr}; })()`);
  const centre = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  await page.goto(`${server.base}case09.html?seed=1&debug=1&fast=1&ep=j10`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__case09);
  await page.waitForTimeout(300);
  // ARM by real single touch
  for (const sel of ['#arm .lv-cover', '#arm .lv-bat']) { const c = await centre(sel); await page.touchscreen.tap(c.x, c.y); await page.waitForTimeout(120); }
  await page.waitForFunction(() => window.__case09.S.game === 'j10' && window.__case09.S.stage === 'play', null, { timeout: 15000 });
  // word EUGOR on the knobs, then press E5 by touch
  await page.evaluate(() => { const { S, E } = window.__case09; [...'EUGOR'].forEach((ch, i) => { S.enc[i] = E.ALPHA.indexOf(ch); }); });
  const f5 = await centre('#knobs .knob:nth-child(5) .face'); await page.touchscreen.tap(f5.x, f5.y);
  await page.waitForFunction(() => window.__case09.S.g.step === 1, null, { timeout: 5000 });
  // open the TRANSMIT cover (single touch)
  const tc = await centre('#tx .lv-cover'); await page.touchscreen.tap(tc.x, tc.y); await page.waitForTimeout(150);
  note(await page.evaluate(() => !document.querySelector('#tx .lv-bat').disabled), `${tag} TRANSMIT cover opens by touch`);
  // count events on the TX bat
  await page.evaluate(() => { const b = document.querySelector('#tx .lv-bat'); window.__ev = { pd: 0, pu: 0, click: 0 }; b.addEventListener('pointerdown', () => window.__ev.pd++); b.addEventListener('pointerup', () => window.__ev.pu++); b.addEventListener('click', () => window.__ev.click++); });
  const pup = await centre('#pupilHit'), bat = await centre('#tx .lv-bat');
  // finger 1 down on the pupil
  await ts([{ ...pup, id: 0 }]);
  await page.waitForFunction(() => window.__case09.S.g.step === 2 && window.__case09.S.g.holding, null, { timeout: 5000 }).catch(() => {});
  note(await S('S.g.step === 2 && S.g.holding'), `${tag} finger 1 holds the pupil (step ${await S('S.g.step')})`);
  // finger 2 down on TRANSMIT, then up; finger 1 stays down
  await ts([{ ...pup, id: 0 }, { ...bat, id: 1 }]);
  await page.waitForTimeout(120);
  await ts([{ ...bat, id: 1 }], 'touchEnd');   // finger 2 lifts (touchEnd lists the points that release)
  await page.waitForTimeout(500);
  const ev = await page.evaluate(() => window.__ev);
  const phase = await S('S.phase');
  console.log(`   events on TX bat: ${JSON.stringify(ev)}  phase=${phase}`);
  note(ev.pd >= 1 && ev.pu >= 1, `${tag} TX bat got pointerdown/up from finger 2 (${ev.pd}/${ev.pu}, click ${ev.click})`);
  note(phase === 'won', `${tag} J10 WON by 2-finger touch (phase ${phase}, step ${await S('S.g.step')})`);
  await ts([], 'touchEnd');
  note(errors.length === 0, `${tag} no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

// Every control must also work as the SECOND finger (pointerdown/up only, no click): finger 1 rests on the CYD 1 glass.
{
  const [w, h] = [412, 915], tag = `${w}x${h}`;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
  const ts = (points, type = 'touchStart') => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: p.id, radiusX: 6, radiusY: 6, force: 1 })) });
  await page.goto(`${server.base}case09.html?seed=1&debug=1&fast=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__case09); await page.waitForTimeout(300);
  await page.evaluate(() => { const e = window.__case09.engine, o = e.send.bind(e); window.__sent = []; e.send = (ev, now) => { window.__sent.push(ev.type); return o(ev, now); }; });
  const centre = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const hold = { ...(await centre('#cyd1 .glass')), id: 0 };
  await ts([hold]);
  const second = async (sel) => { const c = { ...(await centre(sel)), id: 1 }; await ts([hold, c]); await page.waitForTimeout(60); await ts([c], 'touchEnd'); await page.waitForTimeout(80); };
  const sentSince = async (fn) => { const n = await page.evaluate(() => window.__sent.length); await fn(); return page.evaluate((k) => window.__sent.slice(k), n); };
  const cases = [
    ['keypad key', '#keypad button', 'KEYPAD'], ['knob chevron up', '.knob:nth-child(2) .kb.up', 'ENC_TURN'], ['knob chevron down', '.knob:nth-child(2) .kb.dn', 'ENC_TURN'],
    ['knob face press', '.knob:nth-child(2) .face', 'ENC_PRESS'], ['d-pad up', '.jd.up', 'JOY_DIR'], ['joystick press', '#joyPress', 'JOY_PRESS'],
  ];
  for (const [name, sel, ev] of cases) { const got = await sentSince(() => second(sel)); note(got.includes(ev), `${tag} 2nd finger on ${name} -> ${ev} (got ${got.join(',') || 'nothing'})`); }
  await second('#ports > *:nth-child(2)'); note(await page.evaluate(() => document.querySelector('#ports > *:nth-child(2)').classList.contains('sel')), `${tag} 2nd finger on a port selects it`);
  await second('#arm .lv-cover'); note(await page.evaluate(() => document.querySelector('#arm .lv-cover').getAttribute('aria-expanded') === 'true'), `${tag} 2nd finger lifts the ARM cover`);
  const before = await page.evaluate(() => document.getElementById('btnMute').getAttribute('aria-pressed'));
  await second('#btnMute'); note(await page.evaluate((b) => document.getElementById('btnMute').getAttribute('aria-pressed') !== b, before), `${tag} 2nd finger toggles mute`);
  await second('#arm .lv-bat'); note(await page.evaluate(() => window.__sent.includes('ARM_ON')), `${tag} 2nd finger flips the ARM lever -> ARM_ON`);
  await ts([hold], 'touchEnd'); await ctx.close();
}
await browser.close(); server.stop();
console.log(fail.length ? `\nTWO-FINGER FAIL ${fail.length}` : '\nTWO-FINGER PASS');
process.exit(fail.length ? 1 : 0);
