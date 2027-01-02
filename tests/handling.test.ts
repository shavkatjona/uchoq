import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { PLANES, type PlaneId } from '../src/planes';
import { Flight, clamp, scoreLanding, type Touchdown } from '../src/sim/flight';
import { Pilot } from '../src/sim/pilot';
import { hint } from '../src/ui/coach';

const DT = 1 / 60, ids = Object.keys(PLANES) as PlaneId[];
const jet = (id: PlaneId, height = 4000, speed = 220, throttle = 0.7) => { const f = new Flight(); f.spec = PLANES[id].flight; f.startInAir(height, speed, throttle); return f; };
const run = (f: Flight, s: number, each: () => void = () => {}) => { for (let t = 0; t < s && !f.crash; t += DT) { each(); f.update(DT); } };

describe('handling', () => {
  it.each(ids)('%s left alone on its back lets the nose fall, and nobody hangs in the straps', (id) => {
    const f = jet(id); f.quat.set(0, 0, 1, 0);
    run(f, 6);
    expect(f.load).toBeGreaterThan(0.6);
    expect(f.attitude().pitch).toBeLessThan(-0.35);
  });

  it('F-35 bends its path as soon as the stick asks, and flies straight on as soon as it is let go', () => {
    const f = jet('f35', 1500, 220, 0.9); run(f, 3);
    f.controls.pitch = 1; run(f, 1); expect(f.load).toBeGreaterThan(7);
    let most = 0; run(f, 1, () => { most = Math.max(most, f.load); }); expect(most).toBeLessThan(9.4);
    f.controls.pitch = 0; run(f, 1.1); const climb = Math.asin(f.vel.y / f.speed);
    expect(f.load).toBeLessThan(1.6); run(f, 2); expect(Math.abs(Math.asin(f.vel.y / f.speed) - climb)).toBeLessThan(0.05);
  });

  it('F-35 is moved a little by the air it flies through, but keeps its height and its wings level', () => {
    const f = jet('f35', 1500, 220, 0.8); run(f, 3); const y = f.pos.y; let turned = 0;
    run(f, 20, () => { turned = Math.max(turned, Math.abs(f.rates.roll) + Math.abs(f.rates.pitch)); });
    expect(turned).toBeGreaterThan(0.01); expect(turned).toBeLessThan(0.08); expect(Math.abs(f.attitude().bank)).toBeLessThan(0.08); expect(Math.abs(f.pos.y - y)).toBeLessThan(60);
  });

  it.each(ids)('%s leaves its nose where a gentle pull has put it', (id) => {
    const f = jet(id, 3000, 210, 0.8); f.unrest = 0; run(f, 2);
    f.controls.pitch = 0.2; run(f, 1.5); const pace = f.rates.pitch, nose = f.attitude().pitch;
    // Seconds of turning that the nose falls back by: a quarter is exact, more is restless. The F-35 keeps a little more of it.
    f.controls.pitch = 0; run(f, 2); const back = (nose - f.attitude().pitch) / pace;
    expect(back).toBeGreaterThan(0); expect(back).toBeLessThan(id === 'f35' ? 0.35 : 0.28);
  });

  it.each(ids)('%s swings its nose with the pedals and straightens without them', (id) => {
    const f = jet(id); f.controls.yaw = 1;
    run(f, 2);
    expect(f.beta).toBeLessThan(-0.04);
    f.controls.yaw = 0; run(f, 4);
    expect(Math.abs(f.beta)).toBeLessThan(0.02);
  });

  it('is lighter and quicker without its bombs', () => {
    const pace = (stores: number) => { const f = jet('f18', 1000, 200, 0.92); f.stores = stores; const m = f.mass; run(f, 12, () => { f.controls.pitch = clamp(-(f.vel.y + (f.pos.y - 1000) * 0.1) * 0.01, -1, 1); }); return [m, f.speed]; };
    const [heavy, slow] = pace(2), [light, fast] = pace(0);
    expect(heavy - light).toBeGreaterThan(1500);
    expect(fast).toBeGreaterThan(slow + 1);
  });

  it.each(ids)('%s warns when a dive takes it past its limit, not in level flight', (id) => {
    const f = jet(id, 1000, 250, 1);
    run(f, 60, () => { f.controls.pitch = clamp(-(f.vel.y + (f.pos.y - 1000) * 0.1) * 0.01, -1, 1); expect(f.tooFast).toBe(false); });
    const d = jet(id, 9000, 330, 1); let warned = false;
    d.quat.setFromAxisAngle(d.pos.clone().set(1, 0, 0), -0.8); d.vel.applyQuaternion(d.quat);
    run(d, 30, () => { warned ||= d.tooFast; });
    expect(warned).toBe(true);
  });

  it('takes the senses only from a pilot who keeps pulling near nine G', () => {
    const under = (load: number, s: number) => { const p = new Pilot(), f = jet('f16'); f.load = load; let out = 0; for (let t = 0; t < s; t += DT) { p.update(DT, f); if (p.out) out ||= t; } return out; };
    expect(under(6.8, 60)).toBe(0);
    expect(under(9, 10)).toBe(0);
    expect(under(9, 25)).toBeGreaterThan(10);
  });

  it('judges each jet by its own legs, and takes points for a scraped tail', () => {
    const t: Touchdown = { sinkRate: 3, bank: 0, speed: 65, x: 0, z: 1100, fast: 1 };
    expect(scoreLanding({ ...t, soft: PLANES.f18.flight.soft }).total).toBe(100);
    expect(scoreLanding({ ...t, soft: PLANES.f16.flight.soft }).total).toBeLessThan(80);
    expect(scoreLanding({ ...t, soft: 3, tail: true }).total).toBe(80);
  });

  it('does not praise a jet that falls towards the runway', () => {
    const f = new Flight(); f.startOnFinal(2000); run(f, 0.5); f.vel.y = -14; f.pos.y += 60;
    expect(hint(f, PLANES.f16, 'landing', 20)).toMatch(/Yer yaqin|Juda tez/);
  });
});

it.each(Object.keys(PLANES) as PlaneId[])('%s keeps its nose where it is put on the way in to land', (id) => {
  const f = new Flight(); f.spec = PLANES[id].flight; f.startOnFinal(); f.pos.y += 200; f.vel.multiplyScalar(0.95);
  for (let i = 0; i < 20; i++) { f.controls.pitch = 0.5; f.update(1 / 60); }
  f.controls.pitch = 0; for (let i = 0; i < 40; i++) f.update(1 / 60);
  const put = f.attitude().pitch; for (let i = 0; i < 240; i++) f.update(1 / 60);
  expect(Math.abs(f.attitude().pitch - put) * 57.3).toBeLessThan(2);
});

it('is smooth near the ground on a still day, and is moved about by a strong wind', () => {
  const ripple = (wind: number) => {
    const f = new Flight(); f.spec = PLANES.f35.flight; f.setWind(wind, 0.5); f.startOnFinal(); f.pos.y += 150 - f.heightAboveGround;
    const g: number[] = []; let last = 0;
    for (let i = 0; i < 600; i++) { f.update(1 / 60); if (i > 60) g.push(Math.abs(f.load - last)); last = f.load; }
    return g.reduce((a, b) => a + b) / g.length;
  };
  const still = ripple(0), light = ripple(3), strong = ripple(9);
  expect(light).toBeGreaterThan(still); expect(strong).toBeGreaterThan(still * 1.5);
});

it.each(Object.keys(PLANES) as PlaneId[])('%s gathers way in a roll and stops where it is let go', (id) => {
  const f = new Flight(); f.spec = PLANES[id].flight; f.startInAir(1500, 200, 0.8);
  f.controls.roll = 1; f.update(1 / 60); const first = f.rates.roll;
  for (let i = 1; i < 60; i++) f.update(1 / 60);
  const full = f.rates.roll; let on = 0; f.controls.roll = 0;
  expect(first).toBeLessThan(full * 0.08);
  for (let i = 0; i < 60; i++) { f.update(1 / 60); on += f.rates.roll / 60; }
  expect(on / full).toBeLessThan(0.12); expect(f.rates.roll).toBeGreaterThan(-0.05);
});

it('the F/A-18E held right back settles near 48 degrees to the air, as in the Flight International test', () => {
  const f = new Flight(); f.spec = PLANES.f18.flight; f.startInAir(6000, 90, 0); f.fuel = 2500;
  for (let i = 0; i < 1200; i++) { f.controls.throttle = 0; f.controls.pitch = 1; f.controls.roll = -f.attitude().bank; f.update(1 / 60); }
  expect(f.crash).toBeNull(); expect(Math.abs(f.alpha * 57.3 - 48)).toBeLessThan(3);
});

it('at its limit the F-16 hardly answers the pedals, the F-35 does', () => {
  const swing = (id: PlaneId) => {
    const f = new Flight(); f.spec = PLANES[id].flight; f.startInAir(6000, 110, 1); let most = 0;
    for (let i = 0; i < 600; i++) { f.controls.pitch = 1; f.controls.yaw = i > 300 ? 1 : 0; f.update(1 / 60); if (i > 300) most = Math.max(most, Math.abs(f.rates.yaw)); }
    return most;
  };
  expect(swing('f35')).toBeGreaterThan(swing('f16') * 3);
});

describe('pedal turn', () => {
  const turn = (id: 'f35' | 'f22' | 'f18', stick = 0) => {
    const f = new Flight(); f.spec = PLANES[id].flight; f.startInAir(4000, 110, 1); f.unrest = 0;
    const nose = new Vector3(), last = new Vector3(0, 0, -1);
    let turned = 0, slip = 0, out = 0;
    for (let t = 0; t < 17; t += 1 / 60) {
      const on = t > 4 && t < 14;
      Object.assign(f.controls, { throttle: 1, pitch: t < 14 ? 1 : 0, yaw: on ? 1 : 0, roll: on ? stick : 0 });
      f.update(1 / 60);
      nose.set(0, 0, -1).applyQuaternion(f.quat);
      if (on) { turned += last.angleTo(nose); slip = Math.max(slip, Math.abs(f.beta)); }
      last.copy(nose);
      out = f.alpha;
    }
    return { turned: turned * 57.3, slip: slip * 57.3, out: out * 57.3 };
  };

  it('swings the F-35 and the F-22 round about their path, and lets go at once', () => {
    for (const id of ['f35', 'f22'] as const) {
      const { turned, slip, out } = turn(id);
      expect(turned, id).toBeGreaterThan(220);
      expect(turned, id).toBeLessThan(420);
      expect(slip, id).toBeLessThan(12);
      expect(out, id).toBeLessThan(20);
    }
  });

  it('wallows a little while it falls with the nose held up, but does not tip over', () => {
    const f = jet('f35', 5000, 120, 0); f.unrest = 0;
    let bank = 0, t = 0;
    run(f, 25, () => { f.controls.throttle = 0; f.controls.pitch = 1; if ((t += DT) > 8) bank = Math.max(bank, Math.abs(f.attitude().bank)); });
    expect(f.alpha).toBeGreaterThan(0.7);
    expect(bank).toBeGreaterThan(0.03);
    expect(bank).toBeLessThan(0.2);
  });

  it('is slow in the F/A-18E, which takes 25 s for half a circle', () => { const { turned } = turn('f18'); expect(turned).toBeGreaterThan(45); expect(turned).toBeLessThan(160); });

  it('goes right round in the F/A-18E with stick and pedal to one side', () => {
    const { turned, out } = turn('f18', 1);
    expect(turned).toBeGreaterThan(180); expect(turned).toBeLessThan(320); expect(out).toBeLessThan(20);
  });
});
