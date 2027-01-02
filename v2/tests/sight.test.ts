import { expect, test } from 'vitest';
import { Sight } from '../src/sim/sight';
const hold = (s: Sight, g: number, secs: number) => { for (let t = 0; t < secs; t += 1 / 60) s.step(1 / 60, g); return s.dim; };
test('sight: clear at six g, half gone after some seconds at nine, worse as the pilot tires, clear soon after', () => {
  const s = new Sight(); expect(hold(s, 1, 5)).toBe(0); expect(hold(s, 6, 5)).toBe(0); expect(s.css()).toBe(''); s.clear();
  expect(hold(s, 9, 1)).toBeLessThan(.35); const four = hold(s, 9, 3); expect(four).toBeGreaterThan(.35); expect(four).toBeLessThan(.65); expect(hold(s, 9, 8)).toBeGreaterThan(four + .15); expect(s.css()).toContain('radial'); expect(hold(s, 1, 2)).toBe(0); expect(s.css()).toBe('');
  s.clear(); hold(s, -2.8, 3); expect(s.red).toBeGreaterThan(.5); expect(s.dim).toBe(0);
});
