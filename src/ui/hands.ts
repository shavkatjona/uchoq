/** Which way lifts the nose: 'down' pulls the stick back as a pilot does, 'up' pushes it as many games do. */
export type Hands = 'down' | 'up';

const PAIRS: [string, string][] = [
  ['pastga torting', 'tepaga suring'], ['pastga tortib', 'tepaga surib'], ['pastga tortsangiz', 'tepaga sursangiz'], ["Pastga: ko'tarilish", "Tepaga: ko'tarilish"],
];
/** Every hint is written for the pilot's way. For the other one the words about the stick, and the keys S and W, change places. */
export function worded(text: string, hands: Hands) {
  if (hands === 'down') return text;
  return text.replace(/[^.!?]+[.!?]*/g, (part) => {
    // The lever is also pushed up and pulled down: only words about the stick or the mouse are turned round.
    if (/dastak|sichqoncha|: ko'tarilish/i.test(part)) for (const [a, b] of PAIRS) { if (part.includes(a)) { part = part.replace(a, b); break; } if (part.includes(b)) { part = part.replace(b, a); break; } }
    return part.replace(/\b[SW](?= ni\b| tugmasini\b|: )/g, (k) => (k === 'S' ? 'W' : 'S'));
  });
}
