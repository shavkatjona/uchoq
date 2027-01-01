import { expect, it } from 'vitest';
import { bentAt } from '../src/jet/model';
import { PLANES } from '../src/planes';

it('bends the wing from its root outwards, and only the wing', () => {
  for (const { look } of Object.values(PLANES)) {
    const [root] = look.wing, tip = look.lamps.red[0];
    expect(bentAt(root * 0.9, root, tip)).toBe(0);
    expect(bentAt(tip, root, tip)).toBeCloseTo(1);
    expect(bentAt(-tip, root, tip)).toBeCloseTo(1);
    expect(bentAt((root + tip) / 2, root, tip)).toBeLessThan(0.4);
  }
});

it('lifts the tips of the F/A-18E about as much as NASA measured', () => {
  const at70 = PLANES.f18.look.flex * 7.5 * 0.7;
  expect(at70).toBeGreaterThan(0.3); expect(at70).toBeLessThan(0.42);
});
