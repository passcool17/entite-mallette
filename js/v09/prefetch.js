// Entité v0.9 sim: which voice files to have ready (0.9.4). Pure: no DOM, no audio, so tests can run it in Node.
// The window is the current step + the next one, instead of all 119 files after the first tap.
// Hint-3 variants (j2.h3-1-1 ...) only for the step being played; the lines any step can trigger stay ready; 'lose' once the clock is low.
import { ORDER } from './engine.js?v=0.9.4';

export const ANY_STEP = ['eyeTap', 'taunt2', 'taunt3', 'noHint', 'txTrap'];
export const IDLE_LINES = ['brief', 'armCue', 'arm', 'calib'];
export const LOSE_SOON_S = 180;   // a penalty can take 30-60 s at once: keep 'lose' ready well before 0:00

function stepFiles(all, g, variants, dry) {
  if (!g) return [];
  if (g === 'call') return ['v/call.mp3', 'v/callTrap.mp3', ...(dry ? ['alt/call_dry.mp3'] : [])].filter((f) => all.includes(f));
  const rank = (f) => (/\.intro\./.test(f) ? 0 : /\.h1\./.test(f) ? 1 : 2);   // the intro plays first, then hint 1
  return all.filter((f) => f.startsWith(`v/${g}.`) && (variants || !/\.h3-/.test(f))).sort((a, b) => rank(a) - rank(b));
}

// all: voice files from audio/manifest.json ('v/arm.mp3', ...). Returns the files to fetch, most urgent first.
export function voiceWindow(all, { phase, game, secs = -1, dry = false }) {
  if (phase === 'won' || phase === 'lost') return [];
  const have = new Set(all), ids = (l) => l.map((id) => `v/${id}.mp3`).filter((f) => have.has(f));
  const i = ORDER.indexOf(game);
  const cur = phase === 'play' && i >= 0 ? game : null;          // 'cal' (after ARM) is not a step: next is J1
  const nxt = cur ? ORDER[i + 1] || null : ORDER[0];
  const list = phase === 'idle' ? ids(IDLE_LINES) : [];
  if (phase === 'idle' && dry && have.has('alt/brief_dry.mp3')) list.unshift('alt/brief_dry.mp3');
  list.push(...stepFiles(all, cur, true, dry));
  if (cur === 'j6') list.push(...ids(['twist']));
  if (cur === 'j10') list.push(...ids(['win']));
  if (phase === 'play' && secs >= 0 && secs <= LOSE_SOON_S) list.push(...ids(['lose']));
  const next = stepFiles(all, nxt, false, dry);
  list.push(...next.slice(0, 1), ...ids(ANY_STEP), ...next.slice(1));             // next intro before the any-step lines
  return [...new Set(list)];
}
