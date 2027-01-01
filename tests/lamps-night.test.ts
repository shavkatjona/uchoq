import { expect, it } from 'vitest';
import { lampBy } from '../src/world/air';
import { PARKING, SHELTERS, STANDS } from '../src/sim/field';

it('a lamp stands over every shelter mouth and every parked jet, and none over the runway', () => {
  for (const z of SHELTERS) for (const x of [221, 297]) { const [lx, ly, lz, k] = lampBy(x, z); expect(Math.hypot(lx - x, lz - z)).toBeLessThan(1); expect(ly).toBeLessThan(8); expect(k).toBeGreaterThan(0.5); }
  expect(lampBy(PARKING.x, PARKING.z)[3]).toBeGreaterThan(0.8);
  for (const z of STANDS) expect(lampBy(334, z)[1]).toBe(25);
  for (let z = -1400; z <= 1400; z += 50) expect(lampBy(0, z)[3]).toBeLessThan(0.01);
});
