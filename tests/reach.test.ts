import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { loud, reach } from '../src/sim/reach';

const at = new Vector3(), v = (z: number) => new Vector3(0, 0, z);
it('a bang is heard later by a jet that runs from it, sooner by one that comes, never by a supersonic one that leaves', () => {
  expect(reach(at, v(680), v(0))).toBeCloseTo(2); expect(reach(at, v(680), v(170))).toBeCloseTo(4); expect(reach(at, v(680), v(-340))).toBeCloseTo(1);
  expect(reach(at, v(680), v(400))).toBe(Infinity); expect(reach(at, v(680), v(-510))).toBeCloseTo(0.8); expect(reach(at, v(0), v(200))).toBe(0);
});
it('the moment found is the moment the sound is there', () => {
  const pos = new Vector3(300, 500, -400), vel = new Vector3(120, -60, 210), t = reach(at, pos, vel); expect(pos.addScaledVector(vel, t).length()).toBeCloseTo(340 * t);
});
it('further is quieter', () => { expect(loud(100)).toBe(1); expect(loud(1000)).toBeCloseTo(0.33, 1); expect(loud(3000)).toBeLessThan(0.15); });
