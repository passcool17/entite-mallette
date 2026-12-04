// tools/rects.mjs <out.json> [viewport WxH ...] : dump the visible rect of every control + the hit-zone (::after) box, for before/after diffs.
import { createRequire } from 'node:module';
import { existsSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2];
const views = process.argv.slice(3).map((v) => v.split('x').map(Number));
const chromePath = existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined;
const port = +(process.env.RECT_PORT || 8931);
const child = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: process.env.RECT_ROOT || ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const b = await chromium.launch(chromePath ? { executablePath: chromePath } : {});
const res = {};
for (const [w, h] of views) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w <= 915 });
  const p = await ctx.newPage();
  await p.goto(`http://127.0.0.1:${port}/case09.html?seed=1&debug=1`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(500);
  res[`${w}x${h}`] = await p.evaluate(() => {
    const sel = '.port, .jack, .kb, .face, .lv-cover, .lv-bat, .lock, .keypad button, .jd, .jp, .hatch, .tm, #cyd1 .glass, #cyd2 .glass, .chrome button, .lid, .base, .bar, .joy, .keypad, .sticker, .plate, .silk, .band-s28, #live, #stepId, .knob, .spk, .bays, .ports, .knobs, .m-left, .m-mid, .deck, .lid-top, .latch, .lid-rec, .wires';
    const o = {}; const cnt = {};
    document.querySelectorAll(sel).forEach((el) => {
      const r = el.getBoundingClientRect(); if (r.width < 1 && r.height < 1) return;
      const base = (el.id ? '#' + el.id : '') + '.' + (el.className?.baseVal ?? el.className).toString().replace(/\s+/g, '.') ;
      const k = base + '|' + (cnt[base] = (cnt[base] || 0) + 1);
      o[k] = [r.left, r.top, r.width, r.height].map((x) => +x.toFixed(2));
    });
    return { fit: document.documentElement.dataset.fit, rects: o };
  });
  await ctx.close();
}
await b.close(); child.kill();
writeFileSync(out, JSON.stringify(res));
console.log('wrote', out, Object.keys(res).join(' '));
