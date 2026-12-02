// rng.js : seeded PRNG shared by every v0.8 épreuve (integer-only, mirrorable in C++).
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function makeRng(seed, salt) {
  const r = mulberry32(((seed >>> 0) ^ salt) >>> 0);
  const int = (n) => Math.floor(r() * n);
  const pick = (a) => a[int(a.length)];
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return { r, int, pick, shuffle };
}
// Reroll until the exhaustive solver accepts the puzzle. Throws if a seed never yields one (tests catch it).
export function generateWith(seed, salt, maxTries, build) {
  const g = makeRng(seed, salt);
  for (let k = 0; k < maxTries; k++) { const p = build(g); if (p) return { ...p, seed: seed >>> 0, tries: k + 1 }; }
  throw new Error(`no valid puzzle for seed ${seed}`);
}
