// tests/v09-caption.mjs : 0.9.5 long French captions scroll so the last words are visible
// (412x915, 915x412, 870x412). The brief line is the longest. usage: node tests/v09-caption.mjs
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
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); console.log(c ? 'OK ' : 'FAIL', m); };
const freePort = () => new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const port = await freePort();
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch(chromePath ? { executablePath: chromePath } : {});
try {
  for (const [w, h] of [[412, 915], [915, 412], [870, 412]]) {
    const tag = `${w}x${h}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, reducedMotion: 'no-preference' });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(`http://127.0.0.1:${port}/case09.html?seed=1&debug=1&mute=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__case09, null, { timeout: 8000 });
    await page.waitForTimeout(600);
    await page.evaluate(() => window.__case09.voice.say('brief'));
    await page.waitForTimeout(200);
    const t0 = await page.evaluate(() => {
      const l = document.querySelector('#live'), i = l.querySelector('.cap-in');
      const cs = i ? getComputedStyle(i) : null;
      return { over: l.scrollHeight - l.clientHeight, anim: !!(cs && cs.animationName && cs.animationName !== 'none'), text: (i || l).textContent, accent: /[éèêàçôîùÉÈÀÇ]/.test((i || l).textContent || '') };
    });
    ok(t0.over > 2, `${tag}: brief overflows the caption box (${t0.over} px)`);
    ok(t0.anim, `${tag}: cap-scroll animation is running`);
    ok(/Peu importe ce que tu entends/.test(t0.text) && t0.accent, `${tag}: full FR brief with accents is in the caption`);
    await page.evaluate(() => {
      document.querySelector('#live .cap-in')?.getAnimations().forEach((a) => {
        try { a.currentTime = (a.effect.getComputedTiming().delay || 0) + (a.effect.getComputedTiming().duration || 0); } catch { /* none */ }
      });
    });
    await page.waitForTimeout(60);
    const t1 = await page.evaluate(() => {
      const l = document.querySelector('#live'), i = l.querySelector('.cap-in'), box = l.getBoundingClientRect();
      const range = document.createRange(); range.selectNodeContents(i);
      const rects = [...range.getClientRects()];
      const last = rects[rects.length - 1];
      return { lastIn: last ? last.bottom <= box.bottom + 1.5 : false, ty: getComputedStyle(i).transform };
    });
    ok(t1.lastIn && /matrix\(1, 0, 0, 1, 0, -/.test(t1.ty), `${tag}: after the scroll, the last line is visible (${t1.ty})`);
    ok(errs.length === 0, `${tag}: no console error${errs.length ? ' ' + errs.join(' | ') : ''}`);
    await ctx.close();
  }
} finally { await browser.close(); srv.kill(); }
if (fail.length) { console.error(`\n${fail.length} FAIL`); process.exit(1); }
console.log('\nv09-caption: all checks pass');
