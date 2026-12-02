// Épreuve 2 « Two Voices, One Liar » : the left speaker and the right speaker each say one sentence.
// Exactly one voice lies. One door (A or B) is safe. Joystick left = A, right = B, press = open.
// Side cues are WHOLE left or WHOLE right channel (2 × MAX98357A, one per side), never panned.
// Exhaustive solver: enumerate the 4 worlds (liar L/R × safe A/B); keep the puzzle only if exactly 1 is consistent.
import { generateWith } from './rng.js';

export const ID = 'liar';
export const SIDES = ['L', 'R'];
export const DOORS = ['A', 'B'];
// statement kinds (text keys in strings/en.json: liar.stmt.<kind>)
// 'safeAndOtherHonest' was dropped (sense check): with exactly one liar, a voice that vouches for the other is
// always the liar, so it is a giveaway. The generator also checks that neither line alone fixes the door.
export const KINDS = ['safe', 'trap', 'otherLiesOrSafe', 'otherLiesAndSafe', 'otherLiesOrTrap', 'otherLiesAndTrap'];

export function truth(st, speaker, world) {
  const other = speaker === 'L' ? 'R' : 'L';
  const otherHonest = world.liar !== other;
  const safe = world.safe === st.door;
  switch (st.kind) {
    case 'safe': return safe;
    case 'trap': return !safe;
    case 'safeAndOtherHonest': return safe && otherHonest;
    case 'otherLiesOrSafe': return !otherHonest || safe;
    case 'otherLiesAndSafe': return !otherHonest && safe;
    case 'otherLiesOrTrap': return !otherHonest || !safe;
    case 'otherLiesAndTrap': return !otherHonest && !safe;
    default: throw new Error(st.kind);
  }
}
export function worlds() { const w = []; for (const liar of SIDES) for (const safe of DOORS) w.push({ liar, safe }); return w; }
export function consistentWorlds(p) {
  return worlds().filter((w) => SIDES.every((s) => truth(p.say[s], s, w) === (w.liar !== s)));
}
export function answers() { return DOORS.slice(); }
export function isValid(p, door) { return consistentWorlds(p).some((w) => w.safe === door); }
export function solve(p) { return answers().filter((d) => isValid(p, d)); }

export function generate(seed) {
  return generateWith(seed, 0x11a2, 500, (g) => {
    const say = { L: { kind: g.pick(KINDS), door: g.pick(DOORS) }, R: { kind: g.pick(KINDS), door: g.pick(DOORS) } };
    const plain = (s) => s.kind === 'safe' || s.kind === 'trap';
    if (plain(say.L) && plain(say.R)) return null;            // needs at least one sentence about the other voice
    const p = { say };
    const ws = consistentWorlds(p);
    if (ws.length !== 1) return null;                        // one world → one liar AND one safe door
    for (const s of SIDES) {                                 // both voices are needed: one line alone leaves 2 doors
      const doors = new Set(worlds().filter((w) => truth(say[s], s, w) === (w.liar !== s)).map((w) => w.safe));
      if (doors.size < 2) return null;
    }
    return { id: ID, say, answer: ws[0].safe, liar: ws[0].liar };
  });
}
export function check(p, door) { return isValid(p, door) && solve(p).length === 1; }
