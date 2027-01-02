import { expect, it } from 'vitest';
import { angleTone } from '../src/audio';
import { PLANES } from '../src/planes';
import { Flight } from '../src/sim/flight';

const at = (deg: number, flaps = 0, gear = 1, yaw = 0) => { const f = new Flight(); f.startInAir(500, 80, 0.5); f.alpha = deg / 57.3; f.flaps = flaps; f.gear = gear; f.rates.yaw = yaw / 57.3; return f; };
it('F-16: silent on a normal approach, a steady tone from 15 degrees with the wheels down', () => {
  expect(angleTone(at(PLANES.f16.flight.approach.angle! * 57.3), 'f16')).toBe(0); expect(angleTone(at(15.5), 'f16')).toBe(Infinity); expect(angleTone(at(20, 0, 0), 'f16')).toBe(0);
});
it('F/A-18: beeps quicken with the angle and with yaw, then run together', () => {
  expect(angleTone(at(8.1, 1), 'f18')).toBe(0); expect(angleTone(at(14, 0.5), 'f18')).toBe(0); expect(angleTone(at(14, 1), 'f18')).toBeGreaterThan(1);
  expect(angleTone(at(25, 1), 'f18')).toBeGreaterThan(angleTone(at(16, 1), 'f18')); expect(angleTone(at(33, 1), 'f18')).toBe(Infinity);
  expect(angleTone(at(5, 0, 0, 50), 'f18')).toBeGreaterThan(1); expect(angleTone(at(5, 0, 0, 61), 'f18')).toBe(Infinity); expect(angleTone(at(30), undefined)).toBe(0);
});
