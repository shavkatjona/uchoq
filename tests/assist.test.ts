import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLANES, type PlaneId } from '../src/planes';
import { Assist } from '../src/sim/assist';
import { Flight, scoreLanding } from '../src/sim/flight';
import { LOW, Low } from '../src/sim/low';
import { RANKS, kept, rank } from '../src/sim/rank';
import { RUNWAY, groundHeight, setRelief } from '../src/sim/terrain-height';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));
const all = Object.keys(PLANES) as PlaneId[], dt = 1 / 30;

describe('easy flying', () => {
  it.each(all)('%s turns with the stick aside, keeps its height, and levels when let go', (id) => {
    const f = new Flight(), a = new Assist(); f.spec = PLANES[id].flight; f.startInAir(2500, 210, 0.8);
    const run = (s: number, x: number, y: number) => { for (let t = 0; t < s; t += dt) { a.fly(f, x, y, dt); f.update(dt); } };
    run(3, 0, 0); const high = f.pos.y, from = f.attitude().heading;
    run(8, 1, 0); expect(f.attitude().bank).toBeGreaterThan(0.8); expect(Math.abs(f.pos.y - high)).toBeLessThan(90); expect((f.attitude().heading - from + 7) % (Math.PI * 2)).toBeGreaterThan(0.9);
    run(4, 0, 0); expect(Math.abs(f.attitude().bank)).toBeLessThan(0.05); expect(Math.abs(f.vel.y)).toBeLessThan(6);
    run(5, 0, 1); expect(f.vel.y).toBeGreaterThan(40); run(11, 0, -1); expect(f.vel.y).toBeLessThan(0); expect(f.crash).toBe(null);
  });
  it.each(all)('%s pulls away from the ground by itself', (id) => {
    const f = new Flight(), a = new Assist(); f.spec = PLANES[id].flight; f.startInAir(1500, 200, 0.7);
    for (let t = 0; t < 40; t += dt) { a.fly(f, 0.2, -1, dt); f.update(dt); }
    expect(f.crash).toBe(null);
  });
  it.each(all)('%s can be landed with small movements of the stick', (id) => {
    const f = new Flight(), a = new Assist(); f.spec = PLANES[id].flight; f.setWind(3, 0.9); f.startOnFinal();
    for (let t = 0; t < 200 && !f.crash && !(f.touchdown && f.speed < 3); t += dt) {
      const togo = f.pos.z - RUNWAY.aimZ, h = f.heightAboveGround, V = f.spec.approach.speed, c = f.controls;
      if (f.onGround) { c.pitch = c.roll = 0; c.throttle = 0; c.brake = f.speed < 80; c.yaw = Math.max(-0.3, Math.min(0.3, -f.pos.x * 0.004 - f.vel.x * 0.03)); }
      else {
        const line = (togo - 120) * 0.0524 + 2, sink = h < 12 ? -(0.8 + h * 0.3) : -f.speed * 0.052 + Math.max(-2, Math.min(2, (line - f.pos.y) * 0.1));
        c.throttle = Math.max(0.1, Math.min(0.9, f.spec.approach.throttle + (V - f.indicated) * 0.05)); if (h < 4) c.throttle = 0.1;
        a.fly(f, Math.max(-0.5, Math.min(0.5, -f.pos.x * 0.006 - f.vel.x * 0.07)), Math.max(-0.6, Math.min(0.6, (sink - f.vel.y) * 0.16)), dt);
      }
      f.update(dt);
    }
    expect(f.crash).toBe(null); expect(scoreLanding(f.touchdown!).total).toBeGreaterThan(60);
  });
});

describe('low flying', () => {
  /** Holds a height over the ground two seconds ahead */
  const fly = (high: number) => {
    const f = new Flight(), a = new Assist(), g = new Low(); f.spec = PLANES.f35.flight; g.start(f);
    for (let t = 0; t < 100 && g.phase === 'fly' && !f.crash; t += dt) {
      f.controls.throttle = 0.85; let up = -9;
      for (const s of [0.6, 1.5, 2.6, 4]) up = Math.max(up, Math.atan2(groundHeight(f.pos.x + f.vel.x * s, f.pos.z + f.vel.z * s) + high - f.pos.y, Math.hypot(f.vel.x, f.vel.z) * s));
      a.fly(f, 0, Math.max(-1, Math.min(1, (up - Math.asin(f.vel.y / f.speed)) * 6)), dt, false); f.update(dt); g.update(dt, f, () => {});
    }
    return { f, g };
  };
  it('pays more the lower one flies, and nothing high up', () => {
    const [low, middle, high] = [45, 85, 260].map(fly);
    for (const x of [low, middle, high]) { expect(x.f.crash).toBe(null); expect(x.g.phase).toBe('done'); }
    expect(low.g.points).toBeGreaterThan(middle.g.points * 1.3); expect(high.g.points).toBeLessThan(middle.g.points * 0.25); expect(high.g.chain).toBe(1);
    expect([Math.round(low.g.points), Math.round(middle.g.points)].every((n) => n > 200 && n < 3500)).toBe(true);
  });
  it('begins above the ground', () => { const f = new Flight(), g = new Low(); g.start(f); expect(f.heightAboveGround).toBeGreaterThan(150); expect(g.left).toBe(LOW.time); });
});

describe('ranks', () => {
  it('rise with experience and end somewhere', () => {
    expect(rank(0)).toMatchObject({ name: 'Kursant', next: 'Leytenant', missing: 150, share: 0 });
    expect(rank(150).name).toBe('Leytenant'); expect(rank(1e6)).toMatchObject({ name: 'General', next: null, share: 1 });
    expect(RANKS.every((r, i) => !i || r[1] > RANKS[i - 1][1])).toBe(true);
    expect([kept(null), kept('x'), kept('-4'), kept('75')]).toEqual([0, 0, 0, 75]);
  });
});
