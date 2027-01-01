import { expect, test } from 'vitest';
import { heading, local, world } from '../src/world/village';

test('the bent grid of streets and the map lead back to each other', () => {
  for (const [x, z] of [[0, 0], [-6000, -2500], [31000, -18000], [4321, 9876]]) {
    const [u, v] = local(x, z), [a, b] = world(u, v); expect(a).toBeCloseTo(x, 6); expect(b).toBeCloseTo(z, 6);
    // A street never turns more than some twenty degrees away from the grid, and one that crosses it stays about square to it.
    expect(Math.abs(heading(u, v) - 0.42)).toBeLessThan(0.36); expect(Math.abs(heading(u, v) - heading(u, v, true) - Math.PI / 2)).toBeLessThan(0.5);
  }
});
