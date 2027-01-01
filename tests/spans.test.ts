import { expect, test } from 'vitest';
import { crossings } from '../src/world/spans';
import { RIVERS } from '../src/sim/rivers';
import { local, world } from '../src/world/village';

/** As near as 70 m to the middle of a river */
const wet = (x: number, z: number) => RIVERS.some(([, , ...p]) => { for (let k = 0; k + 3 < p.length; k += 2) { const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], t = Math.min(Math.max(((x - p[k]) * dx + (z - p[k + 1]) * dz) / (dx * dx + dz * dz || 1), 0), 1); if (Math.hypot(x - p[k] - t * dx, z - p[k + 1] - t * dz) < 70) return true; } return false; });

test('bridges stand on dry land at both ends and reach over the water', () => {
  const spans = crossings(() => 0, wet);
  expect(spans.length).toBeGreaterThan(8);
  for (const { v, from, to } of spans) {
    expect(wet(...world(from, v))).toBe(false); expect(wet(...world(to, v))).toBe(false); expect(to - from).toBeLessThan(380);
    let over = false; for (let u = from; u < to; u += 5) over ||= wet(...world(u, v)); expect(over).toBe(true);
    const [x, z] = world((from + to) / 2, v); expect(Math.abs(x) > 900 || Math.abs(z) > 3000).toBe(true); expect(local(x, z)[1]).toBeCloseTo(v, 3);
  }
});
