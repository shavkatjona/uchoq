import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PLANES } from '../src/planes';
import { CHUTE, Duel } from '../src/sim/duel';
import { Flight } from '../src/sim/flight';
import { Range } from '../src/sim/range';

describe('What floats goes with the wind', () => {
  it('balloons drift with the air, and stand still in a calm', () => {
    for (const speed of [0, 6]) {
      const f = new Flight(), r = new Range(() => -1e5, () => 0.5); f.startInAir(3000, 200, 0); f.setWind(speed, 1); r.start(f, PLANES.f16.gun);
      const was = r.balloons.map((b) => b.at.clone()), way = f.breeze.clone();
      for (let t = 0; t < 2; t += 0.05) r.update(0.05, f, false, () => {}, () => {});
      const gone = r.balloons[0].at.clone().sub(was[0]);
      expect(gone.length()).toBeCloseTo(speed * 1.5 * 2, 0); if (speed) expect(gone.normalize().dot(way.normalize())).toBeGreaterThan(0.999);
    }
  });

  it('a pilot who leaves his jet rises, slows, and sinks under the open canopy until he stands on the ground', () => {
    const f = new Flight(), d = new Duel(() => 0, () => 0.9); f.pos.set(0, 400, 0); f.vel.set(0, 0, -220); f.setWind(5, 1); d.fell(f);
    const go = (s: number) => { for (let t = 0; t < s; t += 1 / 30) d.drift(1 / 30, f, () => {}); };
    go(0.8); const c = d.chutes[0], from = c.at.y; go(CHUTE); expect(c.at.y).toBeGreaterThan(from);
    go(5); expect(c.move.y).toBeCloseTo(-6.5, 0); expect(new Vector3(c.move.x, 0, c.move.z).distanceTo(f.breeze)).toBeLessThan(0.5);
  });
});
