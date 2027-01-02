import { expect, test } from 'vitest';
import { SPECS } from '../src/jets/specs'; import { Flight } from '../src/sim/flight'; import { mag, sway, warns } from '../src/jets/tomcat';

test('the floating compass comes after the jet, swings past and rests on its heading, also across north', () => {
  const f = new Flight(SPECS.f14, () => 0); f.heading = 350; sway(1 / 60, f); expect(mag.h).toBe(350); let past = 0; for (let i = 0; i < 240; i++) { f.heading = (f.heading + 10 / 60) % 360; sway(1 / 60, f); } const behind = f.heading - mag.h; expect(behind).toBeGreaterThan(2);
  for (let i = 0; i < 900; i++) { sway(1 / 60, f); past = Math.max(past, mag.h - f.heading); } expect(past).toBeGreaterThan(.5); expect(Math.abs(mag.h - f.heading)).toBeLessThan(.3); f.heading = 200; sway(1 / 60, f); expect(mag.h).toBe(200);
});
test('WHEELS warns only when the jet comes in with flaps and no wheels', () => {
  const f = new Flight(SPECS.f14, () => 0); f.fly(0, 400, 0, 77, 150, .5); f.gear = 0; f.flap = 1; for (const e of f.engines) e.n = .7; expect(warns.wheels(f)).toBe(true); f.gear = 1; expect(warns.wheels(f)).toBe(false); f.gear = 0; f.flap = 0; expect(warns.wheels(f)).toBe(false); f.flap = 1; for (const e of f.engines) e.n = .95; expect(warns.wheels(f)).toBe(false);
});
