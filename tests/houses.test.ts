import { Vector3 } from 'three';
import { expect, test, vi } from 'vitest';
import { houses } from '../src/world/village';
import { groundHeight } from '../src/sim/terrain-height';

// The map of the clouds' shadows is painted on a canvas; the houses need only that it is there.
vi.mock('../src/world/sky', async (real) => ({ ...await real<object>(), overcast: () => ({}) }));

const count = (h: ReturnType<typeof houses>) => h.meshes.map((m) => (m.geometry as unknown as { instanceCount: number }).instanceCount);
const spot = new Vector3(1500, groundHeight(1500, 7800) + 150, 7800);

test('houses behind the camera are left out, and come back when it turns or looks down', () => {
  const h = houses(() => 1);
  h.update(spot); const [all] = count(h);
  h.update(spot, new Vector3(0, -0.1, -1).normalize()); const [north] = count(h), at = (h.meshes[0].geometry.getAttribute('at').array as Float32Array).slice(0, north * 4);
  expect(north).toBeLessThan(all); expect(north).toBeGreaterThan(all * 0.4); // `all` is cut short at the most that may stand
  for (let i = 0; i < north; i++) expect(at[i * 4 + 2] - spot.z).toBeLessThan(460);
  // None is missing from what the camera can see: both halves together hold every house
  h.update(spot, new Vector3(0, -0.1, 1).normalize()); expect(count(h)[0] + north).toBeGreaterThanOrEqual(all);
  h.update(spot, new Vector3(0, -1, -0.1).normalize()); expect(count(h)[0]).toBe(all);
});
