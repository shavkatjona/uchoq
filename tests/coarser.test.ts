import { describe, expect, it } from 'vitest';
import { STEPS, corners, reaches } from '../src/world/coarser';

const N = 32;
describe('coarser ground', () => {
  it('covers the block once, face up, and keeps every point of its sides', () => {
    for (const step of STEPS) {
      const index = corners(N, step), used = new Set(index); let area = 0;
      for (let k = 0; k < index.length; k += 3) {
        const [a, b, c] = [0, 1, 2].map((m) => [index[k + m] % (N + 1), Math.floor(index[k + m] / (N + 1))]);
        const twice = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
        expect(twice).toBeGreaterThan(0); area += twice / 2;
      }
      expect(area).toBe(N * N);
      for (let i = 0; i <= N; i++) for (const p of [i, N * (N + 1) + i, i * (N + 1), i * (N + 1) + N]) expect(used.has(p)).toBe(true);
    }
    expect(corners(N, 8).length * 10).toBeLessThan(corners(N, 1).length);
  });
  it('lets a plain go coarse at once and keeps a mountain fine', () => {
    const made = (h: (i: number, j: number) => number) => {
      const pos = new Float32Array((N + 1) ** 2 * 3), nor = new Float32Array(pos.length);
      for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= N; i++, k += 3) { pos[k] = i * 100; pos[k + 1] = h(i, j); pos[k + 2] = j * 100; nor[k + 1] = 1; }
      return reaches(pos, nor, N);
    };
    expect(Math.max(...made((i, j) => i * 3 + j))).toBeLessThan(1);
    const rough = made((i, j) => (i * j) % 7 * 30);
    expect(rough[0]).toBe(0); expect(rough[1]).toBeGreaterThan(50_000);
  });
});
