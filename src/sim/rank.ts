import type { Grade } from './grade';

/** What a pilot is called, and from how much experience on. It opens nothing and closes nothing. */
export const RANKS: [string, number][] = [['Cadet [Kursant]', 0], ['Lieutenant [Leytenant]', 150], ['Senior Lieutenant [Katta leytenant]', 400], ['Captain [Kapitan]', 800], ['Major [Mayor]', 1500], ['Lieutenant Colonel [Podpolkovnik]', 2500], ['Colonel [Polkovnik]', 4000], ['General', 7000]];
/** For a flight that was finished with this letter, for one that was not, and for a medal earned for the first time */
export const EARNED: Record<Grade['letter'], number> = { A: 100, B: 60, C: 30 }, TRIED = 8, MEDAL = 50;

export function rank(xp: number) {
  let i = 0; while (i + 1 < RANKS.length && xp >= RANKS[i + 1][1]) i++;
  const from = RANKS[i][1], next = RANKS[i + 1] as [string, number] | undefined;
  return { at: i, name: RANKS[i][0], next: next ? next[0] : null, missing: next ? next[1] - xp : 0, share: next ? (xp - from) / (next[1] - from) : 1 };
}
export const kept = (text: string | null) => { const n = Number(text); return Number.isFinite(n) && n > 0 ? Math.min(1e6, Math.floor(n)) : 0; };
