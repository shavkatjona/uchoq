import { expect, test } from 'vitest';
import { asks, shape, type Now } from '../src/pads';
import { Flight } from '../src/sim/flight'; import { Systems } from '../src/sim/systems'; import { Flow, ROUTES } from '../src/flow'; import { Robot } from '../src/sim/robot'; import { SPECS } from '../src/jets/specs'; import { field, world } from '../src/world/field';
const now = (o: Partial<Now>): Now => ({ step: 'taxi', gs: 0, kt: 0, lever: 0, ground: true, agl: 0, app: 130, cruise: 400, held: false, braking: false, airbrake: false, line: 500, ...o });
test('the control that the step needs stands out', () => {
  { const low = { step: 'final', ground: false, agl: 10, lever: .3, kt: 120 }; expect(([0, 1, -1] as const).map((power) => asks(now({ ...low, power })).gas)).toEqual([0, 1, -1]); } /* above the runway the throttle lights up only as the words say */
  expect(asks(now({})).gas).toBe(1); expect(asks(now({ gs: 20, lever: .2 }))).toEqual({ gas: 0, brake: false, stick: 0 });
  expect(asks(now({ gs: 32, lever: .2 })).gas).toBe(-1); expect(asks(now({ gs: 32 })).brake).toBe(true);
  expect(asks(now({ step: 'hold', line: 30, gs: 12 })).brake).toBe(true); expect(asks(now({ step: 'roll', lever: .5 })).gas).toBe(1); expect(asks(now({ step: 'rotate' })).stick).toBe(2);
  expect(asks(now({ step: 'slow', gs: 110, lever: .3 }))).toMatchObject({ gas: -1, brake: true }); expect(asks(now({ step: 'slow', gs: 110, braking: true })).brake).toBe(false);
  const air = { ground: false, agl: 600 }; expect(asks(now({ ground: false, step: 'final', agl: 57, kt: 170, lever: .95 }))).toMatchObject({ gas: 0, brake: false, stick: 2 }); expect(asks(now({ ...air, step: 'back', kt: 400, lever: .5 })).gas).toBe(-1); expect(asks(now({ ...air, step: 'back', kt: 400 })).brake).toBe(true); expect(asks(now({ ...air, step: 'back', kt: 400, airbrake: true })).brake).toBe(false); expect(asks(now({ ...air, step: 'final', kt: 118, lever: .3 })).gas).toBe(1); expect(asks(now({ ...air, step: 'final', kt: 118, lever: .3, held: true })).gas).toBe(0);
});
test('a speed that hovers at the limit does not make the edge flicker', () => {
  let was = null as ReturnType<typeof asks> | null, n = 0; for (let t = 0; t < 60; t += .1) { const a = asks(now({ step: 'final', ground: false, agl: 300, lever: .3, kt: 144 + Math.sin(t * 1.7) * 4 }), was); if (was && a.gas !== was.gas) n++; was = a; } expect(n).toBeLessThan(2);
});
test('each choice of the stick gives all of it at full travel', () => {
  for (const s of [0, 1, 2] as const) { expect(shape(1, s)).toBe(1); expect(shape(-1, s)).toBe(-1); expect(shape(0, s)).toBeCloseTo(0); } expect(shape(.4, 0)).toBeLessThan(.4); expect(shape(.4, 1)).toBeCloseTo(.4); expect(shape(-.4, 2)).toBeLessThan(-.4);
});
// on a flight flown well the yellow edge comes and goes, it does not flicker
test('few calls on a good flight', () => {
  const id = 'f35', f = new Flight(SPECS[id], () => 0), s = new Systems(id, f), w = new Flow(s, f), r = new Robot(w, 1), [u, v] = ROUTES[1][0], p = world(u, v + 14), n: Record<string, number> = {}; f.onRunway = () => true; f.park(p.x, p.z, 166.6); let last = '', at = 0;
  for (let i = 0; i < 60 * 1500 && !w.over && !f.crashed; i++) { r.step(1 / 60); s.step(1 / 60); f.step(1 / 60); w.update(1 / 60); const a = JSON.stringify(asks({ step: w.step.id, gs: f.vel.length() * 1.944, kt: w.kt, lever: f.c.throttle, ground: f.onGround, agl: f.agl, app: f.s.app, cruise: 400, held: false, braking: f.c.brake > 0, airbrake: f.c.speedbrake > 0, line: field(f.pos)[1] - 60 })); if (a !== last && i - at > 42) { last = a; at = i; n[w.step.id] = (n[w.step.id] ?? 0) + 1; } }
  console.log(JSON.stringify(n)); for (const k in n) expect(n[k], k).toBeLessThan(14);
}, 60000);
