import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { PLANES } from '../src/planes';
import { Flight } from '../src/sim/flight';
import { setRelief } from '../src/sim/terrain-height';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));

/** Somebody who throws stick, pedals, lever and switches about without any sense, on quick screens and on slow ones */
for (const id of Object.keys(PLANES) as (keyof typeof PLANES)[]) it(`${id}: nothing a player does breaks the flight, and the load stays within what the jet allows`, () => {
  let seed = 11; const dice = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let most = 1, least = 1;
  for (let n = 0; n < 40; n++) {
    const f = new Flight(), dt = n % 3 ? 1 / 60 : 1 / 20; f.spec = PLANES[id].flight; f.startInAir(1500 + dice() * 9000, 90 + dice() * 250, dice());
    const hand = () => Math.max(-1, Math.min(1, dice() * 2.4 - 1.2));
    for (let t = 0, next = 0; t < 60 && !f.crash; t += dt) {
      if (t >= next) { next = t + 0.3 + dice() * 4; const gear = dice() < 0.1; Object.assign(f.controls, { pitch: hand(), roll: hand(), yaw: dice() < 0.3 ? hand() : 0, throttle: dice(), gearDown: gear, flaps: gear ? 1 : 0, brake: dice() < 0.2 }); }
      f.update(dt);
      if (![f.pos.x, f.pos.y, f.pos.z, f.vel.x, f.vel.y, f.quat.w, f.load, f.alpha, f.fuel].every(Number.isFinite)) throw new Error(`flight ${n}, second ${t}`);
      most = Math.max(most, f.load); least = Math.min(least, f.load);
    }
  }
  expect(most).toBeLessThan(PLANES[id].flight.maxLoad + 1.1); expect(least).toBeGreaterThan(-4.3);
});
