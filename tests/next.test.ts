import { expect, it } from 'vitest';
import { LADDER, onward } from '../src/sim/next';
import { MISSIONS } from '../src/ui/menu';

it('leads from mode to mode until all have been flown', () => {
  const done = new Set<string>(); let at = 'takeoff'; const way: string[] = [];
  for (let m = onward((x) => done.has(x), at); m; m = onward((x) => done.has(x), at)) { way.push(m); done.add(m); at = m; }
  expect(way).toEqual(LADDER); expect(new Set(way).size).toBe(way.length);
});
it('never offers the flight that has just ended, and knows only modes of the menu', () => {
  for (const m of LADDER) { expect(onward(() => false, m)).not.toBe(m); expect(MISSIONS.some((c) => c.id === m)).toBe(true); }
});
