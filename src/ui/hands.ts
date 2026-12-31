import { parts } from '../words';

/** Which way lifts the nose: 'down' pulls the stick back as a pilot does, 'up' pushes it as many games do. */
export type Hands = 'down' | 'up';

const PAIRS: [string, string][] = [
  ['pastga torting', 'tepaga suring'], ['pastga tortib', 'tepaga surib'], ['pastga tortsangiz', 'tepaga sursangiz'], ["Pastga: ko'tarilish", "Tepaga: ko'tarilish"],
];
const TURNED: Record<string, string> = { pull: 'push', push: 'pull', pulling: 'pushing', pushing: 'pulling', down: 'up', up: 'down' };
const turn = (w: string) => { const t = TURNED[w.toLowerCase()]; return w[0] === w[0].toUpperCase() ? t[0].toUpperCase() + t.slice(1) : t; };
const keys = (k: string) => (k === 'S' ? 'W' : 'S');
/** Every hint is written for the pilot's way. For the other one the words about the stick, and the keys S and W, change places, in both languages. */
export function worded(text: string, hands: Hands) {
  if (hands === 'down') return text;
  const [en, uz] = parts(text), each = (s: string, how: (part: string) => string) => s.replace(/[^.!?]+[.!?]*/g, how);
  // The lever is also pushed up and pulled down: only words about the stick or the mouse are turned round.
  const first = each(en, (part) => (/stick|mouse|: climb/i.test(part) ? part.replace(/\b(pull|push)(ing)?( and)?( the stick| it)?( gently)? (down|up)\b/gi, (all) => all.replace(/\b(pull|push|pulling|pushing|down|up)\b/gi, turn)).replace(/\b(down|up)(?=: climb)/gi, turn) : part).replace(/\b[SW]\b/g, keys));
  const second = each(uz, (part) => {
    if (/dastak|sichqoncha|: ko'tarilish/i.test(part)) for (const [a, b] of PAIRS) { if (part.includes(a)) { part = part.replace(a, b); break; } if (part.includes(b)) { part = part.replace(b, a); break; } }
    return part.replace(/\b[SW](?= ni\b| tugmasini\b|: )/g, keys);
  });
  return uz ? `${first} [${second}]` : first;
}
