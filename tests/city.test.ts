import { expect, test, vi } from 'vitest';
import { LENGTH, layOut, onRoad, shadeOf, toRoad } from '../src/world/city';
import { local } from '../src/world/village';

vi.mock('../src/world/sky', async (real) => ({ ...await real<object>(), overcast: () => ({}) }));
const city = layOut(() => 1);

test('the middle of the town has everything a town has, and keeps clear of the main road', () => {
  for (const use of ['flats', 'school', 'mosque', 'bazaar', 'halls']) expect(city.plots.some((p) => p.use === use), use).toBe(true);
  for (const b of city.boxes) expect(toRoad(b.x, b.z)).toBeGreaterThan(18);
});

test('no yards where a building stands, and no trees inside one', () => {
  for (const b of city.boxes) { expect(city.inCity(b.x, b.z)).toBe(true); expect(city.grows(b.x, b.z)).toBe(false); }
  expect(city.inCity(0, 0)).toBe(false); expect(city.grows(0, 0)).toBe(true);
  // A street beside a plot stays a street
  const p = city.plots[0]; expect(local(0, 0)).toHaveLength(2); expect(p.deep).toBeLessThan(64);
});

test('nothing stands under the approach lights, and little is steep enough to need a high plinth', () => {
  for (const b of city.boxes) { expect(b.z).toBeGreaterThan(3500); expect(b.foot).toBeGreaterThan(-4.5); }

});

test('a shadow falls away from the sun and is as long as the sun is low', () => {
  const b = { x: 0, z: 0, y: 0, turn: 0, long: 40, high: 15, deep: 12, kind: 0, own: 0, foot: 0 }, q = shadeOf(b, { x: 0, y: Math.SQRT1_2, z: -Math.SQRT1_2 });
  expect(Math.max(...q.map((p) => p[1]))).toBeCloseTo(21, 3); expect(Math.min(...q.map((p) => p[1]))).toBeCloseTo(-6, 3); expect(q.length).toBeGreaterThanOrEqual(4);
});

test('cars keep to their lane of the main road from one end to the other', () => {
  expect(LENGTH).toBeGreaterThan(8000);
  let was = onRoad(0, 5.6);
  for (let s = 5; s < LENGTH; s += 5) { const p = onRoad(s, 5.6), step = Math.hypot(p.x - was.x, p.z - was.z); expect(toRoad(p.x, p.z)).toBeGreaterThan(4.6); expect(toRoad(p.x, p.z)).toBeLessThan(6); expect(step).toBeLessThan(9); was = p; }
});
