import { expect, test } from 'vitest';
import { onLake } from '../src/sim/lakes';

test('the lakes are where the satellite picture shows them', () => {
  for (const [x, z] of [[-9650, -21800], [12280, -10000], [24070, -2530], [30200, 34700]]) expect(onLake(x, z), `${x} ${z}`).toBe(true);
});

test('no water at the airfield or on the way in to it', () => {
  for (let z = -9000; z <= 9000; z += 100) for (let x = -1500; x <= 1500; x += 100) expect(onLake(x, z, 30)).toBe(false);
});

test('the shore can be kept clear', () => {
  let x = -9650; while (onLake(x, -21800)) x += 5;
  expect(onLake(x, -21800, 30)).toBe(true); expect(onLake(x + 200, -21800, 30)).toBe(false);
});
