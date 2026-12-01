// Langue de l'interface : français par défaut, ?lang=en pour l'anglais (anglais d'abord dans strings/en.js).
import { STRINGS as EN } from '../strings/en.js?v=0.7.5';
import { STRINGS as FR } from '../strings/fr.js?v=0.7.5';

const q = new URLSearchParams(location.search);
export const LANG = q.get('lang') === 'en' ? 'en' : 'fr';
const BAG = LANG === 'en' ? EN : FR;

export function t(key, ...args) {
  let s = BAG[key];
  if (s == null) return key;
  for (const a of args) s = s.replace('%d', String(a)).replace('%s', String(a));
  return s;
}
export const strings = BAG;
