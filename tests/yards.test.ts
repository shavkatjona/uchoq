import { describe, expect, it } from 'vitest';
import town from '../src/world/town.json';

const rows = (a: number[], n: number) => Array.from({ length: a.length / n }, (_, i) => a.slice(i * n, i * n + n));
const homes = rows(town.houses, 6), yards = rows(town.yards, 5), things = rows(town.things, 6);

describe('what stands in the yards', () => {
  it('stands inside a yard, as its walls do', () => {
    for (const [, u, v] of things) expect(yards.some(([x, z, w, d]) => u > x && u < x + w && v > z && v < z + d), `${u} ${v}`).toBe(true);
  });
  it('never stands in a house or a shed', () => {
    for (const [kind, u, v, turn, w, d] of things) {
      const across = Math.abs(Math.sin(turn)) > 0.7 && kind !== 4, [a, b] = across ? [d, w] : [w, d];
      for (const h of homes) expect(Math.abs(u - h[0]) < (a + h[2]) / 2 && Math.abs(v - h[1]) < (b + h[3]) / 2, `${kind} at ${u} ${v}`).toBe(false);
    }
  });
  it('fills most yards with something', () => {
    expect(things.length).toBeGreaterThan(yards.length * 2);
  });
});
