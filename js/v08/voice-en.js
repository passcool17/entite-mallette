// English placeholder voices for the v0.8 case host.
// Files live only in voix/en/<id>.mp3. Do not touch voix/<id>.mp3 (French) or voix/manifest.json.
// Bump VOICE_VER when any English file or this manifest changes (keep the same string in sw.js).

export const VOICE_VER = '0.8.3-en1';
export const MANIFEST_URL = `voix/en/manifest.json?v=${VOICE_VER}`;

const cues = new Map();
const byText = new Map();

export function fileOf(id) {
  const c = cues.get(id);
  if (!c?.file) return null;
  const f = c.file;
  return `${f}${f.includes('?') ? '&' : '?'}v=${VOICE_VER}`;
}

export function cueOf(id) { return cues.get(id) || null; }
export function cueOfText(text) { return byText.get(text) || null; }
export function mp3Ready(id) { return cues.get(id)?.mp3Ready === true; }

export async function loadEnVoices() {
  try {
    const res = await fetch(MANIFEST_URL);
    if (!res.ok) return false;
    const data = await res.json();
    cues.clear(); byText.clear();
    for (const c of data.cues || []) {
      if (!c?.id) continue;
      cues.set(c.id, c);
      if (c.text) byText.set(c.text, c);
    }
    return true;
  } catch {
    return false;
  }
}
