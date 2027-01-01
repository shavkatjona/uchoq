import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { AB_GATE, Flight, KNOTS, clamp, scoreLanding } from '../src/sim/flight';
import { readFileSync } from 'node:fs';
import { Pilot } from '../src/sim/pilot';
import { PLANES } from '../src/planes';
import { RANGE, Range } from '../src/sim/range';
import { RUNWAY, groundHeight, setRelief } from '../src/sim/terrain-height';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));

const DT = 1 / 60;

function run(f: Flight, seconds: number, pilot: (t: number) => void = () => {}) {
  for (let t = 0; t < seconds && !f.crash; t += DT) { pilot(t); f.update(DT); }
}

describe('slow screens', () => {
  it('covers the distance the speed says even at three pictures a second', () => {
    const f = new Flight();
    f.startInAir();
    let shown = 0;
    const z = f.pos.z, x = f.pos.x;
    for (let i = 0; i < 9; i++) { f.update(1 / 3); shown += f.speed / 3; }
    expect(Math.hypot(f.pos.x - x, f.pos.z - z) / shown).toBeCloseTo(1, 1);
  });
});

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

describe('air', () => {
  it('moves the surfaces the right way for a right turn and a pull', () => {
    const f = new Flight();
    f.startInAir();
    f.controls.roll = 1;
    run(f, 0.4);
    expect(f.surfaces.aileron).toBeGreaterThan(0.03);
    expect(f.attitude().bank).toBeGreaterThan(0.05);
    f.startInAir();
    f.controls.pitch = 1;
    run(f, 0.4);
    expect(f.surfaces.elevator).toBeLessThan(-0.03);
    expect(f.load).toBeGreaterThan(1.5);
  });

  it('tops out near the speed of sound without the burner, and beyond it with the burner', () => {
    const top = (throttle: number) => {
      const f = new Flight();
      f.startInAir();
      f.pos.y = 6000;
      f.controls.throttle = throttle;
      run(f, 150, () => { f.fuel = 2000; f.controls.pitch = clamp((6000 - f.pos.y) * 0.0004 - f.vel.y * 0.006, -0.4, 0.4); });
      expect(f.crash).toBeNull();
      return f.mach;
    };
    const dry = top(0.92), wet = top(1);
    expect(dry).toBeGreaterThan(0.75);
    expect(dry).toBeLessThan(1.05);
    expect(wet).toBeGreaterThan(1.1);
    expect(wet).toBeLessThan(2);
  });

  it('stays within -3 and +9 g and recovers after a long push', () => {
    for (const speed of [155, 205, 257]) {
      const f = new Flight();
      f.startInAir();
      f.pos.y = 5000;
      f.vel.set(0, 0, -speed);
      run(f, 1);
      let low = 9, high = 0;
      run(f, 10, () => { f.controls.pitch = -1; low = Math.min(low, f.load); });
      f.controls.pitch = 0;
      run(f, 5);
      expect(f.crash).toBeNull();
      expect(low).toBeGreaterThan(-3.6);
      expect(Math.abs(f.alpha)).toBeLessThan(0.15);
      run(f, 4, () => { f.controls.pitch = 1; high = Math.max(high, f.load); });
      expect(high).toBeLessThan(9.6);
    }
  });

  it('has a ceiling and a top speed high up', () => {
    const fly = (height: number, throttle: number, stick: (f: Flight) => number, seconds: number) => {
      const f = new Flight();
      f.startInAir();
      f.pos.y = height;
      f.vel.set(0, 0, -250);
      f.controls.throttle = throttle;
      let top = 0;
      run(f, seconds, () => { f.fuel = 1500; f.pos.x = f.pos.z = 0; f.controls.pitch = stick(f); top = Math.max(top, f.pos.y); });
      return { top, mach: f.mach };
    };
    expect(fly(9000, 0.92, (f) => clamp((f.mach - 0.85) * 2 - f.vel.y * 0.004, -0.3, 0.3), 700).top).toBeLessThan(17_000);
    const fast = fly(11_500, 1, (f) => clamp((11_500 - f.pos.y) * 0.0004 - f.vel.y * 0.006, -0.4, 0.4), 300).mach;
    expect(fast).toBeGreaterThan(1.6);
    expect(fast).toBeLessThan(2.1);
  });

  it('stops sooner on paving than on grass', () => {
    const stop = (x: number) => {
      const f = new Flight();
      f.startOnRunway();
      f.pos.x = x;
      f.vel.z = -70;
      f.controls.brake = true;
      const z = f.pos.z;
      run(f, 40);
      return z - f.pos.z;
    };
    expect(stop(0)).toBeLessThan(stop(60));
  });

  it('floats on the cushion of air close to the runway', () => {
    const drag = (height: number) => {
      const f = new Flight();
      f.startOnFinal();
      f.controls.throttle = 0; f.rpm = 0;
      f.pos.set(0, height, 1000);
      f.vel.set(0, 0, -75);
      const v = f.speed;
      run(f, 0.3);
      return v - f.speed;
    };
    expect(drag(3.5)).toBeLessThan(drag(60));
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
      c.throttle = clamp(0.45 + (83 - f.speed) * 0.08, 0, 0.9);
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

describe('wind and limits', () => {
  it('lands in a crosswind with the nose into the wind, and stays on the runway', () => {
    for (const plane of [PLANES.f16, PLANES.f35]) for (const from of [1.3, -1.3]) {
      const f = new Flight();
      f.spec = plane.flight;
      f.setWind(7, from);
      f.startOnFinal();
      let crab = 0, off = 0;
      run(f, 170, () => {
        const c = f.controls, { pitch, bank, heading } = f.attitude(), nose = Math.sin(heading);
        if (f.onGround) { c.throttle = 0; c.pitch = 0; c.roll = clamp(-nose * 3 - f.pos.x * 0.02, -1, 1); c.brake = pitch < 0.02; off = Math.max(off, Math.abs(f.pos.x)); return; }
        crab = nose;
        const togo = f.pos.z - RUNWAY.aimZ, h = f.heightAboveGround;
        const sink = h < 14 ? -1.3 : -4.2 + clamp((togo * 0.0524 - h) * 0.12, -3, 3);
        c.pitch = clamp((clamp(0.13 + (sink - f.vel.y) * 0.03, 0, 0.24) - pitch) * 5, -1, 1);
        c.throttle = clamp(0.45 + (79 - f.indicated) * 0.08, 0, 0.9);
        c.roll = clamp((clamp(-f.pos.x * 0.004 - f.vel.x * 0.04, -0.3, 0.3) - bank) * 1.5, -1, 1);
      });
      expect(f.crash).toBeNull();
      expect(f.speed).toBeLessThan(2);
      expect(Math.sign(crab)).toBe(Math.sign(from));
      expect(Math.abs(crab)).toBeGreaterThan(0.04);
      expect(off).toBeLessThan(RUNWAY.halfWidth);
    }
  });

  it('holds the wheels in and folds the flaps at speed, and tears doors that stay open', () => {
    const f = new Flight();
    f.startInAir(1500, 190);
    f.controls.gearDown = true; f.controls.flaps = 1;
    run(f, 3);
    expect(f.gear).toBe(0);
    expect(f.flaps).toBeLessThan(0.3);

    f.startInAir(1500, 120);
    f.controls.gearDown = true;
    run(f, 5);
    expect(f.gear).toBe(1);
    f.vel.setLength(230);
    run(f, 4, () => { f.vel.setLength(230); });
    expect(f.gearJammed).toBe(true);
    f.controls.gearDown = false;
    run(f, 5);
    expect(f.gear).toBe(1);
    f.startInAir();
    expect(f.gearJammed).toBe(false);
  });

  it('empties the light jet in 6 to 9 minutes of full burner low down', () => {
    const f = new Flight();
    f.startInAir(300, 250);
    f.controls.throttle = 1;
    let t = 0;
    while (f.fuel > 0 && t < 900) { f.pos.set(0, 300, 0); f.quat.identity(); f.vel.set(0, 0, -250); f.update(0.5); t += 0.5; }
    expect(t).toBeGreaterThan(360);
    expect(t).toBeLessThan(540);
  });

  it('lets the nose down after landing even with the stick held back', () => {
    const f = new Flight();
    f.startOnRunway();
    f.vel.z = -65;
    f.controls.pitch = 1;
    let high = 0;
    run(f, 60, () => { high = Math.max(high, f.attitude().pitch); if (f.pos.z < -1300) f.pos.z = 1300; });
    expect(high).toBeGreaterThan(0.1);
    expect(f.attitude().pitch).toBeLessThan(0.02);
  });
});

describe('F-35A', () => {
  const heavy = () => { const f = new Flight(); f.spec = PLANES.f35.flight; return f; };
  const level = (height: number, speed: number) => { const f = heavy(); f.startInAir(); f.pos.y = height; f.vel.set(0, 0, -speed); return f; };

  it('takes off on the runway and lands on it', () => {
    const f = heavy();
    f.startOnRunway();
    f.controls.throttle = 1;
    run(f, 30, () => { f.controls.pitch = f.indicated * KNOTS > PLANES.f35.rotate && f.attitude().pitch < 0.2 ? 0.6 : 0; });
    expect(f.crash).toBeNull();
    expect(f.pos.y).toBeGreaterThan(200);

    f.startOnFinal();
    run(f, 170, () => {
      const c = f.controls, { pitch, bank } = f.attitude();
      if (f.onGround) { c.throttle = 0; c.pitch = 0; c.roll = 0; c.brake = pitch < 0.02; return; }
      const togo = f.pos.z - RUNWAY.aimZ, h = f.heightAboveGround;
      const sink = h < 14 ? -1.3 : -4 + clamp((togo * 0.0524 - h) * 0.12, -3, 3);
      c.pitch = clamp((clamp(0.15 + (sink - f.vel.y) * 0.03, 0, 0.24) - pitch) * 5, -1, 1);
      c.throttle = clamp(0.5 + (75 - f.speed) * 0.08, 0, 0.9);
      c.roll = clamp((clamp(-f.pos.x * 0.004 - f.vel.x * 0.04, -0.3, 0.3) - bank) * 1.5, -1, 1);
    });
    expect(f.crash).toBeNull();
    expect(f.speed).toBeLessThan(2);
    expect(scoreLanding(f.touchdown!).total).toBeGreaterThan(60);
  });

  it('reaches Mach 1.6 high up, as published', () => {
    const f = level(11_500, 250);
    f.controls.throttle = 1;
    run(f, 300, () => { f.fuel = 2500; f.pos.x = f.pos.z = 0; f.controls.pitch = clamp((11_500 - f.pos.y) * 0.0004 - f.vel.y * 0.006, -0.4, 0.4); });
    expect(f.mach).toBeGreaterThan(1.5);
    expect(f.mach).toBeLessThan(1.7);
  });

  it('pulls no more than 9 g and rolls slower than the light jet', () => {
    const rate = (f: Flight) => { f.controls.roll = 1; let most = 0; run(f, 1.5, () => { most = Math.max(most, f.rates.roll); }); return most; };
    const light = new Flight();
    light.startInAir();
    expect(rate(level(1500, 190))).toBeLessThan(rate(light));
    const f = level(3000, 257);
    let most = 0;
    f.controls.pitch = 1; f.controls.throttle = 1;
    run(f, 4, () => { most = Math.max(most, f.load); });
    expect(most).toBeGreaterThan(6);
    expect(most).toBeLessThan(9.6);
  });
});

describe('F/A-18E', () => {
  const navy = () => { const f = new Flight(); f.spec = PLANES.f18.flight; return f; };
  const level = (height: number, speed: number) => { const f = navy(); f.startInAir(); f.pos.y = height; f.vel.set(0, 0, -speed); f.controls.throttle = f.rpm = 1; return f; };

  it('takes off on the runway and lands on it', () => {
    const f = navy();
    f.startOnRunway();
    f.controls.throttle = 1;
    run(f, 30, () => { f.controls.pitch = f.indicated * KNOTS > PLANES.f18.rotate && f.attitude().pitch < 0.2 ? 0.6 : 0; });
    expect(f.crash).toBeNull();
    expect(f.pos.y).toBeGreaterThan(200);

    f.startOnFinal();
    run(f, 190, () => {
      const c = f.controls, { pitch, bank } = f.attitude();
      if (f.onGround) { c.throttle = 0; c.pitch = 0; c.roll = 0; c.brake = pitch < 0.02; return; }
      const togo = f.pos.z - RUNWAY.aimZ, h = f.heightAboveGround;
      const sink = h < 14 ? -1.3 : -3.5 + clamp((togo * 0.0524 - h) * 0.12, -3, 3);
      c.pitch = clamp((clamp(0.09 + (sink - f.vel.y) * 0.03, -0.02, 0.2) - pitch) * 5, -1, 1);
      c.throttle = clamp(0.5 + (67 - f.speed) * 0.08, 0, 0.9);
      c.roll = clamp((clamp(-f.pos.x * 0.004 - f.vel.x * 0.04, -0.3, 0.3) - bank) * 1.5, -1, 1);
    });
    expect(f.crash).toBeNull();
    expect(f.speed).toBeLessThan(2);
    expect(scoreLanding(f.touchdown!).total).toBeGreaterThan(60);
  });

  // US Government Accountability Office, NSIAD-96-98 (Navy estimates, 60% fuel) and NSIAD-00-158 (shown in flight). A journalist's
  // 29 s from 380 to 605 kt low down does not go with the 648 ft/s of the same reports, so it is not asked for any more.
  it.each([[35_000, 1.2, 65], [20_000, 1.2, 50.3], [5000, 1.08, 52.8], [35_000, 1.6, 184]])('gains speed as reported at %i ft, 0.8 to %f Mach in %f s', (ft, to, said) => {
    const h = ft * 0.3048 - 600, f = level(h, 0.8 * Math.sqrt(1.4 * 287.05 * (288.15 - 0.0065 * ft * 0.3048))); let t = 0;
    run(f, said * 1.3, () => { if (f.mach < to) t += DT; f.fuel = 4000; f.pos.x = f.pos.z = -2500; f.controls.pitch = clamp((h - f.pos.y) * 0.002 - f.vel.y * 0.02, -0.5, 0.5); });
    expect(Math.abs(t / said - 1)).toBeLessThan(0.1);
  });

  it('tops out high up as published', () => {
    const f = level(11_500, 250);
    run(f, 300, () => { f.fuel = 2500; f.pos.x = f.pos.z = 0; f.controls.pitch = clamp((11_500 - f.pos.y) * 0.0004 - f.vel.y * 0.006, -0.4, 0.4); });
    expect(f.mach).toBeGreaterThan(1.5);
    expect(f.mach).toBeLessThan(1.8);
  });

  it('climbs at close to 12,500 ft a minute to 25,000 ft without the burner', () => {
    const f = level(300, 285); let t = 0;
    run(f, 200, () => {
      if (f.pos.y > 7620) return;
      t += DT; f.controls.throttle = AB_GATE; f.pos.x = f.pos.z = -2500;
      f.controls.pitch = clamp((f.mach - 0.84) * 3 - f.rates.pitch * 0.5, -0.3, 0.3);
    });
    expect(f.pos.y).toBeGreaterThan(7600);
    expect((7620 - 300) / 0.3048 / (t / 60)).toBeGreaterThan(11_000);
expect((7620 - 300) / 0.3048 / (t / 60)).toBeLessThan(14_500);
  });

  it('pulls no more than 7.5 g and rolls 225 degrees a second, 150 with bombs', () => {
    let f = level(1500, 200), most = 0;
    f.controls.roll = 1;
    run(f, 2, () => { most = Math.max(most, f.rates.roll * 180 / Math.PI); });
    expect(most).toBeGreaterThan(205);
    expect(most).toBeLessThan(240);
    f = level(1500, 200); f.stores = 2; f.controls.roll = 1; most = 0;
    run(f, 2, () => { most = Math.max(most, f.rates.roll * 180 / Math.PI); });
    expect(most).toBeGreaterThan(135);
    expect(most).toBeLessThan(165);
    f = level(2000, 240); most = 0; f.controls.pitch = 1;
    run(f, 4, () => { most = Math.max(most, f.load); });
    expect(most).toBeGreaterThan(6);
    expect(most).toBeLessThan(8.1);
  });
});

describe('F-22A', () => {
  const raptor = () => { const f = new Flight(); f.spec = PLANES.f22.flight; return f; };
  const level = (height: number, speed: number, throttle: number) => { const f = raptor(); f.startInAir(); f.pos.y = height; f.vel.set(0, 0, -speed); f.controls.throttle = f.rpm = throttle; return f; };
  const cruise = (throttle: number, from: number) => { const f = level(11_300, from, throttle); run(f, 400, () => { f.fuel = 3000; f.pos.x = f.pos.z = 0; f.controls.pitch = clamp((11_300 - f.pos.y) * 0.0004 - f.vel.y * 0.006, -0.4, 0.4); }); return f.mach; };

  it('takes off on the runway', () => {
    const f = raptor();
    f.startOnRunway();
    f.controls.throttle = 1;
    run(f, 30, () => { f.controls.pitch = f.indicated * KNOTS > PLANES.f22.rotate && f.attitude().pitch < 0.2 ? 0.6 : 0; });
    expect(f.crash).toBeNull();
    expect(f.pos.y).toBeGreaterThan(200);
  });

  it('cruises at Mach 1.76 without the burner and passes Mach 2 with it, as published', () => {
    expect(Math.abs(cruise(AB_GATE, 450) - 1.76)).toBeLessThan(0.08);
    const most = cruise(1, 450);
    expect(most).toBeGreaterThan(1.95);
    expect(most).toBeLessThan(2.25);
  });

  it('pulls no more than 9 g, and holds its nose far above its path when slow', () => {
    let f = level(3000, 260, 1), most = 0; f.controls.pitch = 1;
    run(f, 4, () => { most = Math.max(most, f.load); });
    expect(most).toBeGreaterThan(7);
    expect(most).toBeLessThan(9.6);
    f = level(3000, 110, 0.6); most = 0; f.controls.pitch = 1;
    run(f, 6, () => { most = Math.max(most, f.alpha); });
    expect(most).toBeGreaterThan(0.8);
    expect(most).toBeLessThan(1.2);
  });
});

describe('relief', () => {
  it('is level under the runway and rises into real mountains', () => {
    for (let z = -2000; z <= 2000; z += 100) expect(groundHeight(z % 300, z)).toBeCloseTo(0, 5);
    let top = 0;
    for (let x = -50_000; x <= 50_000; x += 500) for (let z = -50_000; z <= 50_000; z += 500) top = Math.max(top, groundHeight(x, z));
    expect(top).toBeGreaterThan(3000);
    expect(top).toBeLessThan(4000);
  });

  it('leaves the approach clear of hills', () => {
    for (let d = 500; d <= 9000; d += 100) expect(groundHeight(0, RUNWAY.aimZ + d)).toBeLessThan(d * 0.03);
  });

  it('has no step where the fine and the coarse squares meet', () => {
    for (let x = -10_000; x <= 10_000; x += 250) {
      expect(Math.abs(groundHeight(x, 10_239) - groundHeight(x, 10_241))).toBeLessThan(3);
    }
  });
});

describe('target practice', () => {
  const fly = (dt: number) => {
    const f = new Flight();
    f.startInAir(600, 190, 0.62);
    const r = new Range(groundHeight, () => 0.5);
    r.start(f, PLANES.f16.gun);
    return { f, r, dt };
  };

  it('tells how far the ring is from the balloon', () => {
    const r = new Range(groundHeight, () => 0.5), near = new Flight(), out = { right: 0, up: 0 };
    near.startInAir(2000, 200, 0.6); r.start(near, PLANES.f35.gun); const ring = r.aim(near, 500, new Vector3()); for (const b of r.balloons) b.at.copy(ring);
    expect(Math.hypot(r.miss(near, out)!.right, out.up)).toBeLessThan(0.002);
    for (const b of r.balloons) b.at.copy(ring).add(new Vector3(20, 10, 0).applyQuaternion(near.quat)); expect(r.miss(near, out)!.right).toBeGreaterThan(0.03); expect(out.up).toBeGreaterThan(0.01);
  });
  it('bursts a balloon that the ring covers, at any frame rate', () => {
    for (const dt of [1 / 60, 1 / 4]) {
      const { f, r } = fly(dt);
      r.aim(f, 500, r.balloons[0].at);
      for (let t = 0; t < 1; t += dt) { f.update(dt); r.update(dt, f, true, () => {}, () => {}); }
      expect(r.burst).toBeGreaterThanOrEqual(1);
    }
  });

  it('always hangs balloons ahead, clear of the ground, and stops when time is up', () => {
    const { f, r } = fly(1 / 30);
    for (let t = 0; t < RANGE.seconds + 1 && !f.crash; t += 1 / 30) {
      f.update(1 / 30); r.update(1 / 30, f, false, () => {}, () => {});
      for (const b of r.balloons) {
        expect(b.at.y - groundHeight(b.at.x, b.at.z)).toBeGreaterThan(150);
        expect(b.at.distanceTo(f.pos)).toBeLessThan(5600);
      }
    }
    expect(r.left).toBe(0);
    r.update(1 / 30, f, true, () => {}, () => {});
    expect(r.shots).toBe(0);
  });

  it('gives the shoot cue only for a balloon that the rounds would burst', () => {
    const { f, r } = fly(1 / 60), b = r.balloons[0];
    r.aim(f, 500, b.at); expect(r.onTarget(b, f)).toBe(true);
    b.at.y += 40; expect(r.onTarget(b, f)).toBe(false);
    r.aim(f, 1500, b.at); expect(r.onTarget(b, f)).toBe(false);
  });

  it('draws the trail of the gun where the rounds really are, in a turn too', () => {
    const { f, r } = fly(1 / 60), at = f.pos.clone();
    f.controls.pitch = 0.75;
    for (const b of r.balloons) b.at.set(0, 5000, 0);
    for (let t = 0; t < 1; t += 1 / 60) { f.update(1 / 60); r.update(1 / 60, f, true, () => {}, () => {}); }
    const old = r.balls.filter((b) => b.age > 0.3 && b.age < 0.7);
    expect(old.length).toBeGreaterThan(5);
    for (const b of old) { expect(r.trace(b.age, at)).toBe(true); expect(at.distanceTo(b.at)).toBeLessThan(12); }
  });

  it('sends a rocket to the marked balloon, six times in a round', () => {
    for (const dt of [1 / 60, 1 / 4]) {
      const { f, r } = fly(dt);
      const target = r.marked(f), was = target.at.clone(), burst: number[] = [];
      expect(r.launch(f)).toBe(true);
      expect(r.marked(f)).not.toBe(target);
      for (let t = 0; t < 8; t += dt) { f.update(dt); r.update(dt, f, false, () => {}, (at) => burst.push(at.distanceTo(was))); }
      // Balloons the jet itself flies into burst as well.
      expect(burst.filter((d) => d < 1)).toEqual([0]);
      for (let i = 1; i < RANGE.rockets; i++) expect(r.launch(f)).toBe(true);
      expect(r.launch(f)).toBe(false);
    }
  });

  it('stands with its wheels on the ground, before and after the first frame', () => {
    const f = new Flight(); f.startOnRunway();
    const wheels = () => f.pos.y - 2 + f.strut;
    expect(wheels()).toBeCloseTo(0, 3);
    for (let i = 0; i < 120; i++) { f.update(1 / 60); expect(Math.abs(wheels())).toBeLessThan(0.02); }
  });
});

it('the F-35A, armed, passes the speed of sound as slowly as the Australian parliament was told', () => {
  const h = 30_000 * 0.3048 - 600, f = new Flight(); f.spec = PLANES.f35.flight; f.startInAir(h, 0.8 * 303.2, 1); f.rpm = 1; let t = 0;
  for (; t < 100 && f.mach < 1.2; t += DT) { f.controls.throttle = 1; f.fuel = 19_750 - f.spec.dryMass; f.controls.pitch = clamp((h - f.pos.y) * 0.002 - f.vel.y * 0.02, -0.5, 0.5); f.update(DT); }
  expect(Math.abs(t - 63.9)).toBeLessThan(4);
});

it('comes out of a stall by itself once the stick is let go', () => {
  for (const id of ['f16', 'f35', 'f18', 'f22'] as const) {
    const f = new Flight(); f.spec = PLANES[id].flight; f.startInAir(5000, 120, 0.4);
    for (let t = 0; t < 14; t += 1 / 60) { f.controls.pitch = 1; f.update(1 / 60); }
    expect(f.alpha).toBeGreaterThan(0.34); f.controls.pitch = 0;
    for (let t = 0; t < 16; t += 1 / 60) f.update(1 / 60);
    expect(f.alpha).toBeLessThan(0.3); expect(f.load).toBeGreaterThan(0.8); expect(f.crash).toBeNull();
  }
});

it('meets uneven air more often the faster it flies, in rougher and calmer stretches, and hardly any high up', () => {
  const air = (h: number, v: number) => { const f = new Flight(); f.spec = PLANES.f35.flight; f.startInAir(h, v, 0.6); const g: number[] = [];
    for (let t = 0; t < 40; t += 1 / 60) { f.controls.roll = -f.attitude().bank * 0.6; f.controls.pitch = clamp(((h - f.pos.y) * 0.02 - f.vel.y) * 0.015, -1, 1); f.controls.throttle = 0.5 + (v - f.speed) * 0.05; f.update(1 / 60); if (t > 5) g.push(f.load); }
    const m = g.reduce((a, b) => a + b) / g.length; return { rough: Math.sqrt(g.reduce((a, b) => a + (b - m) ** 2, 0) / g.length), turns: g.filter((x, i) => i && (x - m) * (g[i - 1] - m) < 0).length }; };
  const slow = air(900, 130), fast = air(900, 260), high = air(6000, 240);
  expect(fast.turns).toBeGreaterThan(slow.turns * 1.15); expect(fast.rough).toBeGreaterThan(slow.rough * 1.6);
  expect(high.rough).toBeLessThan(fast.rough / 3); expect(fast.rough).toBeLessThan(0.15);
});

it('rough air makes the head nod a little, low and fast, and not high up', () => {
  const nod = (h: number, v: number) => { const f = new Flight(), p = new Pilot(); f.spec = PLANES.f35.flight; f.startInAir(h, v, 0.8); p.reset(f); let most = 0, least = 9;
    for (let t = 0; t < 30; t += 1 / 60) { f.controls.roll = -f.attitude().bank * 0.6; f.controls.pitch = clamp(((h - f.pos.y) * 0.02 - f.vel.y) * 0.012, -1, 1); f.update(1 / 60); p.update(1 / 60, f); if (t > 5) { most = Math.max(most, p.sag); least = Math.min(least, p.sag); } }
    return most - least; };
  const low = nod(150, 270); expect(low).toBeGreaterThan(2); expect(low).toBeLessThan(12); expect(nod(6000, 250)).toBeLessThan(1.2);
});

it('the engine needs time: four seconds or so to the burner from idle, a moment from full dry power', () => {
  const lit = (from: number) => { const f = new Flight(); f.startInAir(3000, 150, from); let t = 0; for (f.controls.throttle = 1; t < 9 && f.afterburner < 0.06; t += 1 / 60) f.update(1 / 60); return t; };
  expect(lit(0)).toBeGreaterThan(3); expect(lit(0)).toBeLessThan(4.8); expect(lit(0.92)).toBeGreaterThan(0.5); expect(lit(0.92)).toBeLessThan(1.3);
});

it('target practice marks the balloon that can be reached first, not a nearer one far to the side', () => {
  const f = new Flight(), r = new Range(() => 0, () => 0.5); f.startInAir(1000, 200, 0.8); r.start(f, PLANES.f35.gun);
  const put = (i: number, far: number, deg: number) => { const a = f.attitude().heading + deg * Math.PI / 180; r.balloons[i].at.set(f.pos.x + Math.sin(a) * far, f.pos.y, f.pos.z - Math.cos(a) * far); };
  r.balloons.forEach((_, i) => put(i, 3000 + i * 100, 20)); put(1, 350, 40); put(2, 900, 3); expect(r.marked(f)).toBe(r.balloons[2]);
  put(3, 800, 2); expect(r.marked(f)).toBe(r.balloons[2]); put(3, 300, 1); expect(r.marked(f)).toBe(r.balloons[3]); // and the mark does not jump about over a small difference
});
