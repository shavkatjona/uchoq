import { describe, expect, it, vi } from 'vitest';
vi.hoisted(() => { (globalThis as Record<string, unknown>).matchMedia = () => ({ matches: false }); });
import { course, groups, tracks } from '../src/world/tracks';
import type { Yard } from '../src/world/quarter';

const yard = (x: number, z: number): Yard => ({ x, z, row: 1, face: 0, c: 1, s: 0, id: `${x},${z}`, spare: false });
const land = { height: () => 0, road: (x: number): [number, number] => [x, 300], free: () => true, wide: () => false };
describe('tracks to lone farmsteads', () => {
  it('tells a hamlet from a lone farm', () => { expect(groups([yard(0, 0), yard(30, 0), yard(400, 0)]).map((g) => g.length).sort()).toEqual([1, 2]); });
  it('goes round what stands in the way', () => { const c = course([0, 0], [0, 300], (x, z) => Math.hypot(x, z - 150) > 20)!; expect(c[0]).toEqual([0, 0]); expect(c.at(-1)![1]).toBeCloseTo(300); expect(c.every(([x, z]) => Math.hypot(x, z - 150) > 20)).toBe(true); });
  it('gives up when no way is free', () => { expect(course([0, 0], [0, 300], (_, z) => z < 100 || z > 120)).toBeNull(); });
  it('leads every farm to the road, the second over the track of the first', () => {
    const one = tracks([yard(0, 0)], land)!, two = tracks([yard(0, 0), yard(90, -80)], land)!, far = (m: typeof one) => { const p = m.geometry.attributes.position; let z = -1e9; for (let i = 0; i < p.count; i++) z = Math.max(z, p.getZ(i)); return z; };
    expect(far(one)).toBeGreaterThan(295); expect(two.geometry.attributes.position.count).toBeLessThan(one.geometry.attributes.position.count * 2); });
  it('gives a village one way out and no more', () => { const m = tracks(Array.from({ length: 30 }, (_, i) => yard(i * 21, 0)), land)!, w = m.geometry.attributes.way; let starts = 0; for (let i = 0; i < w.count; i++) { expect(w.getW(i)).toBe(0); if (w.getY(i) === 3) starts++; } expect(starts).toBe(2); });
});
