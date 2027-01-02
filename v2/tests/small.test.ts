import { describe, expect, it } from 'vitest';
import { cabin, small, tick } from '../src/jets/tomcat';
import type { Flight } from '../src/sim/flight';
import type { Sys } from '../src/jets/screens';
const jet = (o: object = {}) => ({ pos: { x: 0, y: 0, z: 0 }, vel: { length: () => 0 }, engines: [{ on: true }], c: { park: false, brake: 0 }, hyd: true, nz: 1, heading: 0, ...o }) as unknown as Flight, sys = { canopy: 0 } as Sys;
describe('small clocks of the F-14', () => {
  it('the cabin follows the air up to 8,000 ft, stays there to about 23,000 and then climbs more slowly than the jet', () => {
    expect(cabin(5000, true)).toBe(5000); expect(cabin(20000, true)).toBeCloseTo(8000, -1); expect(cabin(23000, true)).toBeLessThan(8400); const c = cabin(40000, true); expect(c).toBeGreaterThan(14000); expect(c).toBeLessThan(20000); expect(cabin(20000, false)).toBe(20000);
  });
  it('the turn needle follows the heading, also over north', () => {
    const f = jet({ heading: 350 }); for (let i = 0; i < 60; i++) { f.heading = (f.heading + .3) % 360; tick(.1, f, sys); } expect(small.turn).toBeCloseTo(3, 1); for (let i = 0; i < 60; i++) { f.heading = (f.heading + 359.85) % 360; tick(.1, f, sys); } expect(small.turn).toBeCloseTo(-1.5, 1);
  });
  it('without the pumps the brakes live on what is stored', () => {
    const f = jet(); tick(.1, f, sys); for (let i = 0; i < 300; i++) tick(.1, f, sys); expect(small.aux).toBe(3000); expect(small.park).toBe(3000); f.hyd = false; let n = 0; while (small.aux > 2150) { f.c.brake = 1; tick(.1, f, sys); f.c.brake = 0; tick(.1, f, sys); n++; } expect(n).toBeGreaterThanOrEqual(13); expect(n).toBeLessThanOrEqual(14);
    n = 0; while (small.park > 2150) { f.c.park = true; tick(.1, f, sys); f.c.park = false; tick(.1, f, sys); n++; } expect(n).toBe(4 - 0);
  });
  it('the thin hands keep the most and the least load until the next flight', () => {
    const f = jet(); for (const g of [1, 6.2, -1.4, 1]) { f.nz = g; for (let i = 0; i < 12; i++) tick(.1, f, sys); } expect(small.most).toBe(6.2); expect(small.least).toBe(-1.4); f.pos.x = 5000; f.nz = 1; tick(.1, f, sys); expect(small.most).toBe(1); expect(small.least).toBe(1);
  });
});
