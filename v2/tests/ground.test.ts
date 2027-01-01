import { expect, test } from 'vitest';
import { Flight } from '../src/sim/flight'; import { SPECS } from '../src/jets/specs'; import type { JetId } from '../src/jets/model';
// full stick to the side while rolling must never tip the jet over, and slow it must still turn tightly
test.each((['f14', 'f35', 'f22'] as JetId[]).flatMap((id) => [10, 50, 80, 120].map((kt) => [id, kt] as [JetId, number])))('%s steers at %i knots', (id, kt) => {
  const f = new Flight(SPECS[id], () => 0); f.hyd = true; for (const e of f.engines) Object.assign(e, { on: true, n: SPECS[id].idle, light: 1 }); f.c.park = false; f.park(0, 0, 0); f.vel.set(0, 0, -kt * .5144); let bank = 0, yaw = 0, h = 0;
  for (let i = 0; i < 300; i++) { f.c.yaw = f.c.roll = Math.min(1, i / 20); f.step(1 / 60); bank = Math.max(bank, Math.abs(f.bank) * 57.3); let d = f.heading - h; d = (d + 540) % 360 - 180; h = f.heading; yaw += d; }
  console.log(id, kt, 'bank', bank.toFixed(1), 'turned', yaw.toFixed(0), f.crashed); expect(f.crashed).toBe(''); expect(bank).toBeLessThan(6); expect(Math.abs(yaw)).toBeGreaterThan(kt < 20 ? 60 : 8);
});
import { Flow } from '../src/flow'; import { Systems } from '../src/sim/systems'; import { world } from '../src/world/field';
test('words for a jet that strays', () => { const f = new Flight(SPECS.f35, () => 0), w = new Flow(new Systems('f35', f), f), put = (v: number, h: number) => { const p = world(0, v); f.park(p.x, p.z, h); return w.aside(); }; w.go('roll'); expect(put(0, 76.6)).toBe(''); expect(put(12, 76.6)).toContain('o‘ngga oling'); expect(put(-30, 76.6)).toContain('chapga qayting'); expect(put(12, 256.6)).toContain('chapga oling');
  w.go('out'); const p = world(0, 0); f.fly(p.x, 1000, p.z, 77, 250, .5); f.step(1 / 60); const a = w.way(); f.fly(p.x, 1000, p.z, 120, 250, .5); f.step(1 / 60); console.log(a, w.way()); expect(w.way()).toContain('chapga'); });
test('words for height and speed on the way out', () => { const f = new Flight(SPECS.f22, () => 0), w = new Flow(new Systems('f22', f), f), put = (h: number, kt: number) => { f.fly(0, h, 0, 77, kt, .5); f.step(1 / 60); w.kt = kt; return w.pace(); }; w.go('out'); expect(put(3000, 400)).toBe(''); expect(put(3000, 600)).toBe(', gazni kamaytiring'); expect(put(1500, 400)).toBe(', balandroq chiqing'); expect(put(5000, 250)).toBe(', pastroq tushing, gaz bering'); });
