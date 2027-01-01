import { expect, test } from 'vitest';
import { RIVERS } from '../src/sim/rivers';

test('the rivers keep clear of the runway and its lamps', () => {
  for (const [w0, w1, ...p] of RIVERS) for (let k = 0; k < p.length; k += 2) expect(Math.abs(p[k]) > 1200 + Math.max(w0, w1) || Math.abs(p[k + 1]) > 3000, `${p[k]} ${p[k + 1]}`).toBe(true);
});

test('each river goes on without gaps', () => {
  for (const [, , ...p] of RIVERS) { expect(p.length % 2).toBe(0); for (let k = 2; k < p.length; k += 2) expect(Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1])).toBeLessThan(1600); }
});
