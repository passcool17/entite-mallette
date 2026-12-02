// Épreuve 15 « Blackout Maze » : a 5×5 maze is shown for 3 s on CYD2, then goes dark. Joystick moves the dot.
// A bump into a wall flashes that wall; side walls are heard on that side only (whole LEFT or whole RIGHT
// channel), top / bottom walls on both (high / low tick). Joystick press = show the maze 1.5 s (−5 s).
// Exhaustive solver: every simple route from the start through open passages is enumerated; exactly 1
// reaches the exit (a perfect maze), and it is at least 12 moves long.
import { generateWith } from './rng.js';

export const ID = 'maze';
export const W = 5, H = 5, MIN_ROUTE = 12;
export const DIRS = { up: [0, -1, 1], right: [1, 0, 2], down: [0, 1, 4], left: [-1, 0, 8] };   // dx, dy, wall bit
const OPP = { 1: 4, 2: 8, 4: 1, 8: 2 };
export function canMove(p, cell, dir) {
  const [dx, dy, bit] = DIRS[dir]; const x = cell % W + dx, y = Math.floor(cell / W) + dy;
  if (x < 0 || y < 0 || x >= W || y >= H) return -1;
  return (p.open[cell] & bit) ? y * W + x : -1;
}
// every simple path from the start (works on any graph, not only trees)
export function answers(p) {
  const out = [];
  const walk = (path) => {
    out.push(path.slice());
    const c = path[path.length - 1];
    for (const d of Object.keys(DIRS)) { const n = canMove(p, c, d); if (n >= 0 && !path.includes(n)) { path.push(n); walk(path); path.pop(); } }
  };
  walk([p.start]);
  return out;
}
export function isValid(p, path) {
  if (path[0] !== p.start || path[path.length - 1] !== p.exit) return false;
  for (let i = 1; i < path.length; i++) if (!Object.keys(DIRS).some((d) => canMove(p, path[i - 1], d) === path[i])) return false;
  return new Set(path).size === path.length;
}
export function generate(seed) {
  return generateWith(seed, 0x3a2e, 500, (g) => {
    const open = new Array(W * H).fill(0), seen = new Array(W * H).fill(false);
    const st = [g.int(W * H)]; seen[st[0]] = true;
    while (st.length) {                                        // recursive backtracker = perfect maze
      const c = st[st.length - 1];
      const nb = g.shuffle(Object.values(DIRS)).map(([dx, dy, bit]) => {
        const x = c % W + dx, y = Math.floor(c / W) + dy;
        return x < 0 || y < 0 || x >= W || y >= H || seen[y * W + x] ? null : [y * W + x, bit];
      }).filter(Boolean);
      if (!nb.length) { st.pop(); continue; }
      const [n, bit] = nb[0]; open[c] |= bit; open[n] |= OPP[bit]; seen[n] = true; st.push(n);
    }
    const start = g.int(W * H);
    const p0 = { open, start };
    const routes = answers(p0);
    const far = routes.filter((r) => r.length - 1 >= MIN_ROUTE).map((r) => r[r.length - 1]);
    if (!far.length) return null;
    const exit = g.pick(far);
    const puzzle = { open, start, exit };
    const sols = answers(puzzle).filter((r) => isValid(puzzle, r));
    if (sols.length !== 1) return null;
    return { id: ID, ...puzzle, answer: sols[0] };
  });
}
export function check(p, path) { return isValid(p, path); }
export function extraCheck(p) {
  let edges = 0; for (const o of p.open) for (const b of [1, 2, 4, 8]) if (o & b) edges++;
  if (edges / 2 !== W * H - 1) return 'not a perfect maze';
  return p.answer.length - 1 >= MIN_ROUTE ? null : 'route too short';
}
