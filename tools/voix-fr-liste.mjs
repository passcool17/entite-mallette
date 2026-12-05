// tools/voix-fr-liste.mjs : writes docs/voix-fr-lignes-v095.md and .json, the FINAL French voice line list for Voix (0.9.5).
// Source: strings/v09-fr.json (captions) + the existing audio/v file names (one FR file per EN file, same names). Does not touch audio/.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FR = JSON.parse(readFileSync(path.join(ROOT, 'strings/v09-fr.json'), 'utf8')), EN = JSON.parse(readFileSync(path.join(ROOT, 'strings/v09-en.json'), 'utf8'));
const files = readdirSync(path.join(ROOT, 'audio/v')).filter((f) => f.endsWith('.mp3')).map((f) => f.replace(/\.mp3$/, ''));
const NUM = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf'];
const say = (k, v) => (/^\d$/.test(v) ? NUM[+v] : v);             // digits are said as words, letters as letters
// text said when the file with the values is missing (hub falls back to the base id): no value in it
const FALLBACK = {
  'j1.h3': 'Molette un, molette deux. Relis les premières lettres.',
  'j10.h3': 'Les deux premières molettes. Épelle à l’envers.',
  'j2.h3': 'Un jack, un port. Compare avec mes lumières.',
  'j3.h3': 'Mon premier ping a une lumière. Regarde-la.',
  'j5.h3': 'Le premier chiffre est caché dans mes battements.',
  'j6.h3': 'Cherche la deuxième molette.',
  'j7.h3': 'Coupe le prochain jack.',
};
const nb = (s) => s.replace(/\u00a0/g, ' ');                         // the list is for reading aloud: plain spaces
const lines = []; let nVar = 0;
for (const id of Object.keys(EN.voice)) {
  const f = FR.voice[id], holes = [...f.text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]), sorted = [...new Set(holes)].sort();
  const row = { id, who: f.who, file: `/v/${id}.mp3`, caption: nb(f.text), spoken: holes.length ? FALLBACK[id] : nb(f.text), en: EN.voice[id].text, placeholders: sorted, variants: [] };
  if (holes.length && !FALLBACK[id]) throw new Error('no fallback text for ' + id);
  if (holes.length) {
    for (const name of files.filter((n) => n.startsWith(`${id}-`))) {
      const vals = name.slice(id.length + 1).split('-'), values = Object.fromEntries(sorted.map((k, i) => [k, vals[i]]));
      let spoken = nb(f.text); for (const [k, v] of Object.entries(values)) spoken = spoken.replaceAll(`{${k}}`, say(k, v));
      row.variants.push({ file: `/v/${name}.mp3`, values, spoken }); nVar++;
    }
  }
  lines.push(row);
}
const total = lines.length + nVar;
const json = { version: '0.9.5', lang: 'fr-CA', note: 'Final French voice lines, same ids and file names as the English files in audio/v (72 base + variant files). Nothing recorded yet: the app still plays the English recordings (README 0.9.5). Entity lines: cold, deep, slow, slightly metallic, tutoiement (VOIX.md). Handler lines: human, urgent. Digits are said as words, letters as letters.', counts: { base: lines.length, variants: nVar, total }, lines };
writeFileSync(path.join(ROOT, 'docs/voix-fr-lignes-v095.json'), JSON.stringify(json, null, 1) + '\n');
let md = `# Entité 0.9.5 · liste finale des répliques en français (Québec)\n\nPour le bot Voix. **Rien n'est encore enregistré en français** : l'app joue toujours les enregistrements anglais (voir README 0.9.5). Même ids et mêmes noms de fichiers que \`audio/v/\` : livrer dans \`/workspace/apps/entite-mallette-case/audio-fr/\` (même arborescence que \`audio/\` : \`audio-fr/v/<id>.mp3\`).\n\n- **${lines.length} fichiers de base** + **${nVar} fichiers à valeurs** (une réplique par valeur possible) = **${total} fichiers**.\n- Entité : froide, grave, lente, légèrement métallique, tutoiement (\`VOIX.md\`). Agent (\`handler\`) : voix humaine, urgente.\n- Chiffres dits en mots (« deux »), lettres dites comme des lettres (« O »). « ARM » et « TRANSMIT » restent dits tels quels : ce sont les noms des leviers.\n- Fichier à valeurs : \`/v/<id>-<v1>[-<v2>].mp3\`, valeurs dans l'ordre alphabétique des clés. S'il manque, le hub joue le fichier de base : son texte ne contient donc aucune valeur.\n- Texte à l'écran (légende) : colonne « Légende ». Texte à dire : colonne « À dire ».\n- Source : \`strings/v09-fr.json\`, régénérer avec \`node tools/voix-fr-liste.mjs\`.\n\n## ${lines.length} fichiers de base\n\n| # | Fichier | Qui | À dire | Légende (écran) |\n|---|---|---|---|---|\n`;
lines.forEach((r, i) => { md += `| ${i + 1} | \`${r.file}\` | ${r.who === 'handler' ? 'agent' : 'Entité'} | ${r.spoken} | ${r.placeholders.length ? r.caption : '—'} |\n`; });
md += `\n## ${nVar} fichiers à valeurs\n\n`;
for (const r of lines.filter((x) => x.variants.length)) {
  md += `### \`${r.id}\` (${r.variants.length}), clés : ${r.placeholders.join(', ')}\n\nModèle : ${r.caption}\n\n| Fichier | À dire |\n|---|---|\n`;
  for (const v of r.variants) md += `| \`${v.file}\` | ${v.spoken} |\n`;
  md += '\n';
}
writeFileSync(path.join(ROOT, 'docs/voix-fr-lignes-v095.md'), md);
console.log(`voix-fr-lignes-v095: ${lines.length} base + ${nVar} variants = ${total}`);
