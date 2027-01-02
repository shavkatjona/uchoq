import { describe, expect, it } from 'vitest';
import { PLANES, type PlaneId } from '../src/planes';
import { Assist } from '../src/sim/assist';
import { AB_GATE, Flight } from '../src/sim/flight';
import { gated, keyed, meant } from '../src/ui/stick';

describe('the thumb on the stick', () => {
  const at = (deg: number, far = 1) => meant(Math.sin(deg * Math.PI / 180) * far, Math.cos(deg * Math.PI / 180) * far);
  it('does not roll the jet when a pull is a little aslant', () => { expect(Math.abs(at(10).x)).toBe(0); expect(at(10).y).toBeGreaterThan(0.97); expect(at(20).x).toBeLessThan(0.3); });
  it('gives both in full in the corner', () => { const c = at(45); expect(c.x).toBeCloseTo(1); expect(c.y).toBeCloseTo(1); });
  it('is untouched along one way, and never jumps', () => {
    expect(meant(0.4, 0)).toEqual({ x: 0.4, y: 0 }); expect(meant(0, -1).y).toBe(-1);
    for (let d = 0; d < 360; d++) for (const far of [0.2, 0.6, 1]) { const a = at(d, far), b = at(d + 1, far); expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.05); }
  });
});

it('the lever rests at the stop before the burner, both ways', () => {
  expect(gated(0.8, AB_GATE + 0.02)).toBe(AB_GATE); expect(gated(AB_GATE, 0.97)).toBe(0.97);
  expect(gated(1, AB_GATE - 0.03)).toBeGreaterThan(AB_GATE); expect(gated(1, 0.8)).toBe(0.8); expect(gated(0.5, 0.52)).toBe(0.52);
});

it.each(Object.keys(PLANES) as PlaneId[])('%s does not nod when an easy pull is let go', (id) => {
  const f = new Flight(), a = new Assist(), dt = 1 / 60; f.spec = PLANES[id].flight; f.startInAir(1500, 220, 0.8);
  let peak = 0; for (let i = 0; i < 150; i++) { a.fly(f, 0, 1, dt); f.update(dt); peak = Math.max(peak, f.load); }
  expect(peak).toBeGreaterThan(5);
  let least = 9; for (let i = 0; i < 180; i++) { a.fly(f, 0, 0, dt); f.update(dt); least = Math.min(least, f.load); }
  expect(least).toBeGreaterThan(0.3); expect(f.load).toBeLessThan(1.3);
});

it('the opposite key takes the stick through the middle at once, and then moves it in gently', () => {
  let x = 1, t = 0; for (; x > 0 && t < 1; t += 1 / 60) x = keyed(x, -1, 2.6, 1 / 60);
  expect(t).toBeLessThan(0.12);
  for (let i = 0; i < 6; i++) x = keyed(x, -1, 2.6, 1 / 60);
  expect(x).toBeGreaterThan(-0.4);
  expect(keyed(0, 1, 2.6, 0.1)).toBeLessThan(0.3); expect(keyed(1, 0, 2.6, 0.1)).toBeLessThan(0.5);
});
