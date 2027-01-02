import { expect, it } from 'vitest';
import { halos } from '../src/ui/canopy';

const own = { side: 0, wide: 0.9, beam: 0, flame: 0 }, at = (s: string) => +/at (-?[\d.]+)%/.exec(s)![1];
it('has red on the left and green on the right', () => {
  const [red, green] = halos(own);
  expect(red).toContain('170,34,22'); expect(at(red)).toBeLessThan(0);
  expect(green).toContain('30,160,84'); expect(at(green)).toBeGreaterThan(100);
});
it('shows only the red lamp with the head turned to the left wing, and the flame looking back', () => {
  const left = halos({ ...own, side: 1.85 });
  expect(left).toHaveLength(1); expect(at(left[0])).toBeCloseTo(50);
  expect(halos({ ...own, side: 2.6, flame: 1 }).join()).toContain('214,112,44');
});
it('lights the mist ahead only with the wheels out', () => {
  expect(halos(own).join()).not.toContain('196,204,200');
  expect(halos({ ...own, beam: 1 }).join()).toContain('196,204,200');
});
