// Entité v0.8 sandbox: play one épreuve alone (sandbox.html?ep=<id>&seed=N, &debug=1 shows the answer).
import { loadStrings, t, h, G, audio, say, wait, stopSpeech, speechToken, eyeSvg, speaker, startTimer, fmt, url } from './core.js';
import { EPS, VIEWS, BATCHES } from './views.js';

const DEMO_SEEDS = [1, 2, 3, 4];
const linkStyle = 'display:inline-grid;place-items:center;text-decoration:none;color:inherit';

async function playIntro() {
  stopSpeech(); const my = speechToken();
  for (const line of G.view.intro(G.p)) {
    if (my !== speechToken() || G.done) return;
    if (line.act) { line.act(); await wait(line.pause || 0); continue; }
    await say(line.text, line.side || null, line.b || line.side || null);
  }
}

function renderGame(ep, seed, debug) {
  const V = VIEWS[ep];
  const g0 = performance.now(), p = EPS[ep].generate(seed);
  Object.assign(G, { ep, seed, debug, view: V, p, genMs: performance.now() - g0, mistakes: 0, done: true, cleanups: [] });
  const T = typeof V.time === 'function' ? V.time(G.p) : V.time; G.time = T;
  document.title = `${t(ep + '.title')} — ${t('app.sandbox')}`;
  const app = document.getElementById('app'); app.replaceChildren();
  app.append(
    h('header', { class: 'top' }, h('span', { class: 'tag' }, t('app.sandbox')), h('h1', {}, t(ep + '.title')), h('span', { class: 'seed' }, t('app.seed', { seed })),
      debug ? h('p', { class: 'dbg', id: 'dbg' }, t('app.debugAnswer', { a: V.answerText(G.p) })) : null,
      h('span', { class: 'tm1637', id: 'tm', role: 'timer', 'aria-label': t('app.timer') }, fmt(T))),
    h('div', { class: 'case ep-' + ep },
      h('section', { class: 'lid', 'aria-label': t('app.lid') },
        speaker('L'),
        h('div', { class: 'screens' },
          h('div', { class: 'cyd1' }, eyeSvg(), h('p', { class: 'voice' }, t(ep + '.voice'))),
          h('div', { class: 'cyd2', 'aria-label': t('app.cyd2') }, V.screen(G.p))),
        speaker('R')),
      ...(() => {   // rule text + headphones note get their own box (left column in landscape → no scroll)
        const ctl = [V.controls(G.p)].flat(Infinity);
        const info = ctl.filter((n) => n.classList?.contains('rule') || n.classList?.contains('hp'));
        return [h('section', { class: 'rulebox', 'aria-label': t('app.rules') }, info),
          h('section', { class: 'base', 'aria-label': t('app.base') }, ctl.filter((n) => !info.includes(n)), h('p', { class: 'msg', id: 'msg' }, ''))];
      })(),
      h('nav', { class: 'actions', 'aria-label': t('app.actions') },
        h('div', { class: 'row' },
          h('button', { class: 'btn ghost', type: 'button', 'aria-label': t('app.replayAria'), onclick: () => { audio(); if (G.done) return; if (V.replay) V.replay(); else playIntro(); } }, t('app.replay')),
          h('a', { class: 'btn ghost', href: url(ep, seed + 1, debug ? '&debug=1' : ''), style: linkStyle }, t('app.otherSeed')),
          h('a', { class: 'btn ghost', href: 'sandbox.html', style: linkStyle }, t('app.back'))))));
  const ov = h('div', { class: 'overlay', id: 'start' },
    h('div', { class: 'card' }, h('h2', {}, t(ep + '.title')), h('p', {}, t(ep + '.rule')),
      t(ep + '.hp') !== ep + '.hp' ? h('p', { class: 'hp' }, t(ep + '.hp')) : null,
      h('p', { class: 'rule' }, t('app.startHint', { s: T })),
      h('button', { class: 'btn primary', type: 'button', onclick: () => { audio(); ov.remove(); startTimer(T); V.onStart?.(G.p); playIntro(); } }, t('app.start'))));
  document.body.append(ov); ov.querySelector('button').focus();
  fitLandscape();
}

// Landscape phones (height ≤ 500 px): the page must never scroll. Try the rule box on the right, then on the left,
// at 3 compaction levels (spacing and text only; buttons stay ≥ 44 px), and keep the first layout that fits.
const LAYOUTS = [['A', 0], ['B', 0], ['A', 1], ['B', 1], ['A', 2], ['B', 2]];
function fitLandscape() {
  const b = document.body, land = matchMedia('(orientation: landscape) and (max-height: 500px)').matches;
  const set = ([l, k]) => { b.classList.remove('lay-A', 'lay-B', 'fit-1', 'fit-2'); if (!land) return; b.classList.add('lay-' + l); if (k) b.classList.add('fit-' + k); b.dataset.fit = l + k; };
  if (!land) { set(['A', 0]); delete b.dataset.fit; return; }
  const over = () => document.documentElement.scrollHeight - innerHeight;
  let best = null;
  for (const L of LAYOUTS) { set(L); const o = over(); if (o <= 0) { G.bay?.draw?.(); return; } if (!best || o < best[1]) best = [L, o]; }
  set(best[0]); b.dataset.fit += ' over' + best[1]; G.bay?.draw?.();
}
let fitRaf = 0;
const refit = () => { cancelAnimationFrame(fitRaf); fitRaf = requestAnimationFrame(fitLandscape); };
addEventListener('resize', refit);
new ResizeObserver(refit).observe(document.documentElement);

function renderIndex() {
  const app = document.getElementById('app'); app.replaceChildren();
  document.title = t('app.title');
  app.append(h('header', { class: 'top' }, h('span', { class: 'tag' }, t('app.sandbox')), h('h1', {}, t('app.title'))),
    h('p', { class: 'rule' }, t('app.pick')),
    ...BATCHES.flatMap((b, i) => [h('h2', { class: 'panel-label' }, t('app.batch', { n: i + 1 })),
      h('ul', { class: 'list' }, b.map((ep) => h('li', {}, h('strong', {}, `${BATCHES.flat().indexOf(ep) + 1}. ${t(ep + '.title')}`), h('span', { class: 'rule' }, t(ep + '.rule')),
        h('div', { class: 'seeds' }, DEMO_SEEDS.map((x) => h('a', { href: url(ep, x) }, t('app.seed', { seed: x })))))))]),
    h('p', { class: 'rule' }, t('app.debugHint')));
}

async function main() {
  await loadStrings();
  const q = new URLSearchParams(location.search);
  const ep = q.get('ep'); const seed = Math.max(0, parseInt(q.get('seed') || '1', 10) || 0);
  if (ep && EPS[ep]) renderGame(ep, seed, q.get('debug') === '1'); else renderIndex();
  window.__sandbox = { G };   // QA hook (read-only use)
}
main();
