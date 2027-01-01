import { describe, expect, it } from 'vitest';
import { Flight } from '../src/sim/flight';
import { deflections } from '../src/jet/hornet';
import { PLANES } from '../src/planes';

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
  it('after touchdown with the engine idling the surfaces stand against the wind by themselves, and fold as power comes on', () => {
    const f = new Flight(); f.spec = PLANES.f18.flight; f.startOnRunway();
    const run = (throttle: number) => { for (let i = 0; i < 60; i++) { f.vel.set(0, 0, -60); f.controls.throttle = throttle; f.update(1 / 60); } return f.against; };
    expect(run(0)).toBe(0);
    f.touchdown = { sinkRate: 1, bank: 0, speed: 65, x: 0, z: 0, fast: 1, soft: 3, tail: false, south: false };
    expect(run(0)).toBe(1); expect(f.airbrake).toBe(0);
    expect(run(0.8)).toBe(0);
  });
});
