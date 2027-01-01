import { expect, test } from 'vitest';
import { Flight, wetGrip } from '../src/sim/flight'; import { SPECS } from '../src/jets/specs'; import type { JetId } from '../src/jets/model';
const roll = (id: JetId, wet: number, kt: number, yaw = 0) => { const f = new Flight(SPECS[id], () => 0); f.hyd = true; for (const e of f.engines) Object.assign(e, { on: true, n: SPECS[id].idle, light: 1 }); f.c.park = false; f.wet = wet; f.park(0, 0, 0); f.vel.set(0, 0, -kt * .5144); let t = 0; while (f.vel.length() > 1 && t < 120) { f.c.brake = yaw ? 0 : 1; f.c.yaw = yaw; f.step(1 / 60); t += 1 / 60; if (yaw && t > 3) break; } return { way: Math.hypot(f.pos.x, f.pos.z), side: Math.abs(f.pos.x), crashed: f.crashed }; };
test('the wet rule of 14 CFR 25.109', () => { expect(wetGrip(0)).toBeCloseTo(.614); expect(wetGrip(51.44)).toBeCloseTo(.226, 2); });
test.each(['f14', 'f35', 'f22'] as JetId[])('%s needs a longer way on a wet runway and still stops on it', (id) => {
  const a = roll(id, 0, 130), b = roll(id, 1, 130); console.log(id, 'dry', a.way.toFixed(0), 'wet', b.way.toFixed(0)); expect(b.way / a.way).toBeGreaterThan(1.3); expect(b.way / a.way).toBeLessThan(2.4); expect(b.way).toBeLessThan(1900); expect(b.crashed).toBe('');
});
test.each(['f14', 'f35', 'f22'] as JetId[])('%s slides wider in a fast turn on water', (id) => { const a = roll(id, 0, 90, .8), b = roll(id, 1, 90, .8); console.log(id, 'aside dry', a.side.toFixed(1), 'wet', b.side.toFixed(1)); expect(b.side).toBeLessThan(a.side); expect(b.crashed).toBe(''); });
