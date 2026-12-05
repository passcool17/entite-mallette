// tools/v09-preview.mjs <target-dir> : copies only the files case09.html needs into a preview repo checkout
// (passcool17/entite-mallette-v09-preview). index.html = case09.html. No service worker, no v0.8 files.
import { cpSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2]; if (!OUT) { console.error('usage: node tools/v09-preview.mjs <target-dir>'); process.exit(2); }
const FILES = ['case09.html', 'css/case09.css', 'js/v09/engine.js', 'js/v09/sim.js', 'js/v09/audio.js', 'js/v09/voice-gain.js', 'js/v09/prefetch.js', 'js/v09/manual.js', 'js/v09/caption.js', 'js/v09/parity-vectors.json', 'js/v09/protocol.json', 'js/v08/rng.js', 'js/eye.js', 'js/eye-config.js',
  'strings/v09-en.json', 'strings/v09-fr.json', 'fonts/chakra-petch-latin-500-normal.woff2', 'fonts/chakra-petch-latin-700-normal.woff2', 'fonts/jetbrains-mono-latin-500-normal.woff2', 'fonts/OFL.txt', 'icons/icon-192.png', 'docs/v09-protocol.md'];
for (const d of ['css', 'js', 'strings', 'fonts', 'icons', 'docs', 'audio', 'audio-fr']) if (existsSync(path.join(OUT, d))) rmSync(path.join(OUT, d), { recursive: true });
for (const f of FILES) { mkdirSync(path.dirname(path.join(OUT, f)), { recursive: true }); cpSync(path.join(ROOT, f), path.join(OUT, f)); }
cpSync(path.join(ROOT, 'audio'), path.join(OUT, 'audio'), { recursive: true });   // music + sfx + EN voices
cpSync(path.join(ROOT, 'audio-fr', 'v'), path.join(OUT, 'audio-fr', 'v'), { recursive: true });   // FR voices (not alt/, not work/)
if (existsSync(path.join(ROOT, 'audio-fr', 'MANIFEST.md'))) { mkdirSync(path.join(OUT, 'audio-fr'), { recursive: true }); cpSync(path.join(ROOT, 'audio-fr', 'MANIFEST.md'), path.join(OUT, 'audio-fr', 'MANIFEST.md')); }
cpSync(path.join(ROOT, 'case09.html'), path.join(OUT, 'index.html'));
const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT }).toString().trim();
const stamp = (file) => {
  const fp = path.join(OUT, file);
  if (!existsSync(fp)) return;
  let s = readFileSync(fp, 'utf8');
  s = s.replace(/\?v=0\.9\.[345][a-z0-9]*/g, '?v=' + sha);
  s = s.replace(/id="buildId"([^>]*)>[^<]*</, 'id="buildId"$1>' + sha + '<');
  writeFileSync(fp, s);
};
stamp('case09.html'); stamp('index.html'); stamp('js/v09/sim.js'); stamp('js/v09/prefetch.js'); stamp('js/v09/manual.js');
writeFileSync(path.join(OUT, '.nojekyll'), '');
writeFileSync(path.join(OUT, 'README.md'), `# Entité v0.9 · preview (not a release)

QA preview of branch \`v095-fr\` of [passcool17/entite-mallette](https://github.com/passcool17/entite-mallette/tree/v095-fr), commit \`${sha}\`.
Ten games on the physical case, simulated. French (Québec) by default, English with \`?lang=en\`. In-app manual (? button). French recorded voices in \`audio-fr/v/\` (English with \`?lang=en\`; \`?voix=tts\` = speech synthesis, no voice-file prefetch). The live game stays at https://passcool17.github.io/entite-mallette/ (0.9.4).

Open: https://passcool17.github.io/entite-mallette-v09-preview/  ·  options: \`?lang=fr|en\`, \`?voix=tts\`, \`?seed=N\`, \`?ep=j1…j10|call\`, \`?hw=lights,vibe\`, \`?fast=1\`, \`?debug=1\`.
Built by \`node tools/v09-preview.mjs\`. Do not edit here.
`);
console.log(`preview from ${sha}: ${FILES.length + 1} files -> ${OUT}`);
