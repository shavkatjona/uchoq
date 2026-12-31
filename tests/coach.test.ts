import { expect, test } from 'vitest';
import { Flight } from '../src/sim/flight';
import { hint } from '../src/ui/coach';
import { PLANES } from '../src/planes';

test('upside down near the ground the way out is to roll level, not to pull', () => {
  for (const [bank, way] of [[2.8, 'chapga'], [-2.8, "o'ngga"]] as const) {
    const f = Object.create(new Flight(), { pullUp: { value: true }, heightAboveGround: { value: 300 }, attitude: { value: () => ({ pitch: -0.3, bank, heading: 0 }) } });
    const said = hint(f, PLANES.f35, 'learn', 20);
    expect(said).toContain(way); expect(said).not.toContain('pastga');
  }
});
