import { expect, it } from 'vitest';
import { Flight } from '../src/sim/flight';
import { bentAt } from '../src/jet/model';
import { PLANES } from '../src/planes';

it('bends the wing from its root outwards, and only the wing', () => {
  for (const { look } of Object.values(PLANES)) {
    const [root] = look.wing, tip = look.lamps.red[0];
    expect(bentAt(root * 0.9, root, tip)).toBe(0);
    expect(bentAt(tip, root, tip)).toBeCloseTo(1);
    expect(bentAt(-tip, root, tip)).toBeCloseTo(1);
    expect(bentAt((root + tip) / 2, root, tip)).toBeLessThan(0.4);
  }
});

it('lifts the tips of the F/A-18E about as much as NASA measured', () => {
  const at70 = PLANES.f18.look.flex * 7.5 * 0.7;
  expect(at70).toBeGreaterThan(0.3); expect(at70).toBeLessThan(0.42);
});

it('hangs the flaps of the F/A-18E 30 degrees at half and 40 at full, of the F-22 35, of the F-16 20', () => {
  for (const [id, flaps, want] of [['f18', 0.5, 30], ['f18', 1, 40], ['f22', 1, 35], ['f16', 1, 20]] as const) {
    const f = new Flight(); f.spec = PLANES[id].flight; f.startOnFinal(5000); f.controls.flaps = flaps;
    for (let i = 0; i < 300; i++) f.update(1 / 60);
    expect(Math.abs(f.surfaces.flap * 57.3 - want), `${id} ${flaps}`).toBeLessThan(1.5);
  }
});
