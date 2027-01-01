import { expect, test } from 'vitest';
import { createPace } from '../src/pace';

/** Runs so many seconds on a phone whose frames take `cost` ms at full sharpness, shown at most every `tick` ms */
function run(seconds: number, cost: (t: number) => number, tick: (t: number) => number, from = 2) {
  const p = createPace(); let ratio = from, t = 0, least = from, late = 0;
  while (t < seconds) { const work = 4 + cost(t) * (ratio / 2) ** 2, q = tick(t), dt = Math.max(1, Math.ceil(work / 16.7 - 0.05)) * 16.7; const real = Math.max(dt, q) / 1000; t += real; if (t > seconds - 5 && real > 0.05) late++; ratio = p.step(real, ratio, 2); least = Math.min(least, ratio); }
  return { ratio, least, late };
}
const free = () => 16.7, saving = () => 33.4;
test('a fast phone keeps the full picture', () => expect(run(60, () => 8, free).least).toBe(2));
test('a slow phone gives up pixels until it keeps up', () => { const r = run(60, () => 30, free); expect(r.ratio).toBeLessThan(1.5); expect(r.ratio).toBeGreaterThan(0.65); });
test('a phone that saves its battery gets its sharp picture back, and keeps it', () => { const r = run(60, () => 8, saving); expect(r.ratio).toBe(2); expect(run(200, () => 8, saving).ratio).toBe(2); });
test('a very slow phone is never given back more than it can carry', () => { const r = run(90, () => 130, free), long = run(400, () => 130, free); expect(r.late).toBeLessThan(10); expect(long.late).toBeLessThan(10); });
test('out of the saving mode it counts as any other phone', () => expect(run(150, () => 30, (t) => (t < 40 ? 33.4 : 16.7)).ratio).toBeLessThan(2));
