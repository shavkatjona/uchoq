import { expect, test } from 'vitest';
import { above, clearance } from '../src/ui/chart';

test('the map tints ground above the jet and just below it, but not the plain under a low flight', () => {
  expect(above(900, 500, 150)).toBe(2); expect(above(400, 500, 150)).toBe(1); expect(above(300, 500, 150)).toBe(0);
  // 60 m over flat ground
  expect(above(0, 60, clearance(60))).toBe(0); expect(clearance(3000)).toBe(150);
});
