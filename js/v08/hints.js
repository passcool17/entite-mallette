// Level-3 hint pieces + hint text, shared by the case game. (Copy of the block in game.js; game.js keeps its own until the merge.)
import { t } from './core.js';
import { EPS } from './views.js';
export const HINT_COST = { 1: 0, 2: 15, 3: 30 }, AUTO_HINT_MS = 45000;
const col = (c) => t('colour.' + c);
const PIECE = {
  codebreaker: (p) => ({ d: p.answer[0] }),
  liar: (p) => ({ s: t(p.liar === 'L' ? 'game.leftVoice' : 'game.rightVoice') }),
  nextinline: (p) => ({ c: col(p.answer.colour) }),
  jacklogic: (p) => ({ c: col(EPS.jacklogic.COLOURS[p.answer[0]]) }),
  wordlock: (p) => ({ l: p.answer[0].toUpperCase() }),
  barflip: (p) => { const j = p.answer.findIndex((x) => x > 0); return { j: j + 1, n: p.answer[j] }; },
  safecracker: (p) => ({ n: p.target[0] + 1 }),
  simon: (p) => ({ j: EPS.simon.expected(p.rounds[0])[0] + 1 }),
  gaze: (p) => ({ d: p.answer[0] }),
  clocklock: (p) => ({ n: p.answer }),
  lastcut: (p) => ({ j: p.answer.jack + 1 }),
  handshake: (p) => ({ a: t('handshake.short.' + p.answer[0]) }),
};
export function hintText(ep, p, level) { return t(`hint.${ep}.${level}`, level === 3 ? PIECE[ep](p) : {}); }
