/** What it takes for a B and an A in each mode that ends with a result. Whoever gets that far has a C. Chosen for play. */
export const GRADES = { landing: [60, 85], range: [8, 15], strike: [35, 50], duel: [850, 1150], race: [22, 38], escort: [55, 80], refuel: [55, 80], low: [700, 1500] } as const;
export type Graded = keyof typeof GRADES;
export interface Grade { letter: 'A' | 'B' | 'C'; /** The next better one and how much is missing for it; none after A */ next: 'A' | 'B' | null; missing: number }

export function grade(mode: Graded, points: number): Grade {
  const [b, a] = GRADES[mode];
  return points >= a ? { letter: 'A', next: null, missing: 0 } : points >= b ? { letter: 'B', next: 'A', missing: a - points } : { letter: 'C', next: 'B', missing: b - points };
}

/** Where the points stand on a bar whose three equal parts are C, B and A */
export function along(mode: Graded, points: number, most: number) {
  const [b, a] = GRADES[mode], part = (from: number, to: number) => Math.max(0, Math.min(1, (points - from) / (to - from)));
  return (part(0, b) + part(b, a) + part(a, most)) / 3;
}
