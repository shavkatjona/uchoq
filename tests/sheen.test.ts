import { expect, it } from 'vitest';
import { sheen } from '../src/jet/cockpit';

it('lights the screens from behind the pilot and leaves them dark with the sun ahead', () => {
  expect(sheen({ x: 0, y: 0.6, z: 0.8 }, 0)).toBe(1);
  expect(sheen({ x: 0, y: 0.6, z: -0.8 }, 0)).toBe(0);
  expect(sheen({ x: 0, y: -0.5, z: 0.8 }, 0)).toBe(0);
});
it('leaves only a little flat light under cloud, whichever way the jet points', () => {
  expect(sheen({ x: 0, y: 0.6, z: 0.8 }, 1)).toBeCloseTo(0.2);
  expect(sheen({ x: 0, y: 0.6, z: -0.8 }, 1)).toBeCloseTo(0.2);
});
