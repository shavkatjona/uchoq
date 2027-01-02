import { expect, test } from 'vitest';
import { quarterAt, yards } from '../src/world/quarter';
test('yards stand clear of the wide roads and of each other', () => {
  const l = yards(20000, -9000, 22000, -7000).filter((y) => !y.spare); expect(l.length).toBeGreaterThan(2000);
  const corner = (y: typeof l[0], a: number, b: number) => [y.x + y.c * a + y.s * b, y.z - y.s * a + y.c * b];
  for (const y of l) for (const a of [-10.3, 10.3]) for (const b of [-16.9, 16.9]) { const [x, z] = corner(y, a, b); expect(quarterAt(x, z).edge).toBeGreaterThan(3.5); }
  const turn = new Map(l.map((y) => [y.id, Math.atan2(y.s, y.c)])); for (const y of l) { const k = y.id.split(','); k[3] = String(+k[3] + 1); const t = turn.get(k.join()); if (t !== undefined) expect(Math.abs(t - turn.get(y.id)!)).toBeLessThan(.06); } // lanes bend, but so little that side walls of neighbours meet within a metre
  const cells = new Map<string, typeof l>(); for (const y of l) { const k = Math.floor(y.x / 50) + ',' + Math.floor(y.z / 50); (cells.get(k) ?? cells.set(k, []).get(k)!).push(y); }
  for (const y of l) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const o of cells.get((Math.floor(y.x / 50) + a) + ',' + (Math.floor(y.z / 50) + b)) ?? []) if (o !== y) { const dx = o.x - y.x, dz = o.z - y.z; expect(Math.abs(dx * y.c - dz * y.s) > 20.9 || Math.abs(dx * y.s + dz * y.c) > 33.4 || o.id.split(',').slice(0, 2).join() !== y.id.split(',').slice(0, 2).join()).toBe(true); }
});
test('squares side by side hold the same yards as one large one', () => {
  const all = yards(0, 0, 2000, 1000).map((y) => y.id).sort(), two = [...yards(0, 0, 1000, 1000), ...yards(1000, 0, 2000, 1000)].map((y) => y.id).sort(); expect(two).toEqual(all); expect(new Set(all).size).toBe(all.length);
});
