import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { PLANES } from '../src/planes';
import { Flight, clamp } from '../src/sim/flight';
import { RUN, floor, middle } from '../src/sim/gorge';
import { Strike } from '../src/sim/strike';
import { groundHeight, setGorge, setRelief } from '../src/sim/terrain-height';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));
afterEach(() => setGorge(null));

/** Steers towards a point as a careful player would: bank first, then pull. */
function steer(f: Flight, to: Vector3) {
  const back = new Quaternion().copy(f.quat).invert(), way = f.vel.clone().normalize();
  const turn = to.clone().sub(f.pos).normalize().sub(way).multiplyScalar(f.speed * 0.9).add(new Vector3(0, 9.81, 0));
  const b = turn.applyQuaternion(back), bank = Math.atan2(b.x, Math.max(b.y, 0.5));
  f.controls.roll = clamp(bank * 1.6, -0.8, 0.8);
  f.controls.pitch = clamp((b.y - 9.81 * Math.max(0, new Vector3(0, 1, 0).applyQuaternion(back).y)) / 45, -0.5, 1);
}

function fly(dt: number, height: number, drop = true) {
  const f = new Flight(), s = new Strike(), hits: boolean[] = [];
  f.spec = PLANES.f35.flight;
  s.start(f);
  for (let t = 0; t < 150 && !f.crash && s.phase !== 'done' && s.phase !== 'lost'; t += dt) {
    const z = f.pos.z + 900, to = new Vector3(middle(z), floor(z) + height, z);
    if (s.phase === 'attack') to.copy(s.target).setY(s.target.y + 60);
    if (s.phase === 'home' || s.bombs.length) to.set(middle(z), f.pos.z < RUN.wall ? f.pos.y + 700 : floor(RUN.wall) + 300, z);
    steer(f, to);
    f.update(dt);
    if (drop && s.ready(f) && !s.bombs.length && s.spot.distanceTo(s.target) < 90) s.drop(f);
    s.update(dt, f, (_, hit) => hits.push(hit));
  }
  return { f, s, hits };
}

describe('gorge mission', () => {
  it('can be flown: low through the gorge, one bomb, over the wall and home', () => {
    for (const dt of [1 / 60, 1 / 10]) {
      const { f, s, hits } = fly(dt, 150);
      expect(f.crash).toBeNull();
      expect(s.phase).toBe('done');
      expect(hits).toEqual([true]);
      expect(s.seen).toBe(0);
      expect(s.left).toBeGreaterThan(20);
    }
  });

  it('is lost when the jet flies high in sight of the radar, or passes without a hit', () => {
    const high = fly(1 / 30, 700);
    expect([high.s.phase, high.s.why]).toEqual(['lost', 'seen']);
    const idle = fly(1 / 30, 150, false);
    expect(idle.f.crash === 'terrain' || idle.s.why === 'missed').toBe(true);
  });

  it('leaves the real relief as it was when the mission is over', () => {
    const was = groundHeight(-1500, -44_000), f = new Flight();
    new Strike().start(f);
    expect(groundHeight(middle(-44_000), -44_000)).toBeCloseTo(floor(-44_000), -1);
    setGorge(null);
    expect(groundHeight(-1500, -44_000)).toBe(was);
  });
});
