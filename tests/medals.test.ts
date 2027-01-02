import { describe, expect, it } from 'vitest';
import { MEDALS, counts, earned } from '../src/sim/medals';
import { RANKS, kept, rank } from '../src/sim/rank';

describe('medals', () => {
  it('go to those who did it, winners and losers', () => {
    expect(earned({ mode: 'landing', sink: 0.8, aside: 1, off: 300, total: 70, weather: 'rain' })).toEqual(['feather', 'line', 'wet']);
    expect(earned({ mode: 'landing', sink: 3, aside: 9, off: 300, total: 40, weather: 'rain' })).toEqual([]);
    expect(earned({ mode: 'duel', won: false, health: 0, mate: true, gunned: 0, downed: 3 })).toEqual(['brave']);
    expect(earned({ mode: 'duel', won: true, health: 1, mate: false, gunned: 1, downed: 5 })).toEqual(['spotless', 'gunner']);
    expect(earned({ mode: 'race', missed: 0, time: 60, best: null })).toEqual(['clean']);
    expect(earned({ mode: 'story', season: 0 })).toEqual(['heir']); expect(earned({ mode: 'story', season: 1 })).toEqual(['swallow']);
    expect(earned({ mode: 'race', missed: 1, time: 60, best: 61 })).toEqual(['shadow']);
  });
  it('are read back from the browser, whatever stands there', () => {
    expect(counts(null)).toEqual({}); expect(counts('nonsense')).toEqual({}); expect(counts('null')).toEqual({});
    expect(counts('{"feather":2,"line":"x","other":4,"eye":-1}')).toEqual({ feather: 2 });
  });
  it('have their own names, with the straight apostrophe', () => {
    expect(new Set(MEDALS.map((m) => m.id)).size).toBe(MEDALS.length); expect(new Set(MEDALS.map((m) => m.name)).size).toBe(MEDALS.length);
    expect(JSON.stringify(MEDALS)).not.toMatch(/[\u2018\u2019\u02bb\u02bc]/);
  });
});

describe('ranks', () => {
  it('rise with experience and never ask for less', () => {
    expect(rank(0)).toMatchObject({ name: 'Cadet [Kursant]', next: 'Lieutenant [Leytenant]', missing: 150, share: 0 });
    expect(rank(150).name).toBe('Lieutenant [Leytenant]'); expect(rank(1e6)).toMatchObject({ name: 'General', next: null, share: 1 });
    for (let i = 1; i < RANKS.length; i++) expect(RANKS[i][1]).toBeGreaterThan(RANKS[i - 1][1]);
    expect(kept('x')).toBe(0); expect(kept('-4')).toBe(0); expect(kept('420')).toBe(420);
  });
  it('and the harder landings have medals of their own', () => {
    const d = { mode: 'landing', sink: 2, aside: 9, off: 300, total: 61 } as const;
    expect(earned({ ...d, weather: 'night' })).toEqual(['owl']); expect(earned({ ...d, weather: 'fog', trial: 'cross' })).toEqual(['blind', 'crab']);
    expect(earned({ ...d, total: 30, weather: 'clear', trial: 'glide' })).toEqual(['glider']);
    expect(earned({ mode: 'low', lowest: 20, longest: 40 })).toEqual(['grass']);
  });
});
