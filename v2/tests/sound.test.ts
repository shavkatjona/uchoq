import { expect, test } from 'vitest';
import { rounded } from '../src/sound';
test('loud sound is rounded off, never cut square, quiet sound is left alone', () => { expect(rounded(.5)).toBe(.5); let last = -2; for (let x = -2; x <= 2; x += .01) { const y = rounded(x); expect(Math.abs(y)).toBeLessThanOrEqual(1); expect(y).toBeGreaterThanOrEqual(last); last = y; } expect(rounded(.65) - rounded(.6)).toBeGreaterThan(.045); });
