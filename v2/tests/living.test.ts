import { describe, expect, it, vi } from 'vitest';
import type { Ground } from '../src/world/living';
import { yards } from '../src/world/quarter';

vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { living } = await import('../src/world/living');
const casts: number[][] = [], ground = (open: number): Ground => ({ height: () => 5, sunAt: () => 1, free: () => true, built: (x, z) => x > 0 && x < 600 && z > 0 && z < 600 ? .6 : 0, open: () => open, cast: (x, z) => { casts.push([x, z]); } }), homes = yards(0, 0, 600, 600).filter((y) => !y.spare);
describe('life in the villages', () => {
  it('is the same at every visit and stays cheap', () => { const a = living(homes, ground(1), 7)!, b = living(homes, ground(1), 7)!, p = a.geometry.attributes.position; expect(Array.from(p.array)).toEqual(Array.from(b.geometry.attributes.position.array)); expect(p.count / 3 / homes.length).toBeLessThan(60); });
  it('sends no flock onto ploughed land', () => { casts.length = 0; living(homes, ground(0), 7); const out = casts.filter(([x, z]) => x < -40 || x > 640 || z < -40 || z > 640).length; casts.length = 0; living(homes, ground(1), 7); expect(out).toBe(0); expect(casts.filter(([x, z]) => x < -40 || x > 640 || z < -40 || z > 640).length).toBeGreaterThan(5); });
  it('stands on the ground', () => { const g = living(homes, ground(1), 7)!.geometry; g.computeBoundingBox(); expect(g.boundingBox!.min.y).toBeCloseTo(5, 1); expect(g.boundingBox!.max.y).toBeLessThan(8); });
});
