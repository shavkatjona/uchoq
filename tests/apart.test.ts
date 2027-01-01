import { expect, it } from 'vitest';
import { larger, largerBig } from '../src/world/apart';

it('draws a jet close by as it is, and one further off larger, smoothly and never beyond four times', () => {
  const phone = 600;
  expect(larger(40, phone)).toBe(1);
  for (let d = 0; d < 20_000; d += 50) { const a = larger(d, phone), b = larger(d + 50, phone); expect(b).toBeGreaterThanOrEqual(a); expect(b - a).toBeLessThan(0.12); expect(b).toBeLessThanOrEqual(4); }
  expect(larger(600, phone)).toBeGreaterThan(1.9); expect(larger(600, phone)).toBeLessThan(2.3); expect(larger(926, phone)).toBeCloseTo(2.8, 0);
  // On a sharp screen it is the published curve: 1.5 at 6,000 ft, 2 at 14,000
  expect(larger(1829, 3000)).toBeCloseTo(1.5, 1); expect(larger(4267, 3000)).toBeCloseTo(2, 1);
  // Flying away it still grows smaller in the picture.
  for (let d = 50; d < 20_000; d += 50) for (const f of [larger, largerBig]) for (const dots of [600, 1100, 2000]) expect(f(d + 50, dots) / (d + 50)).toBeLessThan(f(d, dots) / d);
  expect(largerBig(400, phone)).toBe(1); expect(largerBig(1500, phone)).toBeGreaterThan(1.8);
});
