import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLANES, type PlaneId } from '../src/planes';
import { Assist, Steady } from '../src/sim/assist';
import { closing } from '../src/ui/hud';
import { Flight, scoreLanding } from '../src/sim/flight';
import { LOW, Low } from '../src/sim/low';
import { RANKS, kept, rank } from '../src/sim/rank';
import { middle } from '../src/sim/gorge';
import { RACE, Race } from '../src/sim/race';
import { Strike, pathHeight } from '../src/sim/strike';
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
    run(5, 0, 1); expect(f.vel.y).toBeGreaterThan(40); run(13, 0, -1); expect(f.vel.y).toBeLessThan(0); expect(f.crash).toBe(null);
  });
  it.each(all)('%s goes into a turn without a sag first and a nod after', (id) => {
    const f = new Flight(), a = new Assist(); f.spec = PLANES[id].flight; f.startInAir(2500, 220, 0.8); f.unrest = 0;
    let low = 0, most = 0;
    for (let t = 0; t < 6; t += 1 / 60) { a.fly(f, t > 1 ? 1 : 0, 0, 1 / 60); f.update(1 / 60); if (t > 1) { low = Math.min(low, f.vel.y); most = Math.max(most, f.load); } }
    expect(f.load).toBeGreaterThan(3); expect(low).toBeGreaterThan(-1.8); expect(most).toBeLessThan(f.load * 1.08);
  });
  it.each(all)('%s lies still with the wheels out, also in a gentle turn', (id) => {
    const f = new Flight(), a = new Assist(); f.spec = PLANES[id].flight; f.startOnFinal(5200); f.pos.y = 1500; f.unrest = 0;
    let low = 9, most = 0;
    for (let t = 0; t < 16; t += 1 / 60) {
      f.controls.throttle = Math.max(0.1, Math.min(0.95, f.spec.approach.throttle + 0.15 + (f.spec.approach.speed - f.indicated) * 0.05));
      a.fly(f, t > 8 && t < 12 ? 0.6 : 0, 0, 1 / 60); f.update(1 / 60); if (t > 4) { low = Math.min(low, f.load); most = Math.max(most, f.load); }
    }
    expect(low).toBeGreaterThan(0.85); expect(most).toBeLessThan(1.2);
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
  it.each(all)('%s rounds out by itself when the hand is late', (id) => {
    const f = new Flight(), a = new Assist(); f.spec = PLANES[id].flight; f.startOnFinal();
    for (let t = 0; t < 200 && !f.crash && !f.touchdown; t += dt) {
      const togo = f.pos.z - RUNWAY.aimZ, low = f.heightAboveGround < 30, line = togo * 0.0524 + 2;
      f.controls.throttle = f.heightAboveGround < 8 ? 0.1 : Math.max(0.1, Math.min(0.9, f.spec.approach.throttle + (f.spec.approach.speed - f.indicated) * 0.05));
      a.fly(f, Math.max(-0.5, Math.min(0.5, -f.pos.x * 0.006 - f.vel.x * 0.07)), low ? 0 : Math.max(-0.6, Math.min(0.6, (-f.speed * 0.052 + (line - f.pos.y) * 0.1 - f.vel.y) * 0.16)), dt); f.update(dt);
    }
    expect(f.crash).toBe(null); expect(f.touchdown!.sinkRate).toBeLessThan(id === 'f18' ? 5 : 3.5); // the F/A-18E is built to be put down firmly
  });
});

describe('low flying', () => {
  /** Holds a height over the ground two seconds ahead */
  const fly = (high: number) => {
    let warned = 0, steps = 0;
    const f = new Flight(), a = new Assist(), g = new Low(); f.spec = PLANES.f35.flight; g.start(f);
    for (let t = 0; t < 100 && g.phase === 'fly' && !f.crash; t += dt) {
      f.controls.throttle = 0.85; let up = -9;
      for (const s of [0.6, 1.5, 2.6, 4]) up = Math.max(up, Math.atan2(groundHeight(f.pos.x + f.vel.x * s, f.pos.z + f.vel.z * s) + high - f.pos.y, Math.hypot(f.vel.x, f.vel.z) * s));
      a.fly(f, 0, Math.max(-1, Math.min(1, (up - Math.asin(f.vel.y / f.speed)) * 6)), dt, false); f.update(dt); g.update(dt, f, () => {});
      steps++; if (closing(f)) warned++;
    }
    return { f, g, warned: warned / steps };
  };
  it('pays more the lower one flies, and nothing high up', () => {
    const [low, middle, high] = [45, 85, 260].map(fly);
    for (const x of [low, middle, high]) { expect(x.f.crash).toBe(null); expect(x.g.phase).toBe('done'); expect(x.warned).toBeLessThan(0.04); } // the arrows are no steady company
    expect(low.g.points).toBeGreaterThan(middle.g.points * 1.3); expect(high.g.points).toBeLessThan(middle.g.points * 0.25); expect(high.g.chain).toBe(1);
    expect([Math.round(low.g.points), Math.round(middle.g.points)].every((n) => n > 200 && n < 3500)).toBe(true);
  });
  it('begins above the ground', () => { const f = new Flight(), g = new Low(); g.start(f); expect(f.heightAboveGround).toBeGreaterThan(150); expect(g.left).toBe(LOW.time); });
});

describe('ranks', () => {
  it('rise with experience and end somewhere', () => {
    expect(rank(0)).toMatchObject({ name: 'Cadet [Kursant]', next: 'Lieutenant [Leytenant]', missing: 150, share: 0 });
    expect(rank(150).name).toBe('Lieutenant [Leytenant]'); expect(rank(1e6)).toMatchObject({ name: 'General', next: null, share: 1 });
    expect(RANKS.every((r, i) => !i || r[1] > RANKS[i - 1][1])).toBe(true);
    expect([kept(null), kept('x'), kept('-4'), kept('75')]).toEqual([0, 0, 0, 75]);
  });
});

describe('easy flying in the gorge', () => {
  const way = (z: number): [number, number] => [middle(z), pathHeight(z)];
  /** A calm hand: towards a point 450 m further along the way */
  const hand = (f: Flight, a: Assist, speed: number, gain: number) => {
    const z = f.pos.z + 450, [mx, my] = way(z), w = f.vel, far = Math.hypot(mx - f.pos.x, 450), side = Math.atan2(w.x * 450 - w.z * (mx - f.pos.x), w.x * (mx - f.pos.x) + w.z * 450), up = Math.atan2(my - f.pos.y, far) - Math.asin(w.y / f.speed);
    f.controls.throttle = Math.min(1, Math.max(0, (speed - f.speed) * 0.1 + 0.6));
    a.fly(f, Math.max(-1, Math.min(1, side * gain)), Math.max(-1, Math.min(1, up * gain)), 1 / 60, false, way);
  };
  it.each([150, 180, 210, 240])('the ring race at %i m/s: no crash, and a calm hand takes most rings', (speed) => {
    const f = new Flight(), r = new Race(), a = new Assist(); f.spec = PLANES.f35.flight; r.start(f, null);
    for (let t = 0; t < 200 && !f.crash && r.phase !== 'done'; t += 1 / 60) { hand(f, a, speed, 3); f.update(1 / 60); r.update(1 / 60, f, () => {}); }
    expect(f.crash).toBe(null); expect(r.phase).toBe('done'); expect(r.missed).toBeLessThanOrEqual(6); expect(RACE.from).toBeLessThan(RACE.to);
  });
  it.each([180, 220, 250])('the mountain mission at %i m/s reaches the ridge without a crash or being seen for long', (speed) => {
    const f = new Flight(), s = new Strike(), a = new Assist(); f.spec = PLANES.f18.flight; s.start(f);
    let seen = 0;
    for (let t = 0; t < 300 && !f.crash && s.phase === 'run'; t += 1 / 60) { hand(f, a, speed, 3); f.update(1 / 60); s.update(1 / 60, f, () => {}); if (s.visible) seen += 1 / 60; }
    expect(f.crash).toBe(null); expect(s.phase).toBe('attack'); expect(seen).toBeLessThan(3);
  });
});

it.each(Object.keys(PLANES) as PlaneId[])('%s never falls over in easy flying, however long the stick is held in the corner', (id) => {
  const f = new Flight(), a = new Assist(); f.spec = PLANES[id].flight; f.startInAir(1500, 200, 0.8);
  for (let i = 0; i < 720; i++) { a.fly(f, 1, 1, 1 / 60); f.update(1 / 60); expect(Math.abs(f.attitude().bank)).toBeLessThan(1.4); expect(f.attitude().pitch).toBeLessThan(1.3); }
});

it.each(Object.keys(PLANES) as PlaneId[])('%s climbs on with the stick held back for a minute, and never runs out of speed', (id) => {
  const f = new Flight(), a = new Assist(); f.spec = PLANES[id].flight; f.startInAir(600, 200, 0.75);
  for (let i = 0; i < 1800; i++) { a.fly(f, 0, 1, 1 / 30); f.update(1 / 30); expect(f.stalling).toBe(false); expect(f.vel.y).toBeGreaterThan(-3); }
  expect(f.pos.y).toBeGreaterThan(2200); expect(f.indicated).toBeGreaterThan(f.spec.approach.speed);
});

it.each(Object.keys(PLANES) as PlaneId[])('%s keeps turning level when the thumb slips a little up or down, and is not thrown down by a push in a steep bank', (id) => {
  const fly = (y: number) => {
    const f = new Flight(), a = new Assist(); f.spec = PLANES[id].flight; f.startInAir(3000, 230, 0.9); f.unrest = 0; let least = 9;
    for (let i = 0; i < 480; i++) { a.fly(f, -1, i < 180 ? 0 : y, 1 / 60); f.update(1 / 60); least = Math.min(least, f.load); }
    return { off: Math.abs(f.pos.y - 3000), load: f.load, least };
  };
  for (const y of [-0.15, 0.15]) { const r = fly(y); expect(r.off).toBeLessThan(40); expect(r.load).toBeGreaterThan(3); }
  expect(fly(-1).least).toBeGreaterThan(-1.2);
});

it.each(Object.keys(PLANES) as PlaneId[])('%s turns while it goes down with the stick in the lower corner, and a steep turn is there within two seconds', (id) => {
  const fly = (x: number, y: number, s: number) => {
    const f = new Flight(), a = new Assist(); f.spec = PLANES[id].flight; f.startInAir(4500, 220, 0.9); f.unrest = 0; let turned = 0, was = f.attitude().heading;
    for (let t = 0; t < s; t += 1 / 60) { a.fly(f, x, y, 1 / 60); f.update(1 / 60); const h = f.attitude().heading; turned += Math.atan2(Math.sin(h - was), Math.cos(h - was)); was = h; expect(Math.abs(f.attitude().bank)).toBeLessThan(1.85); }
    return { f, turned };
  };
  for (const side of [-1, 1]) { const { f, turned } = fly(side * 0.7, -0.7, 8); expect(turned * side).toBeGreaterThan(0.9); expect(f.vel.y).toBeLessThan(-30); expect(f.load).toBeGreaterThan(2.5); }
  expect(fly(1, 0, 2).f.load).toBeGreaterThan(2.8);
});

it.each(Object.keys(PLANES) as PlaneId[])('%s comes level by itself when let go in a dive, and keeps a gentle way down', (id) => {
  const fly = (y: number, push: number, free: number) => {
    const f = new Flight(), a = new Assist(); f.spec = PLANES[id].flight; f.startInAir(4500, 220, 0.8); f.unrest = 0; let most = 0;
    for (let t = 0; t < push + free; t += 1 / 30) { a.fly(f, 0, t < push ? y : 0, 1 / 30); f.update(1 / 30); if (t > push) most = Math.max(most, f.load); }
    return { down: -f.vel.y, high: f.pos.y, most };
  };
  const dive = fly(-1, 5, 12); expect(Math.abs(dive.down)).toBeLessThan(6); expect(dive.high).toBeGreaterThan(3000); expect(dive.most).toBeLessThan(4.6);
  const slope = fly(-0.5, 1, 12); expect(slope.down).toBeGreaterThan(12); expect(slope.most).toBeLessThan(2);
});

it.each(Object.keys(PLANES) as PlaneId[])('%s never starves its engine in easy flying, however the stick is pushed', (id) => {
  for (const x of [0, 0.2, 0.5, 1]) for (const from of [0, 1]) {
    const f = new Flight(), a = new Assist(); f.spec = PLANES[id].flight; f.startInAir(9000, 230, 0.8);
    // Pulled and pushed in turn as well: the path never comes to its end then.
    for (let t = 0; t < 40; t += 1 / 30) { a.fly(f, x, from && t % 4 < 1.2 ? 1 : -1, 1 / 30); f.update(1 / 30); expect(f.drained).toBeLessThan(7); }
  }
});

describe('the steadying hand in the air fight', () => {
  const fly = (right: number, up: number, hand = 0) => { const f = new Flight(), s = new Steady(); f.startInAir(3000, 230, 0.8); for (let i = 0; i < 30; i++) { Object.assign(f.controls, { pitch: hand, roll: 0, yaw: 0 }); s.aim(f, right, up, 1 / 60); } return f.controls; };
  it('moves the nose towards a jet close to the ring, and leaves one far from it alone', () => {
    expect(fly(0, 0.03).pitch).toBeGreaterThan(0.1); expect(fly(0, -0.03).pitch).toBeLessThan(-0.1); expect(fly(0.03, 0, 0.1).yaw).toBeGreaterThan(0.1); expect(fly(0.03, 0)).toMatchObject({ roll: 0, yaw: 0 });
    expect(fly(0.2, 0.1)).toMatchObject({ pitch: 0, roll: 0, yaw: 0 });
  });
  it('the hand always wins', () => expect(fly(0, -0.05, 1).pitch).toBeGreaterThan(0.6));
});
