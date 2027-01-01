import { expect, test } from 'vitest';
import { Flight } from '../src/sim/flight'; import { Hands, Systems } from '../src/sim/systems'; import { Flow, beam } from '../src/flow'; import { Helper } from '../src/sim/helper'; import { Autopilot } from '../src/sim/autopilot'; import { SPECS } from '../src/jets/specs'; import { world } from '../src/world/field'; import { clamp } from '../src/maths'; import type { JetId } from '../src/jets/model';
const ALL = ['f14', 'f35', 'f22'] as JetId[], H = 1 / 60;
/** A landing from 12 km, 250 m aside. `hand` says what the thumb does, half a second late; throttle automatic as the help has it. */
function land(id: JetId, help: boolean, hand: (f: Flight, t: number) => [number, number]) {
  const s0 = SPECS[id], f = new Flight(s0, () => 0), s = new Systems(id, f), w = new Flow(s, f), h = new Hands(), a = new Helper(), g = new Autopilot(), p = world(-400 + 12000, 250); f.onRunway = () => true; s.ready(); s.on.park = f.c.park = false; s.on.gear = f.c.gear = s.on.flap = false; f.fly(p.x, 600, p.z, 256.6, 200, .35); f.fuel = s0.fuel * .7; w.go('down'); const late: [number, [number, number]][] = []; let now: [number, number] = [0, 0];
  for (let i = 0; i < 60 * 300 && !f.touch.n && !f.crashed; i++) {
    const t = i * H; if (i === 60) s.press('gear'); if (i === 300 && id === 'f14') s.press('flap'); if (i % 20 === 0) late.push([t + .5, hand(f, t)]); while (late.length && late[0][0] <= t) now = late.shift()![1];
    h.step(H, { p: now[0], r: now[1], y: 0 }, true, f.gear > .5); f.c.pitch = h.p; f.c.roll = h.r; f.c.yaw = 0; g.speed(f, H, s0.app + 3); if (help) a.step(w, H, true); s.step(H); f.step(H); w.update(H);
  }
  return { vs: f.touch.vs, aside: Math.abs(beam(f).v), on: !!f.touch.n && !f.crashed && beam(f).d > -2000 && beam(f).d < 700, why: f.crashed };
}
test.each(ALL)('%s lands with the stick let go when the help is on', (id) => { const r = land(id, true, () => [0, 0]); console.log('HELP', id, JSON.stringify(r)); expect(r.on).toBe(true); expect(r.vs).toBeLessThan(3); expect(r.aside).toBeLessThan(8); });
// a clumsy thumb: sees roughly where to go, pushes half the travel or nothing, sometimes the wrong way
const clumsy = (seed: number) => { let n = seed; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647; return (f: Flight): [number, number] => { const b = beam(f), want = clamp(b.loc * 8, -25, 25) - f.bank * 57.3; if (rnd() < .6) return [0, 0]; const bad = rnd() < .15 ? -1 : 1; return [Math.abs(b.gs) > .4 ? Math.sign(b.gs) * .25 * bad : 0, Math.abs(want) > 6 ? Math.sign(want) * .3 * bad : 0]; }; };
test.each(ALL)('%s: a clumsy thumb lands more often with the help', (id) => { const n = [0, 0]; for (let k = 1; k <= 8; k++) for (const q of [0, 1]) { const r = land(id, !!q, clumsy(k * 7919)); if (r.on && r.vs < 4 && r.aside < 22) n[q]++; } console.log('CLUMSY', id, 'alone', n[0], 'helped', n[1], 'of 8'); expect(n[1]).toBeGreaterThanOrEqual(7); expect(n[1]).toBeGreaterThanOrEqual(n[0]); }, 30000);
test.each(ALL)('%s: the hand on the stick wins', (id) => {
  const s0 = SPECS[id], f = new Flight(s0, () => 0), s = new Systems(id, f), w = new Flow(s, f), a = new Helper(); s.ready(); f.fly(0, 2000, 0, 90, 300, .6); w.go('out');
  f.c.pitch = .6; f.c.roll = -.5; f.c.throttle = .6; a.step(w, H, false); expect([f.c.pitch, f.c.roll, f.c.throttle]).toEqual([.6, -.5, .6]);
  for (let i = 0; i < 60 * 3; i++) { f.c.pitch = 0; f.c.roll = .5; a.step(w, H, false); f.step(H); } expect(Math.abs(f.bank)).toBeGreaterThan(.5);
  for (let i = 0; i < 60 * 40; i++) { f.c.pitch = f.c.roll = f.c.yaw = 0; f.c.throttle = .6; a.step(w, H, false); f.step(H); } console.log('LEVEL', id, (f.bank * 57.3).toFixed(1), (f.gamma * 57.3).toFixed(1), f.pos.y.toFixed(0)); expect(Math.abs(f.bank * 57.3)).toBeLessThan(3); expect(f.pos.y).toBeGreaterThan(500);
});
test('taxi stays at a walk of the jet however far the throttle is open', () => { const f = new Flight(SPECS.f22, () => 0), s = new Systems('f22', f), w = new Flow(s, f), a = new Helper(); f.onRunway = () => true; s.ready(); s.on.park = false; f.park(0, 0, 0); f.c.park = false; w.go('taxi'); let top = 0; for (let i = 0; i < 60 * 40; i++) { f.c.throttle = .8; f.c.brake = f.c.yaw = 0; a.step(w, H, false); s.step(H); f.step(H); top = Math.max(top, f.vel.length()); } console.log('TAXI', top.toFixed(1)); expect(f.crashed).toBe(''); expect(top).toBeGreaterThan(5); expect(top).toBeLessThan(13); });
