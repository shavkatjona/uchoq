import { describe, expect, it } from 'vitest';
import { PARKING } from '../src/sim/field';
import { chiefAt } from '../src/world/bustle';

describe('the crew chief before the jet', () => {
  it('stands ahead of it, in sight of the pilot, while it waits', () => {
    const [x, z, , legs] = chiefAt(PARKING);
    expect(x - PARKING.x).toBeGreaterThan(14); expect(Math.abs(z - PARKING.z)).toBeLessThan(4); expect(legs).toBe(0);
  });
  it('is out of the way of nose and wings before they come', () => {
    // The longest nose is under 10 m ahead of the middle, half of the widest wing under 7 m.
    for (let x = PARKING.x; x < 262; x += 0.1) {
      const [cx, cz] = chiefAt({ x, z: PARKING.z }), off = Math.abs(cz - PARKING.z);
      if (cx < x + 10.5) expect(off, `nose at ${x}`).toBeGreaterThan(1.8);
      if (Math.abs(cx - x) < 6) expect(off, `wing at ${x}`).toBeGreaterThan(7.5);
    }
  });
});
