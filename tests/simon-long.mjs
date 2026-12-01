// 20+ tours Simon d'affilée, y compris la 1re couleur, plusieurs graines. Usage :
//   node tests/simon-long.mjs --base http://127.0.0.1:8765/ --seeds 0,3,7,18,22
import { chromium } from 'playwright';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const base = (arg('--base', 'http://127.0.0.1:8765/')).replace(/\/?$/, '/');
const seeds = arg('--seeds', '0,3,7,18,22').split(',').map(Number);
const TARGET = Math.max(20, +arg('--rounds', '22'));
const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome' });
const out = [];
let failed = 0;
for (const seed of seeds) {
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(`${base}?debug=1&seed=${seed}&simon=rapide&voix=rapide`, { waitUntil: 'networkidle' });
  await p.click('text=Ouvrir la mallette').catch(() => {});
  await p.waitForTimeout(300);
  const passer = p.getByRole('button', { name: 'Passer' });
  if (await passer.isVisible().catch(() => false)) await passer.click();
  await p.waitForTimeout(200);
  await p.tap('#coverArm').catch(() => {});
  await p.waitForTimeout(80);
  await p.tap('#leverArm').catch(() => {});
  await p.waitForTimeout(400);
  const armed = await p.evaluate(({ n, seed }) => {
    const D = window.__entiteDebug;
    if (!D?.state?.running) return { ok: false, why: 'pas armé', st: D?.state };
    D.run.simon.target = n;
    const seq = D.run.simon.seq;
    let x = (seed ^ 0x51a10) >>> 0;
    while (seq.length < n) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; seq.push(x % 5); }
    return { ok: D.skipTo(3) === true, step: D.state.step, start: D.run.simon.start, target: D.run.simon.target, seqLen: seq.length };
  }, { n: TARGET, seed });
  if (!armed.ok) { failed++; out.push({ seed, ok: false, why: 'skipTo', armed }); await ctx.close(); continue; }
  const log = [];
  let ok = true, why = '';
  for (let r = 0; r < TARGET - armed.start + 1; r++) {
    const w = await p.waitForFunction((round) => {
      const S = window.__entiteDebug.simon;
      return S && S.round === round && S.phase === 'input' ? { len: S.len, input: S.input.slice(), errors: S.errors, wd: S.wd || 0 } : null;
    }, r, { timeout: 20000 }).catch(() => null);
    const snap = w ? await w.jsonValue() : null;
    if (!snap) { ok = false; why = `pas de saisie au tour ${r + 1}`; break; }
    const seq = await p.evaluate((len) => window.__entiteDebug.run.simon.seq.slice(0, len), snap.len);
    const lastRev = await p.evaluate((len) => {
      const D = window.__entiteDebug, S = D.simon;
      return !!(D.run.simon.lastReversed && S.len === D.run.simon.target);
    }, snap.len);
    const want = lastRev ? seq.slice().reverse() : seq;
    // 1re couleur, puis le reste, via l'API (même gestionnaire que le toucher)
    for (let i = 0; i < want.length; i++) {
      const before = await p.evaluate(() => ({ e: window.__entiteDebug.simon.errors, inp: window.__entiteDebug.simon.input.length, ph: window.__entiteDebug.simon.phase }));
      await p.evaluate((s) => window.__entiteDebug.simonTouch(s), want[i]);
      const after = await p.evaluate(() => ({ e: window.__entiteDebug.simon.errors, inp: window.__entiteDebug.simon.input.length, ph: window.__entiteDebug.simon.phase, step: window.__entiteDebug.state.step }));
      if (after.e !== before.e) { ok = false; why = `tour ${r + 1} couleur ${i + 1}/${want.length} (1re=${i === 0}) : erreur en touchant ${want[i] + 1}, voulu ${want.map((x) => x + 1).join('-')} avant=${JSON.stringify(before)} après=${JSON.stringify(after)}`; break; }
    }
    if (!ok) break;
    log.push({ r: r + 1, len: snap.len, first: want[0] + 1, rev: lastRev, wd: snap.wd });
  }
  const fin = await p.evaluate(() => ({ step: window.__entiteDebug.state.step, errors: window.__entiteDebug.simon?.errors, phase: window.__entiteDebug.simon?.phase, wd: window.__entiteDebug.simon?.wd || 0 }));
  if (ok && fin.step < 4) { ok = false; why = `pas passé à l'étape 4 : ${JSON.stringify(fin)}`; }
  if (!ok) failed++;
  out.push({ seed, ok, why, rounds: log.length, fin, errs, armed });
  console.log(ok ? `PASS  graine ${seed}  ${log.length} tours, 1res couleurs ok, erreurs=${fin.errors} filet=${fin.wd}` : `FAIL  graine ${seed}  ${why}`);
  await ctx.close();
}
await b.close();
console.log(failed ? `SIMON-LONG FAIL  ${out.filter((x) => x.ok).length}/${out.length}` : `SIMON-LONG PASS  ${out.length}/${out.length}`);
process.exit(failed ? 1 : 0);
