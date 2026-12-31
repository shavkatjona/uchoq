import { expect, it } from 'vitest';
import { PLANES, type PlaneId } from '../src/planes';
import { Flight } from '../src/sim/flight';

it.each(Object.keys(PLANES) as PlaneId[])('%s dips its nose under the brakes and comes up again', (id) => {
  const f = new Flight(), dt = 1 / 60; f.spec = PLANES[id].flight; f.startOnRunway(); f.vel.z = -40; f.controls.throttle = 0; f.controls.brake = false;
  const run = (s: number) => { for (let i = 0; i < s * 60; i++) f.update(dt); return f.attitude().pitch * 57.3; };
  expect(Math.abs(run(1))).toBeLessThan(0.2); f.controls.brake = true;
  expect(run(3)).toBeLessThan(-1); const high = f.pos.y; expect(Math.abs(run(14))).toBeLessThan(0.2); expect(f.speed).toBeLessThan(0.3); expect(Math.abs(f.pos.y - high)).toBeLessThan(0.08); expect(f.crash).toBe(null);
});
