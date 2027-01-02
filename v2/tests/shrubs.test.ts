import { describe, expect, it, vi } from 'vitest';
vi.hoisted(() => { (globalThis as Record<string, unknown>).matchMedia = () => ({ matches: false }); });
import { bushes, CELL } from '../src/world/shrubs';

const land = (wild: number) => ({ height: () => 5, sunAt: () => 1, wild: () => wild });
const all = (wild: number) => { const o: number[][] = []; for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { const l = bushes(i, j, land(wild)); for (let k = 0; k < l.length; k += 6) o.push([i, j, ...l.slice(k, k + 6)]); } return o; };
describe('bushes of the steppe', () => {
  it('are always the same', () => { expect(bushes(3, 4, land(1))).toEqual(bushes(3, 4, land(1))); });
  it('never stand in a field or a yard', () => { expect(all(0)).toHaveLength(0); });
  it('stand in their own square, lower than a small tree', () => { for (const [i, j, x, y, z, h, w] of all(1)) { expect(Math.floor(x / CELL)).toBe(i); expect(Math.floor(z / CELL)).toBe(j); expect(y).toBe(5); expect(h).toBeGreaterThan(.4); expect(h).toBeLessThan(3.2); expect(w).toBeLessThan(6); } });
  it('are few enough for a phone and stand in stands', () => { const l = all(1), n = l.length / 144; expect(n).toBeGreaterThan(4); expect(n).toBeLessThan(45); const c = new Map<string, number>(); for (const [i, j] of l) c.set(i + ',' + j, (c.get(i + ',' + j) ?? 0) + 1); expect(Math.max(...c.values())).toBeGreaterThan(n * 2); });
});
