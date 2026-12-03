// tests/v08-fullrun.mjs
// Plays the default-order v0.8 trials on the v0.8 case UI (index.html with #coverArm), using the
// case's own controls. Default: seeds 1 and 3 (portrait 412×915, then landscape 915×412).
// After v0.9 the live index is the v0.9 sim (no #coverArm). This test then serves the frozen
// 0.8.3 tree (commit 881732c / https://passcool17.github.io/entite-mallette-v083/).
// Usage: node tests/v08-fullrun.mjs [seed ...]
//        node tests/v08-fullrun.mjs --seeds 1,3 --root /path/to/v083
//        node tests/v08-fullrun.mjs --seeds 1,3 --base-url http://127.0.0.1:8794/
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
function loadChromium() {
  for (const id of ['playwright', 'playwright-core']) {
    try { return require(id).chromium; } catch { /* next */ }
  }
  throw new Error('playwright introuvable : lancer npm ci (devDependency playwright)');
}
const chromium = loadChromium();
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const V08_FROZEN_SHA = '881732c8ea783cb51e53177204a0b5b50e279179';

function indexIsV08(dir) {
  try { return readFileSync(path.join(dir, 'index.html'), 'utf8').includes('id="coverArm"'); }
  catch { return false; }
}

function materializeFrozenV083() {
  const dest = path.join(REPO_ROOT, 'qa-out/v083-tree');
  if (indexIsV08(dest)) return dest;
  const has = spawnSync('git', ['cat-file', '-e', `${V08_FROZEN_SHA}^{commit}`], { cwd: REPO_ROOT, stdio: 'ignore' });
  if (has.status !== 0) {
    console.log(`git fetch origin ${V08_FROZEN_SHA.slice(0, 7)} (frozen v0.8.3)`);
    const f = spawnSync('git', ['fetch', '--depth=1', 'origin', V08_FROZEN_SHA], { cwd: REPO_ROOT, stdio: 'inherit' });
    if (f.status !== 0) throw new Error(`cannot fetch ${V08_FROZEN_SHA}: need V08_ROOT or --root or --base-url pointing at the 0.8.3 tree`);
  }
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  const arch = spawnSync('git', ['archive', V08_FROZEN_SHA], { cwd: REPO_ROOT, maxBuffer: 64 * 1024 * 1024 });
  if (arch.status !== 0) throw new Error(`git archive ${V08_FROZEN_SHA} failed: ${(arch.stderr || '').toString()}`);
  const tar = spawnSync('tar', ['-C', dest, '-xf', '-'], { input: arch.stdout, maxBuffer: 64 * 1024 * 1024 });
  if (tar.status !== 0) throw new Error(`tar extract failed: ${(tar.stderr || '').toString()}`);
  if (!indexIsV08(dest)) throw new Error(`extracted ${V08_FROZEN_SHA} but index.html has no #coverArm`);
  return dest;
}

function resolveV08Root(explicit) {
  if (explicit) {
    const d = path.resolve(explicit);
    if (!indexIsV08(d)) throw new Error(`--root / V08_ROOT ${d} is not a v0.8 case tree (no #coverArm in index.html)`);
    return d;
  }
  if (indexIsV08(REPO_ROOT)) return REPO_ROOT;
  const dest = materializeFrozenV083();
  console.log(`v08-fullrun  frozen 0.8.3 ${V08_FROZEN_SHA.slice(0, 7)} -> ${dest} (live index is v0.9, no #coverArm)`);
  return dest;
}

function parseArgv(argv) {
  const out = { base: process.env.FULLRUN_BASE || '', root: process.env.V08_ROOT || process.env.FULLRUN_ROOT || '', seeds: [], autoServe: false };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--base-url' || a === '--base') out.base = argv[++i] || '';
    else if (a.startsWith('--base-url=')) out.base = a.slice('--base-url='.length);
    else if (a === '--root') out.root = argv[++i] || '';
    else if (a.startsWith('--root=')) out.root = a.slice('--root='.length);
    else if (a === '--seeds') out.seeds.push(...String(argv[++i] || '').split(/[,\s]+/).filter(Boolean).map(Number));
    else if (a.startsWith('--seeds=')) out.seeds.push(...a.slice('--seeds='.length).split(/[,\s]+/).filter(Boolean).map(Number));
    else if (a === '--serve') out.autoServe = true;
    else if (a.startsWith('-')) { console.error('option inconnue :', a); process.exit(2); }
    else rest.push(a);
  }
  for (const r of rest) {
    if (/^https?:\/\//i.test(r)) { if (!out.base) out.base = r; }
    else if (/^\d+$/.test(r)) out.seeds.push(Number(r));
    else if (!out.base) out.base = r;
  }
  if (!out.seeds.length) out.seeds = [1, 3];
  if (!out.base) out.autoServe = true;
  if (out.base) out.base = out.base.replace(/\/?$/, '/');
  return out;
}

function chromePath() {
  if (process.env.CHROME) return process.env.CHROME;
  if (process.env.CI === 'true' || process.env.CI === '1') return undefined;
  if (existsSync('/opt/google/chrome/chrome')) return '/opt/google/chrome/chrome';
  return undefined;
}

function portOpen(port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port }, () => { s.end(); resolve(true); });
    s.on('error', () => resolve(false));
  });
}

async function startStaticServer(root) {
  let port = Number(process.env.FULLRUN_PORT) || 8794;
  for (let n = 0; n < 20 && await portOpen(port); n++) port++;
  const child = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], {
    cwd: root, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let err = '';
  child.stderr.on('data', (d) => { err += d.toString(); });
  const t0 = Date.now();
  while (Date.now() - t0 < 8000) {
    if (child.exitCode != null) throw new Error(`serveur http arrêté (code ${child.exitCode}) ${err}`);
    if (await portOpen(port)) {
      const base = `http://127.0.0.1:${port}/`;
      console.log(`serveur local        ${base}`);
      return {
        base,
        stop: () => new Promise((resolve) => {
          child.once('exit', () => resolve());
          child.kill('SIGTERM');
          setTimeout(() => { try { child.kill('SIGKILL'); } catch {} resolve(); }, 1500);
        }),
      };
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  try { child.kill('SIGKILL'); } catch {}
  throw new Error('serveur http : délai dépassé');
}

async function play(page, seed) {
  const ev = (f, a) => page.evaluate(f, a);
  const enc = async (i, n) => {
    const bx = await (await page.$(`.enc[data-i="${i}"] .knob`)).boundingBox();
    for (let k = 0; k < n; k++) {
      await page.mouse.click(bx.x + bx.width * 0.88, bx.y + bx.height / 2);
      await page.waitForTimeout(25);
    }
  };
  const press = async (i) => {
    const bx = await (await page.$(`.enc[data-i="${i}"] .knob`)).boundingBox();
    await page.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2);
  };
  const jack = (j) => page.click(`#jacks .jack[data-s="${j}"] .plug`);
  const keys = async () => {
    await page.click('.lock.key[data-key="0"] .lock-btn');
    await page.click('.lock.key[data-key="1"] .lock-btn');
  };
  const kp = async (s) => { for (const k of s) await page.click(`.kp-key[data-k="${k}"]`); };
  const log = [];
  const scrolls = [];

  await page.click('#coverArm');
  await page.waitForTimeout(300);
  await page.click('#leverArm');

  const nTrials = await ev(() => window.__case08.CHAIN.length);
  for (let i = 0; i < nTrials; i++) {
    await page.waitForFunction((i) => window.__case08.R.idx === i && window.__case08.R.phase === 'play' && !window.__case08.G.done, i, { timeout: 15000 });
    const { ep, P } = await ev(() => ({ ep: window.__case08.ep, P: window.__case08.p }));
    const t0 = Date.now();
    await page.waitForTimeout(700);
    try {
      if (ep === 'codebreaker') {
        if (i === 0) {
          await page.click('#coverTx');
          await page.waitForTimeout(200);
          await page.click('#leverTx');
          await page.waitForTimeout(300);
          log.push({ txTrap: await ev(() => window.__case08.G.mistakes) });
        }
        await kp(P.answer + '#');
      } else if (ep === 'liar') {
        await page.click(`#btnHint`);
        await page.waitForTimeout(400);
        await page.click(`.trap[data-i="${P.answer === 'A' ? 0 : 1}"] .trap-door`);
      } else if (ep === 'nextinline') {
        const ci = ['red', 'green', 'blue', 'yellow', 'purple'].indexOf(P.answer.colour);
        await enc(0, P.answer.count);
        await enc(1, ci);
        await press(0);
      } else if (ep === 'jacklogic') {
        for (let j = 0; j < 5; j++) {
          await page.click(`.port-btn[data-c="${P.answer[j]}"]`);
          await jack(j);
          await page.waitForTimeout(80);
        }
      } else if (ep === 'wordlock') {
        const k = P.words.indexOf(P.answer);
        const w0 = k === 0 ? 1 : 0;
        await enc(0, w0);
        await press(0);
        await page.waitForTimeout(300);
        await enc(0, (k - w0 + P.words.length) % P.words.length);
        await press(0);
      } else if (ep === 'barflip') {
        for (let j = 0; j < P.answer.length; j++) {
          for (let n = 0; n < P.answer[j]; n++) {
            await jack(j);
            await page.waitForTimeout(60);
          }
        }
      } else if (ep === 'safecracker') {
        for (let d = 0; d < 3; d++) {
          await enc(d, (P.target[d] - P.start[d] + 20) % 20);
          await press(d);
          await page.waitForTimeout(150);
        }
      } else if (ep === 'simon') {
        for (let r = 0; r < P.rounds.length; r++) {
          await page.waitForFunction((r) => new RegExp(`Round ${r + 1} of .*your turn`, 'i').test(document.getElementById('simon-st')?.textContent || ''), r, { timeout: 15000 });
          for (const j of P.answer[r]) { await jack(j); await page.waitForTimeout(120); }
          await page.waitForTimeout(300);
        }
      } else if (ep === 'gaze') {
        await page.waitForTimeout(3000);
        await kp(P.answer + '#');
      } else if (ep === 'clocklock') {
        // turn both keys just after the last digit becomes the answer (a slow page can miss a 1 s window: retry)
        for (let attempt = 0; attempt < 3; attempt++) {
          await page.waitForFunction((d) => { const s = document.getElementById('tm2').textContent; return +s[s.length - 1] !== d; }, P.answer, { timeout: 15000, polling: 20 });
          await page.waitForFunction((d) => { const s = document.getElementById('tm2').textContent; return +s[s.length - 1] === d; }, P.answer, { timeout: 15000, polling: 20 });
          await keys();
          await page.waitForTimeout(300);
          const moved = await ev((i) => window.__case08.R.idx > i || window.__case08.R.phase === 'end' || window.__case08.R.phase === 'between' || window.__case08.G.done, i);
          if (moved) break;
        }
      } else if (ep === 'lastcut') {
        await page.waitForFunction(() => document.getElementById('c2lc')?.classList.contains('hot'), null, { timeout: 15000, polling: 100 });
        await jack(P.answer.jack);
      } else if (ep === 'handshake') {
        for (const a of P.answer) {
          if (a === 'keys') await keys();
          else if (a === 'cable') await jack(4);
          else if (a === 'knob') await press(4);
          else if (a === 'stick') await page.click('.joy-well');
          else if (a === 'transmit') {
            if (!(await ev(() => window.__case08.R.coverTx))) {
              await page.click('#coverTx');
              await page.waitForTimeout(150);
            }
            await page.click('#leverTx');
          }
          await page.waitForTimeout(250);
        }
      } else {
        throw new Error('épreuve inconnue : ' + ep);
      }
    } catch (e) {
      log.push({ i, ep, err: String(e).slice(0, 240) });
    }
    scrolls.push(await ev(() => ({
      y: document.documentElement.scrollHeight > innerHeight + 1,
      x: document.documentElement.scrollWidth > innerWidth + 1,
    })));
    const ok = await page.waitForFunction((i) => window.__case08.R.idx > i || window.__case08.R.phase === 'end' || window.__case08.R.phase === 'between', i, { timeout: 6000 }).then(() => true, () => false);
    log.push({ i, ep, ok, ms: Date.now() - t0 });
    if (!ok) break;
  }

  await page.waitForFunction(() => window.__case08.ended && !document.getElementById('end').hidden, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(400);
  const ended = await ev(() => window.__case08.ended);
  const endTxt = await ev(() => (document.getElementById('end')?.innerText || '').replace(/\s+/g, ' '));
  return { seed, ended, endTxt, log, nTrials, scrollAny: scrolls.some((s) => s.x || s.y) };
}

const ARGS = parseArgv(process.argv.slice(2));
const sizes = ARGS.seeds.map((s, i) => (i === 0 ? '412x915' : '915x412'));

const v08Root = ARGS.base ? null : resolveV08Root(ARGS.root);
const server = ARGS.autoServe ? await startStaticServer(v08Root) : { base: ARGS.base, stop: async () => {} };
const base = server.base;
let failed = 0;
let browser;
try {
  browser = await chromium.launch({
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-dev-shm-usage'],
    ...(chromePath() ? { executablePath: chromePath() } : {}),
  });
  console.log(`v08-fullrun  base=${base}  graines=${ARGS.seeds.join(',')}  tailles=${sizes.join(', ')}`);
  for (let n = 0; n < ARGS.seeds.length; n++) {
    const seed = ARGS.seeds[n];
    const [W, H] = sizes[n].split('x').map(Number);
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: W < H, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const cons = [];
    page.on('console', (m) => { if (m.type() === 'error') cons.push(m.text()); });
    page.on('pageerror', (e) => cons.push('pageerror ' + e.message));
    await page.addInitScript(() => {
      speechSynthesis.speak = (u) => setTimeout(() => u.onend && u.onend(), 400);
      speechSynthesis.cancel = () => {};
    });
    await page.goto(`${base}index.html?seed=${seed}`, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(800);
    let result;
    try {
      result = await play(page, seed);
    } catch (e) {
      result = { seed, ended: null, endTxt: '', log: [{ err: String(e).slice(0, 300) }], nTrials: 0, scrollAny: false };
    }
    result.size = sizes[n];
    result.cons = cons;
    const nTrials = result.nTrials || 0;
    const win = !!(result.ended && result.ended.win && result.ended.step === nTrials && nTrials > 0);
    const stepsOk = result.log.filter((x) => 'ok' in x).every((x) => x.ok) && result.log.filter((x) => 'ok' in x).length === nTrials;
    const ok = win && stepsOk && !result.scrollAny && cons.length === 0 && !result.log.some((x) => x.err);
    if (!ok) failed++;
    console.log(ok ? 'PASS' : 'FAIL', `graine ${seed} @${sizes[n]}`, JSON.stringify({
      win: result.ended && result.ended.win,
      step: result.ended && result.ended.step,
      time: result.ended && result.ended.used,
      scroll: result.scrollAny,
      cons: cons.length,
      log: result.log,
      endTxt: result.endTxt,
    }));
    await ctx.close();
  }
} finally {
  if (browser) await browser.close();
  await server.stop();
}

console.log(failed ? `V08-FULLRUN FAIL (${failed})` : 'V08-FULLRUN PASS');
process.exit(failed ? 1 : 0);
