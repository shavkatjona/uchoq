import { expect, it } from 'vitest';
import { rounded } from '../src/audio';

it('sound that is too loud is rounded off, never cut square, and quiet sound is left alone', () => {
  expect(rounded(0.5)).toBe(0.5); expect(rounded(-0.7)).toBe(-0.7);
  let last = -2;
  for (let x = -2; x <= 2; x += 0.01) { const y = rounded(x); expect(Math.abs(y)).toBeLessThanOrEqual(1); expect(y).toBeGreaterThanOrEqual(last); last = y; }
  expect(rounded(0.75) - rounded(0.7)).toBeGreaterThan(0.04); // no corner where the bend begins
});
