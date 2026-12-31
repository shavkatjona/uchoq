import { expect, it } from 'vitest';
import { shocks } from '../src/audio';

it('the burner tears: the pressure leaps up and sinks slowly, with strong peaks', () => {
  let n = 7; const chance = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  const d = new Float32Array(48_000 * 2); shocks(d, 48_000, chance);
  const skew = (a: number[]) => { const m = a.reduce((x, y) => x + y, 0) / a.length, v = a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length; return a.reduce((x, y) => x + (y - m) ** 3, 0) / a.length / v ** 1.5; };
  const p = Array.from(d), rms = Math.sqrt(p.reduce((x, y) => x + y * y, 0) / p.length);
  expect(rms).toBeCloseTo(0.3, 2); expect(skew(p)).toBeGreaterThan(0.4); expect(skew(p.slice(1).map((v, i) => v - p[i]))).toBeGreaterThan(3);
  expect(Math.max(...d.slice(0, 48_000)) / rms).toBeGreaterThan(4); expect(Math.max(...d.slice(0, 48_000)) / rms).toBeLessThan(14);
});
