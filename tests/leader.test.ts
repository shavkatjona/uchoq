import { readFileSync, writeFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { afterEach, expect, it } from 'vitest';
import { PLANES } from '../src/planes';
import { AB_GATE, Flight } from '../src/sim/flight';
import { BRIDGES, CROSSINGS, RUN, blocked, floor, middle } from '../src/sim/gorge';
import { Strike } from '../src/sim/strike';
import { groundHeight, setGorge, setRelief } from '../src/sim/terrain-height';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));
afterEach(() => setGorge(null));

it('the leader flies as a jet can: never above 7.5 g, clear of rock and bridges', () => {
  const f = new Flight(), s = new Strike(), dt = 1 / 60; s.start(f);
  const seen = new Flight(); let off = 0, many = 0; seen.spec = PLANES.f18.flight; seen.startInAir(1000, 230, 1); seen.gear = 0;
  const p: Vector3[] = [], rpm: number[] = []; let worst = 0, low = Infinity, wrong = 0; const log: string[] = [];
  for (let t = 0; t < 90 && s.lead.pos.z < RUN.wall + 2500; t += dt) {
    // The player keeps 230 m/s right behind; only the leader is looked at.
    f.pos.z += 230 * dt; f.pos.x = middle(f.pos.z); f.pos.y = floor(f.pos.z) + 170; f.vel.set(0, 0, 230);
    const l = s.lead; s.phase = 'run'; s.seen = 0; s.left = 100; s.update(dt, f, () => {});
    p.push(l.pos.clone()); seen.mime(l.quat, null, 0, l.speed, dt); // what its wings and its mist go by
    seen.labour(l.speed, dt); rpm.push(seen.rpm);
    low = Math.min(low, l.pos.y - groundHeight(l.pos.x, l.pos.z));
    for (const c of CROSSINGS) if (Math.abs(c.z - l.pos.z) < 4) expect(blocked(c.kind, l.pos.x - middle(c.z), l.pos.y - floor(c.z), 9)).toBe(false);
    const n = p.length, k = 15; if (n <= 2 * k + 1) continue;
    const a = p[n - 1].clone().add(p[n - 1 - 2 * k]).addScaledVector(p[n - 1 - k], -2).divideScalar((k * dt) ** 2); a.y += 9.81;
    const g = a.length() / 9.81, up = new Vector3(0, 1, 0).applyQuaternion(l.quat).dot(a) / 9.81;
    worst = Math.max(worst, g); if (up < -1.2) wrong++; off += Math.abs(seen.load - up); many++;
    if (n % 30 === 0) log.push(`${l.pos.z.toFixed(0)} g ${g.toFixed(1)} up ${up.toFixed(1)} h ${(l.pos.y - floor(l.pos.z)).toFixed(0)}`);
  }
  if (process.env.TALK) writeFileSync(`${process.env.TALK}/leader.txt`, `${worst} ${low} ${wrong}\n${log.join('\n')}\n`);
  // Its engine works: less downhill, the burner only now and then
  const lit = rpm.filter((x) => x > AB_GATE).length / rpm.length; if (process.env.TALK) writeFileSync(`${process.env.TALK}/rpm.txt`, `${lit}\n${rpm.filter((_, i) => i % 60 === 0).map((x) => x.toFixed(2)).join(' ')}`);
  expect(Math.min(...rpm)).toBeLessThan(0.6); expect(lit).toBeGreaterThan(0.02); expect(lit).toBeLessThan(0.5);
  expect(off / many).toBeLessThan(0.4);
  expect(BRIDGES.high).toBeGreaterThan(0);
  expect(worst).toBeLessThan(7.5); expect(low).toBeGreaterThan(60); expect(wrong).toBeLessThan(20);
});

it('the leader is flown by hand: his wings are never quite still, and he strays a few metres from the middle', () => {
  const f = new Flight(), s = new Strike(), dt = 1 / 60; s.start(f);
  let still = 0, longest = 0, far = 0; const was = s.lead.quat.clone();
  for (let t = 0; t < 60; t += dt) {
    f.pos.z += 230 * dt; f.pos.x = middle(f.pos.z); f.pos.y = floor(f.pos.z) + 170; f.vel.set(0, 0, 230);
    s.phase = 'run'; s.seen = 0; s.left = 100; s.update(dt, f, () => {});
    still = was.angleTo(s.lead.quat) / dt < 0.01 ? still + dt : 0; was.copy(s.lead.quat);
    longest = Math.max(longest, still); far = Math.max(far, Math.abs(s.lead.pos.x - middle(s.lead.pos.z)));
  }
  expect(longest).toBeLessThan(0.3); expect(far).toBeGreaterThan(3); expect(far).toBeLessThan(5);
});
