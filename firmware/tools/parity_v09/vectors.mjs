// APP's frozen parity vectors (js/v09/parity-vectors.json) -> the same "P ..." digest lines as driver.mjs / replay.cpp.
// Usage: node vectors.mjs <parity-vectors.json> <out.txt>
import { readFileSync, writeFileSync } from 'node:fs';
const [, , IN, OUT] = process.argv;
const V = JSON.parse(readFileSync(IN, 'utf8'));
const j = (a) => a.join('');
const out = Object.values(V.seeds).map((p) => `P ${p.seed} j1=${j(p.j1.order)} j2=${j(p.j2.counts)} j3=${j(p.j3.rounds[0])}/${j(p.j3.rounds[1])} j4=${p.j4.cells.map((c) => c.toString(16)).join('')}:${p.j4.start}>${p.j4.exit} `
  + `j5=${p.j5.missing}/${p.j5.bars.join(',')}/${j(p.j5.counts)} code5=${p.j5.code} frags=${j(p.frags)}+${p.j9.fake} j9=${j(p.j9.barCols)}/${j(p.j9.screen)}/${j(p.j9.dieOrder)} code9=${p.j9.code} j7=${j(p.j7.order)}`);
writeFileSync(OUT, out.join('\n') + '\n');
console.log(`vectors: ${out.length} seeds (${Object.keys(V.seeds).join(', ')}), salts ${JSON.stringify(V.salts)}, maze dirs ${V.mazeDirs.join(',')}`);
