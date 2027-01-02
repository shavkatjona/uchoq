import { expect, test } from 'vitest';
import { Euler } from 'three';
import { PLANES } from '../src/planes';
import { Flight } from '../src/sim/flight';
import { hint, turned } from '../src/ui/coach';

test('the take-off lesson ends with the first turn levelled out, and the next take-off begins anew', () => {
  const f = new Flight(); f.spec = PLANES.f35.flight; f.startOnRunway(); f.pos.y = 400; f.onGround = false; f.controls.gearDown = false; f.controls.flaps = 0;
  const at = (bank: number, heading: number, t: number) => { f.quat.setFromEuler(new Euler(0, -heading, -bank, 'YXZ')); f.vel.set(Math.sin(heading), 0, -Math.cos(heading)).multiplyScalar(150); hint(f, PLANES.f35, 'takeoff', t); return turned(f); };
  expect(at(0, 0, 20)).toBe(false); expect(at(0.9, 0, 22)).toBe(false); expect(at(0.9, 1, 30)).toBe(false); expect(at(0, 1, 33)).toBe(true);
  f.startOnRunway(); hint(f, PLANES.f35, 'takeoff', 0); expect(turned(f)).toBe(false);
});
