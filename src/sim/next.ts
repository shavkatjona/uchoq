import type { Graded } from './grade';

/** What a pilot tries after what: from quiet to wild, and then the rarer ones */
export const LADDER: Graded[] = ['landing', 'range', 'race', 'duel', 'strike', 'low', 'escort', 'refuel'];

/** The first mode that has no result yet, other than the one just flown. Null once all have been flown. */
export const onward = (tried: (m: Graded) => boolean, just: string): Graded | null => LADDER.find((m) => m !== just && !tried(m)) ?? null;
