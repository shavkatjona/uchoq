import { expect, it } from 'vitest';
import { free, gsuit, leg } from '../src/jets/gsuit';
const tubes = (L: { a: number[]; b: number[]; r: number; s: number }[]) => (x: number, y: number, z: number) => Math.min(...L.map(({ a, b, r, s }) => { const u = b.map((v, i) => v - a[i]), p = [x - a[0], y - a[1], z - a[2]], t = Math.min(1, Math.max(0, (p[0] * u[0] + p[1] * u[1] + p[2] * u[2]) / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2))); return Math.hypot(...p.map((v, i) => v - u[i] * t)) - r - (s - r) * t; }));
it('the anti-g trousers lie on the legs, leave the knees free and stay light', () => {
  const hip: [number, number, number] = [.095, -.685, .07], knee: [number, number, number] = [.185, -.62, -.39], foot: [number, number, number] = [.11, -.95, -.72], x = (p: number[], s: number) => [p[0] * s, p[1], p[2]] as [number, number, number];
  const s = tubes([-1, 1].flatMap((e) => [{ a: x(hip, e), b: x(knee, e), r: .098, s: .068}, { a: x(knee, e), b: x(foot, e), r: .064, s: .048}])), legs = [-1, 1].map((e) => leg(e, hip, knee, foot)), g = gsuit(s, legs), p = g.attributes.position;
  let far = 0, bare = 0; for (let i = 0; i < p.count; i++) { const q: [number, number, number] = [p.getX(i), p.getY(i), p.getZ(i)]; far = Math.max(far, Math.abs(s(...q))); const k = legs[q[0] < 0 ? 0 : 1].find(q); if (free(k.s, k.A) < .6) bare++; }
  expect(far).toBeLessThan(.02); expect(bare).toBe(0); expect(p.count / 3).toBeLessThan(21000);
  for (const l of legs) for (const [a, b] of [[-.3, 40], [.2, -50], [-.15, 90]]) { const { p: o, way } = l.at(a, b), k = l.find([o.x + way.x * .1, o.y + way.y * .1, o.z + way.z * .1]); expect(k.s).toBeCloseTo(a, 2); expect(k.A).toBeCloseTo(b, 0); }
});
