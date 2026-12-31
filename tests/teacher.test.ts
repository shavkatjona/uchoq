import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PLANES, type PlaneId } from '../src/planes';
import { Radio } from '../src/radio';
import { Flight, scoreLanding } from '../src/sim/flight';
import { Range } from '../src/sim/range';
import { Strike } from '../src/sim/strike';
import { ROUND, Teacher } from '../src/sim/teacher';
import { groundHeight, setRelief } from '../src/sim/terrain-height';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));

describe('the instructor', () => {
  for (const id of Object.keys(PLANES) as PlaneId[]) it(`lands the ${id} for nearly all the points, in any wind the game makes`, () => {
    for (const [head, side] of [[2, 0.35], [3.5, 1.4], [5.5, -1.4], [2, -1.4], [5.5, 0.5]]) for (const dt of [1 / 60, 1 / 25]) {
      const f = new Flight(), t = new Teacher(); f.spec = PLANES[id].flight; f.setWind(head, side); t.begin(f);
      let time = 0, off = 0, bank = 0;
      for (; time < 200 && !f.crash && !(f.touchdown && f.speed < 2); time += dt) {
        t.fly(dt, f); f.update(dt);
        if (f.pos.z < 5000 && !f.onGround && f.heightAboveGround > 12) off = Math.max(off, Math.abs(f.alpha - f.spec.approach.angle));
        bank = Math.max(bank, Math.abs(f.attitude().bank));
      }
      expect(f.crash).toBeNull();
      expect(scoreLanding(f.touchdown!).total).toBeGreaterThanOrEqual(95);
      // The sign beside the circle says that the speed is right, as the voice does.
      // A gust of the rough wind near the ground may push it half a degree further for a moment.
      expect(off).toBeLessThan(0.062);
      expect(bank).toBeLessThan(0.3);
    }
  });

  for (const id of Object.keys(PLANES) as PlaneId[]) it(`says everything while the ${id} comes in, and nothing at the wrong time`, () => {
    for (const head of [2, 5.5]) {
      const f = new Flight(), t = new Teacher(), strike = new Strike(), range = new Range(groundHeight); f.spec = PLANES[id].flight; f.setWind(head, 0.5); t.begin(f);
      let time = 0, busy = 0, touched = 0, round = 0;
      const radio = new Radio((_, long, clear) => { expect(clear).toBe(true); expect(time).toBeGreaterThan(busy - 0.05); busy = time + long; }, () => { busy = time; });
      radio.start();
      for (; time < 200 && !(f.touchdown && f.speed < 1); time += 1 / 30) {
        t.fly(1 / 30, f); f.update(1 / 30);
        if (!round && f.heightAboveGround < ROUND) round = time;
        if (!touched && f.onGround) touched = time;
        radio.update(1 / 30, { flight: f, plane: PLANES[id], mission: 'landing', elapsed: time, range, strike, taught: true });
      }
      for (let i = 0; i < 900; i++) { time += 1 / 30; radio.update(1 / 30, null); }
      const at = (line: string) => radio.log.find((l) => l.id === line)!.at;
      expect(radio.log.map((l) => l.id)).toEqual(['u_hi', 'u_path', 'u_aim', 'u_centre', 'u_speed', 'u_slope', 'u_calm', 'u_ready', 'u_flare', 'u_touch', 'u_brake', 'u_points']);
      expect(Math.abs(at('u_flare') - round)).toBeLessThan(2.5);
      expect(at('u_touch') - touched).toBeLessThan(2);
    }
  });

  for (const id of Object.keys(PLANES) as PlaneId[]) it(`keeps wheels and tail of the ${id} out of the runway, however high the nose is`, () => {
    for (const pitch of [0, 0.1, 0.2, 0.3, 0.36]) {
      const f = new Flight(), { main, tail } = PLANES[id].flight.feet; f.spec = PLANES[id].flight; f.startOnFinal();
      f.pos.set(0, 3.6, 900); f.vel.set(0, -1.2, -f.spec.approach.speed * 0.9); f.quat.setFromAxisAngle(new Vector3(1, 0, 0), pitch);
      f.controls.throttle = 0; f.rpm = 0.4; // the thrust still left as the lever is closed
      for (let t = 0; t < 14 && !f.crash; t += 1 / 60) {
        f.controls.pitch = pitch > 0.25 && t < 1 ? 1 : 0; f.update(1 / 60);
        const now = f.attitude().pitch, below = (z: number, y: number) => f.pos.y + z * -Math.sin(now) - y * Math.cos(now);
        // The legs give way a little, the tail does not.
        expect(below(main, 2 - Math.max(0, f.strut))).toBeGreaterThan(-0.05);
        expect(below(...tail)).toBeGreaterThan(-0.06);
      }
      expect(f.touchdown).toBeTruthy();
    }
  });
});
