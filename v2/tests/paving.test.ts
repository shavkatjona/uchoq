import { describe, expect, it, vi } from 'vitest';
vi.hoisted(() => { (globalThis as Record<string, unknown>).matchMedia = () => ({ matches: false, addEventListener() {} }); });
import { BAYS, clear, px } from '../src/world/paving';
import { inside } from '../src/world/edge';
import { world } from '../src/world/field';

const at = (u: number, v: number) => { const p = world(u, v); return [p.x, p.z] as const; };
describe('paving', () => {
  it('keeps trees off the runway, the turning bays and the strip', () => { for (const [u, v] of [[0, 0], [1240, 0], [1290, -90], [-1290, -90], [300, -120]]) expect(clear(...at(u, v))).toBe(true); });
  it('lets trees stand further out', () => { for (const [u, v] of [[2200, 0], [0, -700], [-1900, 300]]) expect(clear(...at(u, v))).toBe(false); });
  it('joins each bay to the runway', () => { const b = BAYS.map((p) => ({ p: p.map(([x, y]) => px(x, y)) })); for (const u of [-1230, 1230]) expect(b.some((f) => inside(f, u, 0))).toBe(true); });
});
