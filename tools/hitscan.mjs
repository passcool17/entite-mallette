// tools/hitscan.mjs <root> <WxH ...> : real tappable box (contiguous px that elementFromPoint maps to the control, step 1) of every control.
// Prints per size: data-land, controls under 44 px in width or height, smallest box, clipped controls, zone overlaps (a point owned by two controls is impossible, so overlap = a control whose centre is owned by another one).
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = process.argv[2];
const views = process.argv.slice(3).map((v) => v.split('x').map(Number));
const port = 8951;
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const b = await chromium.launch(existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
for (const [w, h] of views) {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true });
  const p = await c.newPage();
  await p.goto(`http://127.0.0.1:${port}/case09.html?seed=1&debug=1`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(600);
  const r = await p.evaluate(() => {
    const CTRL = '.jack, .port, .kb, .face, .lv-cover, .lv-bat, .lock, .keypad button, .jd, .jp, .chrome button, .hatch, .tm, #cyd1, #cyd2';
    const owner = (el, x, y) => { const t = document.elementFromPoint(x, y); return !!(t && (el === t || el.contains(t))); };
    const run = (el, cx, cy, dx, dy) => { let n = 0; for (let k = 1; k <= 130; k++) { const x = cx + dx * k, y = cy + dy * k; if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight || !owner(el, x, y)) break; n++; } return n; };
    document.querySelectorAll('.lv-cover').forEach((c) => c.click());   // open the covers so the levers (bat) are reachable, as the audit does
    const out = []; let overlap = 0, clipped = 0, clock = '';
    document.querySelectorAll(CTRL).forEach((el) => {
      const b = el.getBoundingClientRect(); if (b.width < 2 || b.height < 2) return;
      const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
      if (el.matches('.lv-cover')) return;   // opened cover: cosmetic strip, the bat under it is the control
      if (el.matches('.tm')) { clock = `${run(el, cx, cy, -1, 0) + run(el, cx, cy, 1, 0) + 1}x${run(el, cx, cy, 0, -1) + run(el, cx, cy, 0, 1) + 1}`; return; }   // the clock is a display (reported apart)
      if (!owner(el, cx, cy)) overlap++;
      if (b.left < -0.5 || b.top < -0.5 || b.right > innerWidth + 0.5 || b.bottom > innerHeight + 0.5) clipped++;
      const rw = run(el, cx, cy, -1, 0) + run(el, cx, cy, 1, 0) + 1, rh = run(el, cx, cy, 0, -1) + run(el, cx, cy, 0, 1) + 1;
      out.push({ id: (el.id ? '#' + el.id : '') + '.' + String(el.className?.baseVal ?? el.className).split(/\s+/)[0] + ' ' + (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 14), rw, rh });
    });
    const bad = out.filter((x) => x.rw < 43.5 || x.rh < 43.5);
    return { land: document.documentElement.dataset.land || '-', total: out.length, bad: bad.length, min: Math.min(...out.map((x) => Math.min(x.rw, x.rh))), overlap, clipped, clock, worst: bad.sort((a, b) => Math.min(a.rw, a.rh) - Math.min(b.rw, b.rh)).slice(0, 3).map((x) => `${x.id} ${x.rw}x${x.rh}`) };
  });
  console.log(`${w}x${h}`, JSON.stringify(r));
  await c.close();
}
await b.close(); srv.kill();
