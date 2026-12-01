// Repro du toucher Simon : un appui commencé pendant la lecture ne doit pas compter
// une fois la saisie ouverte (analogue web du double contact firmware).
// Aussi : un petit glissement sur la même prise doit rester cette prise.
import { chromium } from 'playwright';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const base = (arg('--base', 'http://127.0.0.1:8765/')).replace(/\/?$/, '/');
const seed = +arg('--seed', '3');

const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome' });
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
const armed = await p.evaluate(() => {
  const D = window.__entiteDebug;
  if (!D?.state?.running) return { ok: false, why: 'pas armé' };
  return { ok: D.skipTo(3) === true, start: D.run.simon.start, seq: D.run.simon.seq.slice() };
});
if (!armed.ok) { console.log('FAIL  skipTo', armed); process.exit(1); }

const jackCenter = async (s) => p.evaluate((s) => {
  const el = document.querySelector(`#jacks .jack[data-s="${s}"] .plug`) || document.querySelector(`#jacks .jack[data-s="${s}"]`);
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
}, s);

const pointer = async (type, x, y, id = 41) => {
  await p.evaluate(({ type, x, y, id }) => {
    const ev = new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: id, pointerType: 'touch', buttons: type === 'pointerup' ? 0 : 1 });
    const t = type === 'pointerdown' ? document.elementFromPoint(x, y) : window;
    (t || window).dispatchEvent(ev);
    if (type === 'pointerup') window.dispatchEvent(ev);
  }, { type, x, y, id });
};

// ---- 1. appui commencé pendant la lecture, relâché en saisie, sur la 1re couleur
await p.waitForFunction(() => window.__entiteDebug.simon?.phase === 'play', null, { timeout: 20000 });
const first = armed.seq[0];
const c0 = await jackCenter(first);
// attendre près de la fin de lecture (dernier silence) pour tenir à travers la frontière
await p.waitForFunction(() => {
  const D = window.__entiteDebug, S = D.simon;
  if (!S?.tm || S.phase !== 'play') return false;
  const per = (S.tm.step * 8 /* approx */) || 0;
  // plus simple : à partir du 2e tiers de la lecture
  const end = S.t0 + S.len * ((S.tm.real ? (S.tm.step + S.tm.gap) : (S.tm.step + S.tm.gap)));
  // beatMs is on debug
  return true;
});
// pointerdown pendant play, un peu après le début pour être sûr que la phase est play
await p.waitForTimeout(80);
const mid = await p.evaluate(() => ({ ph: window.__entiteDebug.simon.phase, t0: window.__entiteDebug.simon.t0, now: performance.now() }));
await pointer('pointerdown', c0.x, c0.y);
const held = await p.evaluate(() => ({ ph: window.__entiteDebug.simon.phase, drag: !!window.__entiteDebug.drag }));
await p.waitForFunction(() => window.__entiteDebug.simon?.phase === 'input', null, { timeout: 20000 });
await pointer('pointerup', c0.x, c0.y);
const afterUp = await p.evaluate(() => {
  const S = window.__entiteDebug.simon;
  return { ph: S.phase, input: S.input.slice(), errors: S.errors, ignored: S.ignored };
});
// le vrai premier toucher du joueur (même couleur)
await p.evaluate((s) => window.__entiteDebug.simonTouch(s), first);
const afterReal = await p.evaluate(() => {
  const S = window.__entiteDebug.simon;
  return { ph: S.phase, input: S.input.slice(), errors: S.errors };
});

// critère principal : le relâché de l'appui commencé en lecture ne doit rien inscrire
const crossOk = afterUp.errors === 0 && afterUp.input.length === 0 && afterReal.errors === 0 && afterReal.input.length === 1 && afterReal.input[0] === first;
console.log(crossOk
  ? `PASS  frontière lecture→saisie : relâché ignoré, vrai 1er toucher ok  up=${JSON.stringify(afterUp)} real=${JSON.stringify(afterReal)} held=${JSON.stringify(held)} mid=${JSON.stringify(mid)}`
  : `FAIL  frontière lecture→saisie : un appui commencé en lecture a compté ou le 1er toucher a échoué  up=${JSON.stringify(afterUp)} real=${JSON.stringify(afterReal)} held=${JSON.stringify(held)} mid=${JSON.stringify(mid)}`);

// ---- 2. petit glissement (≥10 px) restant sur la même prise, 1re couleur d'un tour neuf
await p.evaluate(() => window.__entiteDebug.skipTo(3));
await p.waitForFunction(() => window.__entiteDebug.simon?.phase === 'input', null, { timeout: 20000 });
const rec = await p.evaluate(() => {
  const D = window.__entiteDebug, S = D.simon;
  const seq = D.run.simon.seq.slice(0, S.len);
  const rev = !!(D.run.simon.lastReversed && S.len === D.run.simon.target);
  return { want: rev ? seq.slice().reverse() : seq, errors: S.errors, ph: S.phase, input: S.input.slice() };
});
const j = rec.want[0];
const box = await jackCenter(j);
// partir du centre, glisser 12 px vers la gauche (reste en général dans la prise, mais passe le seuil de drag)
await pointer('pointerdown', box.x, box.y, 42);
await p.evaluate(({ x, y }) => {
  window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 42, pointerType: 'touch', buttons: 1 }));
}, { x: box.x - 12, y: box.y });
await pointer('pointerup', box.x - 12, box.y, 42);
const afterSlide = await p.evaluate(() => {
  const S = window.__entiteDebug.simon;
  return { ph: S.phase, input: S.input.slice(), errors: S.errors };
});
const slideOk = afterSlide.errors === rec.errors && afterSlide.input[0] === j;
console.log(slideOk
  ? `PASS  glissement 12 px sur la même prise = cette prise  ${JSON.stringify(afterSlide)}`
  : `FAIL  glissement 12 px a mal enregistré  want=${j} avant=${JSON.stringify(rec)} après=${JSON.stringify(afterSlide)}`);

if (errs.length) console.log('pageerror', errs);
await ctx.close();
await b.close();
const ok = crossOk && slideOk;
console.log(ok ? 'SIMON-POINTER PASS' : 'SIMON-POINTER FAIL');
process.exit(ok ? 0 : 1);
