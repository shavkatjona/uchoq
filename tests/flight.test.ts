import { describe, expect, it } from 'vitest';
import { Flight, KNOTS, clamp, scoreLanding } from '../src/sim/flight';
import { RUNWAY } from '../src/sim/terrain-height';

const DT = 1 / 60;

function run(f: Flight, seconds: number, pilot: (t: number) => void = () => {}) {
  for (let t = 0; t < seconds && !f.crash; t += DT) { pilot(t); f.update(DT); }
}

describe('takeoff', () => {
  it('lifts off on the runway at a believable speed', () => {
    const f = new Flight();
    f.startOnRunway();
    f.controls.throttle = 0.9;
    let liftoff = 0, z = 0;
    run(f, 40, () => {
      f.controls.pitch = f.speed * KNOTS > 135 && f.attitude().pitch < 0.17 ? 0.6 : 0;
      if (!liftoff && f.airTime > 0.5) { liftoff = f.speed * KNOTS; z = f.pos.z; }
    });
    expect(f.crash).toBeNull();
    expect(liftoff).toBeGreaterThan(125);
    expect(liftoff).toBeLessThan(185);
    expect(z).toBeGreaterThan(-RUNWAY.halfLength);
    expect(f.pos.y).toBeGreaterThan(200);
  });

  it('stays on the ground without the stick at low speed', () => {
    const f = new Flight();
    f.startOnRunway();
    run(f, 5);
    expect(f.onGround).toBe(true);
    expect(f.pos.y).toBeCloseTo(1.85, 1);
  });
});

describe('cruise', () => {
  it('keeps height in a banked turn with a free stick', () => {
    const f = new Flight();
    f.startInAir();
    f.controls.roll = 0.5;
    while (f.attitude().bank < 0.75) f.update(DT);
    f.controls.roll = 0;
    const y = f.pos.y, h = f.attitude().heading;
    run(f, 20);
    expect(Math.abs(f.pos.y - y)).toBeLessThan(250);
    expect(f.attitude().heading).not.toBeCloseTo(h, 1);
  });

  it('stalls without power when the nose is held up', () => {
    const f = new Flight();
    f.startInAir();
    f.controls.throttle = 0;
    let stalled = false;
    run(f, 60, () => {
      f.controls.pitch = f.attitude().pitch < 0.3 ? 1 : 0;
      stalled ||= f.stalling;
    });
    expect(stalled).toBe(true);
  });
});

describe('landing', () => {
  it('can be flown down the glide slope to a stop', () => {
    const f = new Flight();
    f.startOnFinal();
    run(f, 160, () => {
      const c = f.controls, { pitch, bank } = f.attitude();
      if (f.onGround) { c.throttle = 0; c.pitch = 0; c.roll = 0; c.brake = pitch < 0.02; return; }
      const togo = f.pos.z - RUNWAY.aimZ;
      const h = f.heightAboveGround;
      const wantVs = h < 14 ? -1.3 : -82 * 0.0524 + clamp((togo * 0.0524 - h) * 0.12, -3, 3);
      const wantPitch = clamp(0.09 + (wantVs - f.vel.y) * 0.03, 0, 0.2);
      c.pitch = clamp((wantPitch - pitch) * 5, -1, 1);
      c.throttle = clamp(0.45 + (78 - f.speed) * 0.08, 0, 0.9);
      const wantBank = clamp(-f.pos.x * 0.004 - f.vel.x * 0.04, -0.3, 0.3);
      c.roll = clamp((wantBank - bank) * 1.5, -1, 1);
    });
    expect(f.crash).toBeNull();
    expect(f.touchdown).not.toBeNull();
    expect(f.speed).toBeLessThan(2);
    expect(f.onPavement()).toBe(true);
    expect(scoreLanding(f.touchdown!).total).toBeGreaterThan(60);
  });

  it('punishes a dive into the runway', () => {
    const f = new Flight();
    f.startOnFinal();
    run(f, 60, () => { f.controls.pitch = -0.3; });
    expect(f.crash).not.toBeNull();
  });
});
