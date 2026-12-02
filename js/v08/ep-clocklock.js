// Épreuve 17 « Clock Lock » : count every GREEN light on the bars (lights, not bars). Turn both keys (I and II,
// within 1 s) when the timer's last digit shows that number. It comes round every 10 s.
// Exhaustive solver: all 10 possible digits; exactly 1 matches. Decoys: the number of green bars and the
// light count of every other colour are different from the answer.
import { generateWith } from './rng.js';

export const ID = 'clocklock';
export const COLOURS = ['red', 'green', 'blue', 'yellow', 'purple'], LEDS = 8;
export function answers() { return [...Array(10).keys()]; }
export const greenLights = (p) => p.bars.filter((b) => b.colour === 'green').reduce((s, b) => s + b.count, 0);
export function isValid(p, d) { return d === greenLights(p); }
export function generate(seed) {
  return generateWith(seed, 0xc10c, 2000, (g) => {
    const bars = Array.from({ length: 5 }, () => ({ colour: g.pick(COLOURS), count: 1 + g.int(5) }));
    const gb = bars.filter((b) => b.colour === 'green').length;
    const n = greenLights({ bars });
    if (gb < 2 || n < 2 || n > 9 || gb === n) return null;
    for (const c of COLOURS) if (c !== 'green') { const k = bars.filter((b) => b.colour === c).reduce((s, b) => s + b.count, 0); if (k === n) return null; }
    const total = bars.reduce((s, b) => s + b.count, 0); if (total === n) return null;
    return { id: ID, bars, answer: n };
  });
}
export function check(p, d) { return isValid(p, d); }
