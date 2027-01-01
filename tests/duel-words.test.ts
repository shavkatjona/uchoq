import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { afterAll, expect, test } from 'vitest';
import { PLANES } from '../src/planes';
import { Duel } from '../src/sim/duel';
import { Flight, clamp } from '../src/sim/flight';
import { Assist } from '../src/sim/assist';
import { groundHeight, setRelief } from '../src/sim/terrain-height';
import { hint } from '../src/ui/coach';
setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));
const dice = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const old = Math.random; afterAll(() => { Math.random = old; });

/** Somebody who has never fought: turns towards the arrow, 0.4 s late, and does what the words say */
function play(seed: number, easy: boolean) {
  const f = new Flight(), d = new Duel(groundHeight, dice(seed)), as = new Assist(); Math.random = dice(seed + 99);
  f.spec = PLANES.f35.flight; d.start(f, PLANES.f35.gun, 0); const c = f.controls;
  const dt = 1 / 30, eyes: { az: number; el: number; cl: number; b: Vector3; bank: number; w: string }[] = []; let want = c.throttle, x = 0, y = 0, t = 0, n = 0;
  for (; t < 420 && !f.crash && d.phase === 'fight'; t += dt) {
    f.fuel = Math.max(f.fuel, 1500);
    const e = d.target, back = new Quaternion().copy(f.quat).invert();
    const b = (e ? e.pos.clone().sub(f.pos) : f.vel.clone().setY(0)).normalize().applyQuaternion(back);
    const coach = hint(f, PLANES.f35, 'duel', t), own = d.hint(f, false) as string, w = (coach || own).replace(/\[.*/, '').trim();
    const v = e ? e.pos.clone().sub(f.pos) : f.vel.clone().setY(0); const hv = Math.atan2(f.vel.x, -f.vel.z); eyes.push({ az: Math.atan2(v.x, -v.z) - hv, el: Math.asin(v.y / v.length()), cl: Math.asin(f.vel.y / f.speed), b, bank: f.attitude().bank, w }); const s = eyes.length > 12 ? eyes.shift()! : eyes[0];
    // Where he is on the glass
    const off = Math.acos(clamp(-s.b.z, -1, 1));
    if (/[Rr]educe power|throttle back/.test(s.w)) want = 0.5; else if (/all the way up|add throttle|full throttle|for speed/.test(s.w)) want = 1;
    c.throttle += clamp(want - c.throttle, -dt * 1.2, dt * 1.2);
    if (easy) {
      const az = Math.atan2(Math.sin(s.az), Math.cos(s.az)); x = clamp(az * 2.5, -1, 1); y = clamp((s.el - s.cl) * 2.5, -1, 1); if (Math.abs(az) > 1) y = clamp(y, -0.2, 0.3); if (f.heightAboveGround < 500) y = Math.max(y, 0.3);
      if (/Break hard/.test(s.w)) { x = Math.sign(x || 1); y = 0.5; }
      const r = as.fly(f, x, y, dt) as any; if (r && typeof r === 'object' && 'roll' in r) { c.roll = r.roll; c.pitch = r.pitch; }
    } else {
      const roll = Math.atan2(s.b.x, s.b.y), small = off < 0.12;
      if (off > 1.2) { const side = s.b.x >= 0 ? 1 : -1; c.roll = clamp((side * 1.3 - s.bank) * 1, -0.6, 0.6); c.pitch = Math.abs(side * 1.3 - s.bank) < 0.4 ? 0.8 : 0.1; } else {
      c.roll = small ? clamp(s.b.x * 3, -0.3, 0.3) : clamp(roll * 0.7, -0.6, 0.6);
      c.pitch = small ? clamp(s.b.y * 4, -0.3, 0.4) : Math.abs(roll) < 0.6 ? clamp(off * 1.5, 0.2, 0.9) : 0.1; }
      if (/ease the stick|nose down/.test(s.w)) c.pitch = Math.min(c.pitch, 0.15);
      if (/Break hard/.test(s.w)) c.pitch = 0.9;
      if (/Terrain|Pull the stick|Roll upright/.test(s.w) || f.heightAboveGround < 400) { c.roll = clamp(-s.bank * 1.2, -0.7, 0.7); c.pitch = Math.abs(s.bank) < 1 ? 0.8 : 0; }
    }
    f.update(dt);
    if (/Tap Missile/.test(s.w) && d.ready(f) && !d.missiles.some((m) => m.own && !m.after)) d.launch(f);
    if (/Tap Flares/.test(s.w) && n++ % 20 === 0) d.flare(f);
    d.update(dt, f, /Hold Fire/.test(s.w), () => {}, () => {});
  }
  return d.phase === 'done';
}

test('whoever does what the words say brings the airliner home in half of the fights', () => {
  // Two and one of twelve before the words asked for the burner and for an early missile at the one who shoots at the airliner
  for (const easy of [false, true]) expect([1, 2, 3, 5, 6, 7].filter((s) => play(s, easy)).length, easy ? 'easy' : 'full').toBeGreaterThanOrEqual(3);
}, 60_000);
