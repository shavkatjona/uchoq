import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { closing } from '../src/ui/hud';

const fall = (heightAboveGround: number, down: number, more = {}) => closing({ pullUp: false, onGround: false, vel: new Vector3(0, -down, -200), heightAboveGround, controls: { gearDown: false }, ...more });

test('the arrows come together as the ground comes near, and meet when it is time to pull', () => {
  expect(fall(3000, 50)).toBeNull(); expect(fall(300, 5)).toBeNull();
  const gaps = [420, 380, 340, 300, 260].map((h) => fall(h, 50)!);
  for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeLessThan(gaps[i - 1]);
  expect(gaps.at(-1)).toBeGreaterThan(0); expect(fall(200, 50, { pullUp: true })).toBe(0);
});

test('following the ground down a gentle hill they stay away until the X is near', () => {
  expect(fall(110, 15)).toBeNull(); expect(fall(130, 20)).toBeNull(); expect(fall(82, 15)).not.toBeNull(); expect(fall(440, 50)).not.toBeNull();
});

test('on final and on the wheels they stay away', () => {
  expect(fall(20, 4, { controls: { gearDown: true }, pullUp: true })).toBeNull(); expect(fall(0, 0, { onGround: true })).toBeNull();
});
