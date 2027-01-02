import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { shade, sunlit } from '../src/sim/shade';

const sun = new Vector3(1, 1, 0).normalize(), fresh = () => ({ spot: new Vector3(), up: new Vector3(), far: 0, rest: 0 }), jet = new Vector3(0, 100, 0);

it("a jet's shadow falls where the sun's ray meets the land, and leans with it", () => {
  const flat = shade(jet, sun, () => 0, 9, fresh())!;
  expect(flat.spot.x).toBeCloseTo(-100, 0); expect(flat.up.y).toBeCloseTo(1, 5); expect(flat.far).toBeCloseTo(141.4, 0);
  // A wall that rises 1 in 1 towards the shadow, as in the gorge: half as far away, and not under the ground
  const wall = shade(jet, sun, (x) => Math.max(0, -x), 9, fresh())!;
  expect(wall.spot.x).toBeCloseTo(-50, 0); expect(wall.spot.y).toBeCloseTo(50, 0); expect(wall.up.x).toBeCloseTo(Math.SQRT1_2, 3);
  expect(shade(new Vector3(0, 9000, 0), sun, () => 0, 9, fresh())).toBeNull();
});

it('behind a mountain the jet throws no shadow', () => {
  expect(sunlit(jet, sun, () => 0)).toBe(1);
  expect(sunlit(jet, sun, (x) => (x > 400 ? 2000 : 0))).toBe(0);
});
