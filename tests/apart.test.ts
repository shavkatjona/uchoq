import { expect, it } from 'vitest';
import { larger } from '../src/world/apart';

it('draws a jet close by as it is, and one further off larger, smoothly and never beyond four times', () => {
  const phone = 600;
  expect(larger(40, phone)).toBeLessThan(1.06);
  for (let d = 0; d < 20_000; d += 50) { const a = larger(d, phone), b = larger(d + 50, phone); expect(b).toBeGreaterThanOrEqual(a); expect(b - a).toBeLessThan(0.07); expect(b).toBeLessThanOrEqual(4); }
  expect(larger(600, phone)).toBeGreaterThan(1.5); expect(larger(600, phone)).toBeLessThan(2);
  // On a sharp screen it is the published curve: 1.5 at 6,000 ft, 2 at 14,000
  expect(larger(1829, 3000)).toBeCloseTo(1.5, 1); expect(larger(4267, 3000)).toBeCloseTo(2, 1);
  // Flying away it still grows smaller in the picture.
  for (let d = 50; d < 20_000; d += 50) expect(larger(d + 50, phone) / (d + 50)).toBeLessThan(larger(d, phone) / d);
});
