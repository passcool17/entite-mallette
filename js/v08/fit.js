// Shared by the sandbox and the v0.8 game.
import { G } from './core.js';

// Landscape phones (height ≤ 500 px): the page must never scroll. Try the rule box on the right, then on the left,
// at 3 compaction levels (spacing and text only; buttons stay ≥ 44 px), and keep the first layout that fits.
const LAYOUTS = [['A', 0], ['B', 0], ['A', 1], ['B', 1], ['A', 2], ['B', 2]];
export function fitLandscape() {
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
