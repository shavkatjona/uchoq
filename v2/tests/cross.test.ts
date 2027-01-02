import { expect, test } from 'vitest';
import { Flight } from '../src/sim/flight'; import { Systems } from '../src/sim/systems'; import { Flow } from '../src/flow'; import { Robot } from '../src/sim/robot'; import { SPECS } from '../src/jets/specs'; import { field, world } from '../src/world/field'; import type { JetId } from '../src/jets/model';
// the strongest wind of the game, right across: the jet stays on the 40 m of paving, landing in rain and taking off with nobody on the pedals
const all = (['f14', 'f35', 'f22'] as JetId[]).flatMap((id) => [347, 167].map((from) => [id, from] as [JetId, number])), blow = (f: Flight, from: number) => { const d = from * Math.PI / 180; f.wind.set(-Math.sin(d) * 6, 0, Math.cos(d) * 6); };
test.each(all)('%s lands on a wet runway with the wind from %i', (id, from) => {
  const f = new Flight(SPECS[id], () => 0), s = new Systems(id, f), w = new Flow(s, f), r = new Robot(w, 1), p = world(9000, 0, 440); f.onRunway = (x, z) => Math.abs(field({ x, z } as never)[1]) < 20; f.wet = 1; blow(f, from); s.ready(); s.on.park = f.c.park = false; s.on.gear = f.c.gear = false; f.fly(p.x, p.y, p.z, 256.6, 200, .5); w.go('down');
  let side = 0; for (let i = 0; i < 60 * 500 && !w.at('vacate') && !f.crashed; i++) { r.step(1 / 60); s.step(1 / 60); f.step(1 / 60); w.update(1 / 60); if (f.touch.n) side = Math.max(side, Math.abs(field(f.pos)[1])); } console.log('CROSS', id, from, side.toFixed(1)); expect(f.crashed).toBe(''); expect(side).toBeLessThan(15);
}, 60000);
test.each(all)('%s rolls to take-off by itself with the wind from %i', (id, from) => {
  const f = new Flight(SPECS[id], () => 0), s = new Systems(id, f), p = world(-1150, 0); blow(f, from); s.ready(); s.on.park = f.c.park = false; f.flap = 1; f.park(p.x, p.z, 76.6); for (let t = 0; t < 60 && f.cas * 1.944 < SPECS[id].rot; t += 1 / 60) { f.c.throttle = 1; s.step(1 / 60); f.step(1 / 60); } const side = Math.abs(field(f.pos)[1]), turned = f.heading - 76.6; console.log('OFF', id, from, side.toFixed(1)); expect(side).toBeLessThan(12); expect(Math.sign(turned)).toBe(from === 347 ? -1 : 1);
});
const rows = all.flatMap(([a, b]) => [3, 6].flatMap((v) => [.33, .6, 1].map((k) => [a, b, v, k] as [JetId, number, number, number])));
test.each(rows)('%s stays on the wet runway when a player does nothing but what the card says, 0.6 s late, wind from %i at %f m/s, with %f of the stick', (id, from, v, k) => {
  const f = new Flight(SPECS[id], () => 0), s = new Systems(id, f), w = new Flow(s, f), r = new Robot(w, 1), p = world(9000, 0, 440); f.onRunway = (x, z) => Math.abs(field({ x, z } as never)[1]) < 20; f.wet = 1; blow(f, from); f.wind.multiplyScalar(v / 6); s.ready(); s.on.park = f.c.park = false; s.on.gear = f.c.gear = false; f.fly(p.x, p.y, p.z, 256.6, 200, .5); w.go('down');
  let side = 0; const said: string[] = []; for (let i = 0; i < 60 * 500 && !f.crashed && !(f.touch.n && f.cas * 1.944 < 25); i++) { r.step(1 / 60);
    if (f.touch.n && f.onGround) { const h = (f.heading - 256.6 + 540) % 360 - 180; said.push(w.aside()); const old = said[Math.max(0, said.length - 36)]; f.c.roll = 0; f.c.brake = .9; f.c.throttle = 0; f.c.yaw = old.includes('o‘ngga') ? k : old.includes('chapga') ? -k : old ? Math.abs(h) < 1.5 ? 0 : h > 0 ? -k : k : 0; }
    s.step(1 / 60); f.step(1 / 60); w.update(1 / 60); if (f.touch.n) side = Math.max(side, Math.abs(field(f.pos)[1])); } console.log('WORDS', id, from, v, k, side.toFixed(1)); expect(f.crashed).toBe(''); expect(side).toBeLessThan(18);  
}, 60000);
