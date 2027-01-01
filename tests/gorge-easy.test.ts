import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { afterAll, expect, it } from 'vitest';
import { PLANES } from '../src/planes';
import { Assist } from '../src/sim/assist';
import { Flight, clamp } from '../src/sim/flight';
import { RUN, middle } from '../src/sim/gorge';
import { Race } from '../src/sim/race';
import { Strike, pathHeight } from '../src/sim/strike';
import { setGorge, setRelief } from '../src/sim/terrain-height';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));
afterAll(() => setGorge(null));
const line = (z: number): [number, number] => [middle(z), pathHeight(z)];

/** A beginner with the easy controls: points the stick at the jet ahead, later at the target, and does what the words say, `late` seconds after seeing it. */
function fly(id: keyof typeof PLANES, late: number, eager: number) {
  const f = new Flight(), s = new Strike(), a = new Assist(), c: { x: number; y: number; w: string }[] = [], dt = 1 / 60; let flare = -9;
  f.spec = PLANES[id].flight; s.start(f);
  for (let t = 0; t < 200 && !f.crash && s.phase !== 'done' && s.phase !== 'lost'; t += dt) {
    const w = s.hint(f, false, t), to = (s.phase === 'attack' && !s.bombs.some((b) => b.own) && f.pos.z > RUN.ridge + 200 ? s.target.clone().add(new Vector3(0, 40, 0)) : s.lead.pos.clone()).sub(f.pos);
    let x = clamp(Math.atan2(to.z * f.vel.x - to.x * f.vel.z, to.x * f.vel.x + to.z * f.vel.z) * 3 * eager, -1, 1), y = clamp((Math.asin(to.y / to.length()) - Math.asin(f.vel.y / f.speed)) * 3 * eager, -1, 1);
    if (/Pull the stick down/.test(w)) { x = 0; y = f.attitude().pitch < 0.7 ? 0.8 : 0; } else if (/turn back/.test(w)) { x = w.includes('right') ? 0.6 : -0.6; y = 0.5; } else if (s.phase === 'home') x = y = 0;
    c.push({ x, y, w });
    const hand = c.length > late / dt ? c.shift()! : { x: 0, y: 0, w: '' };
    if (/Tap Drop/.test(hand.w) && !s.bombs.some((b) => b.own)) s.drop(f);
    if (/Tap Flares/.test(hand.w) && t - flare > 1) { s.flare(f); flare = t; }
    f.controls.throttle = 0.75; a.fly(f, hand.x, hand.y, dt, s.passed || s.phase === 'home', s.led(f) ? line : null, s.phase === 'attack');
    f.update(dt); s.update(dt, f, () => {});
  }
  return f.crash ?? (s.phase === 'done' ? 'done' : s.why);
}

it('with the easy controls a beginner who does what the words say flies the gorge mission to its end', () => {
  const ends: string[] = [];
  for (const id of ['f16', 'f35', 'f18', 'f22'] as const) for (const late of [0.25, 0.4]) for (const eager of [0.7, 1.1]) ends.push(`${id} ${late} ${eager} ${fly(id, late, eager)}`);
  // Before the help went on past the ridge, the jet sailed 600 m over the target and most of them ended in the wall behind it.
  expect(ends.filter((e) => !e.endsWith('done'))).toEqual([]);
}, 60_000);

it('with the easy controls a beginner flies the ring race to its end and misses few rings', () => {
  const missed: number[] = [], dt = 1 / 60;
  for (const id of ['f16', 'f35', 'f18', 'f22'] as const) for (const late of [0.25, 0.4]) for (const eager of [0.7, 1.1]) {
    const f = new Flight(), r = new Race(), a = new Assist(), c: { x: number; y: number; w: string }[] = []; f.spec = PLANES[id].flight; r.start(f, null); f.controls.throttle = 0.6;
    for (let t = 0; t < 200 && !f.crash && r.phase !== 'done'; t += dt) {
      const to = r.ring.at.clone().sub(f.pos);
      c.push({ w: r.hint(false), x: clamp(Math.atan2(to.z * f.vel.x - to.x * f.vel.z, to.x * f.vel.x + to.z * f.vel.z) * 3 * eager, -1, 1), y: clamp((Math.asin(to.y / to.length()) - Math.asin(f.vel.y / f.speed)) * 3 * eager, -1, 1) });
      const hand = c.length > late / dt ? c.shift()! : { x: 0, y: 0, w: '' };
      f.controls.throttle = clamp(f.controls.throttle + (/add throttle|throttle up/.test(hand.w) ? 1 : /slow down|Ease the throttle/.test(hand.w) ? -1 : 0) * dt * 0.5, 0.2, 1);
      a.fly(f, hand.x, hand.y, dt, false, line, true); f.update(dt); r.update(dt, f, () => {});
    }
    expect([id, late, eager, f.crash, r.phase]).toEqual([id, late, eager, null, 'done']); missed.push(r.missed);
  }
  // Six on average before the jet rolled over to come down behind the ridge
  expect(missed.reduce((x, y) => x + y, 0) / missed.length).toBeLessThan(2.5);
}, 60_000);
