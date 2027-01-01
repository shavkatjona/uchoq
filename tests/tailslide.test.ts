import { expect, it } from 'vitest';
import { PLANES } from '../src/planes';
import { Flight } from '../src/sim/flight';

/** Straight up with little power, until the speed is gone, hands off after that */
for (const id of ['f16', 'f18', 'f22'] as const) it(`${id} hangs, slides back and then swings its nose down`, () => {
  const f = new Flight();
  f.spec = PLANES[id].flight;
  f.startInAir(4000, 200, 0);
  f.controls.gearDown = false; f.gear = 0;
  let back = 0, sank = 0, slow = 0, last = f.quat.clone(), down = 0;
  for (let t = 0; t < 45; t += 1 / 60) {
    f.controls.throttle = t > 4 ? 0.1 : 0.9;
    f.controls.pitch = f.attitude().pitch < 1.45 && t < 9 ? 1 : 0;
    f.update(1 / 60);
    const turn = last.angleTo(f.quat) * 60;
    last = f.quat.clone();
    if (f.speed < 12) slow = Math.max(slow, turn);
    if (f.vel.y < -5 && f.attitude().pitch > 0.9) { back += 1 / 60; sank = Math.max(sank, -f.vel.y); expect(f.indicated).toBeLessThan(5); }
    if (!down && back && f.attitude().pitch < -0.5) down = t;
  }
  // Without speed nothing can turn it fast.
  expect(slow).toBeLessThan(0.4);
  expect(back).toBeGreaterThan(1.5);
  expect(sank).toBeGreaterThan(20);
  expect(down).toBeGreaterThan(0);
  // It flies again by itself.
  expect(f.stalling).toBe(false);
  expect(f.indicated).toBeGreaterThan(70);
});
