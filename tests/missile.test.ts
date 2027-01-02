import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PLANES } from '../src/planes';
import { Duel } from '../src/sim/duel';
import { Flight, clamp } from '../src/sim/flight';

/** An enemy's missile from `far` metres behind (180), beside (90) or ahead (0) of an F-35 at 240 m/s; `late`: it breaks hard in the last 900 m */
function chase(angle: number, far: number, late = false) {
  const f = new Flight(), d = new Duel(() => 0, () => 0.5) as any, a = angle * Math.PI / 180;
  f.spec = PLANES.f35.flight; d.start(f, PLANES.f35.gun, 0);
  f.pos.set(0, 3500, 0); f.vel.set(0, 0, -240); f.quat.identity(); f.controls.throttle = 1;
  for (let i = 0; i < 15; i++) f.update(1 / 30);
  const at = f.pos.clone().add(new Vector3(Math.sin(a) * far, 0, -Math.cos(a) * far)), speeds: number[] = []; let hit = false, t = 0;
  const m = { at, way: f.pos.clone().sub(at).normalize(), pull: new Vector3(), speed: 230, age: 0, after: null, foe: null, tried: true, easy: false, kind: 'heat', own: false, lit: true, side: 1, fall: new Vector3(), sure: true };
  d.missiles.push(m); d.lose = () => { hit = true; };
  for (; t < 20 && d.missiles.length && !hit; t += 1 / 30) {
    const turn = late && m.at.distanceTo(f.pos) < 900;
    f.controls.roll = clamp(((turn ? 1.4 : 0) - f.attitude().bank) * 2, -1, 1); f.controls.pitch = turn ? 1 : 0;
    f.update(1 / 30); d.chase(1 / 30, f, () => {}); speeds.push(m.speed);
  }
  return { hit, t, speeds };
}

describe('missiles', () => {
  it('get a jet that flies straight on, from ahead, from the side and from behind', () => {
    for (const [angle, far] of [[0, 2000], [0, 4300], [90, 2000], [90, 4300], [180, 2000]]) expect(chase(angle, far).hit, `${angle} ${far}`).toBe(true);
  });
  it('from behind can be shaken off by a hard break in the last moment, and do not come round for a second try', () => {
    for (const far of [1200, 2000]) { const r = chase(180, far, true); expect(r.hit, `${far}`).toBe(false); expect(r.t).toBeLessThan(10); }
  });
  it('gain speed while the motor burns and lose it afterwards', () => {
    const { speeds } = chase(180, 4300), top = Math.max(...speeds), at = speeds.indexOf(top) / 30;
    expect(top).toBeGreaterThan(550); expect(at).toBeGreaterThan(3.8); expect(at).toBeLessThan(4.5);
    expect(speeds[30] - speeds[0]).toBeLessThan(130); // a push, not a jump
    expect(speeds.at(-1)!).toBeLessThan(top * 0.8);
  });
});

describe('weapons aboard', () => {
  it('weigh on the jet, and the open doors slow it a little', () => {
    const f = new Flight(), d = new Duel(() => 0, () => 0.5); f.spec = PLANES.f35.flight; d.start(f, PLANES.f35.gun, 0);
    const clean = f.mass; d.update(1 / 30, f, false, () => {}, () => {}); expect(f.mass - clean).toBeGreaterThan(700);
    const fly = (doors: number) => { const g = new Flight(); g.spec = PLANES.f35.flight; g.startInAir(3000, 240, 0.7); g.doors = doors; for (let i = 0; i < 60; i++) { g.doors = doors; g.update(1 / 60); } return g.speed; };
    const lost = fly(0) - fly(1); expect(lost).toBeGreaterThan(0.2); expect(lost).toBeLessThan(6);
  });
});
