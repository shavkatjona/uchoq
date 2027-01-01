import { describe, expect, it } from 'vitest';
import { Flight } from '../src/sim/flight';
import { deflections } from '../src/jet/hornet';

describe('flight control page of the F/A-18E', () => {
  const f = new Flight();
  const at = (name: string) => deflections(f).find(([n]) => n === name)!.slice(1);
  it('a right roll raises the right aileron and lowers the left one', () => {
    f.surfaces = { flap: 0, aileron: 0.2, elevator: 0, rudder: 0, slat: 0 };
    const [left, right] = at('AIL'); expect(left).toBe(11); expect(right).toBe(-11);
    expect(at('STAB')).toEqual([4, -4]);
  });
  it('never writes a minus zero', () => {
    f.surfaces = { flap: -0.001, aileron: 0, elevator: -0.001, rudder: -0.001, slat: -0.001 };
    for (const [, l, r] of deflections(f)) { expect(Object.is(l, -0)).toBe(false); expect(Object.is(r, -0)).toBe(false); }
  });
});
