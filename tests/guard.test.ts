import { describe, expect, it } from 'vitest';
import { Euler } from 'three';
import { PLANES, type PlaneId } from '../src/planes';
import { Flight } from '../src/sim/flight';
import { Assist } from '../src/sim/assist';
import { Guard } from '../src/sim/guard';

const D = 1 / 60, DEG = Math.PI / 180;
/** A dive with nobody's hand on the stick; what came of it */
function dive(id: PlaneId, V: number, steep: number, bank: number, step = D, hand = (_: Flight) => {}) {
  const f = new Flight(), g = new Guard(); f.spec = PLANES[id].flight; f.startInAir(1500, V, 0.6); f.unrest = 0;
  f.pos.set(0, Math.sin(steep * DEG) * V * 9 + 300, -1500);
  f.quat.setFromEuler(new Euler(-steep * DEG, 0, -bank * DEG, 'YXZ')); f.vel.set(0, -Math.sin(steep * DEG) * V, -Math.cos(steep * DEG) * V);
  let took = 0, on = false, low = 1e9, load = 0, up = 0;
  for (let t = 0; t < 25 && !f.crash; t += step) {
    Object.assign(f.controls, { pitch: 0, roll: 0, yaw: 0 }); hand(f);
    const now = g.fly(f, step); if (now && !on) took++; if (now) { load = Math.max(load, f.load); } else if (on) up = Math.max(up, f.vel.y); on = now;
    f.update(step); low = Math.min(low, f.heightAboveGround);
  }
  return { crash: f.crash, took, low, load, up, on };
}

describe('ground collision avoidance', () => {
  it('saves the F-16 and the F-35 from dives of every kind, with about 5 g, and gives the stick back climbing', () => {
    for (const id of ['f16', 'f35'] as const) for (const V of [120, 200, 280]) for (const steep of [10, 30, 60, 85]) for (const bank of [0, 70, 180]) {
      const r = dive(id, V, steep, bank), name = `${id} ${V} ${steep} ${bank}`;
      expect(r.crash, name).toBeNull(); expect(r.took, name).toBe(1); expect(r.load, name).toBeLessThan(5.6); expect(r.on, name).toBe(false); expect(r.up, name).toBeGreaterThan(0);
    }
  });
  it('waits until the last moment: a gentle dive goes on to under 50 m', () => { for (const id of ['f16', 'f35'] as const) expect(dive(id, 200, 10, 0).low).toBeLessThan(50); });
  it('also saves one who keeps pulling in a bank past the vertical, or pushes the nose down and never lets go, without handing the stick to and fro', () => {
    for (const id of ['f16', 'f35'] as const) for (const [roll, pitch] of [[0, 1], [0, -1]] as const) {
      const f = new Flight(), g = new Guard(); f.spec = PLANES[id].flight; f.startInAir(1200, 250, 0.9); let changes = 0, was = false, low = 1e9;
      for (let t = 0; t < 20 && !f.crash; t += D) {
        Object.assign(f.controls, { roll: pitch > 0 && t < 0.8 ? 1 : roll, pitch: pitch > 0 && t < 0.8 ? 0 : pitch });
        const on = g.fly(f, D); if (on !== was) changes++; was = on; f.update(D); low = Math.min(low, f.heightAboveGround);
      }
      expect(f.crash, `${id} ${pitch}`).toBeNull(); expect(low).toBeGreaterThan(20); expect(changes).toBeLessThan(9);
    }
  });
  it('in low flight it takes over later on a gentle path, and still in time', () => {
    const sink = (low: boolean) => {
      const f = new Flight(), g = new Guard(); g.low = low; f.spec = PLANES.f16.flight; f.startInAir(150, 220, 0.8); f.pos.z = -1500; f.unrest = 0; f.vel.y = -19; let at = 0, least = 1e9;
      for (let t = 0; t < 15 && !f.crash; t += D) { f.controls.pitch = f.controls.roll = 0; if (g.fly(f, D)) at ||= f.heightAboveGround; f.update(D); least = Math.min(least, f.heightAboveGround); }
      expect(f.crash).toBeNull(); expect(least).toBeGreaterThan(1); return at;
    };
    expect(sink(true)).toBeLessThan(sink(false));
  });
  it('easy controls: a dive pushed for 8 s and let go ends level, in one smooth bow without an alarm and without a hard push on the way', () => {
    for (const id of ['f16', 'f35', 'f18', 'f22'] as const) {
      const f = new Flight(), a = new Assist(), g = new Guard(); f.spec = PLANES[id].flight; f.startInAir(2000, 220, 0.8); f.unrest = 0; let least = 9, most = 0, alarms = 0;
      for (let t = 0; t < 45 && !f.crash; t += D) { a.fly(f, 0, t < 8 ? -1 : 0, D); if (g.fly(f, D)) a.reset(); f.update(D); least = Math.min(least, f.load); most = Math.max(most, f.load); if (f.pullUp) alarms++; }
      expect(f.crash, id).toBeNull(); expect(least, id).toBeGreaterThan(-2); expect(Math.abs(f.vel.y), id).toBeLessThan(8); expect(f.heightAboveGround, id).toBeGreaterThan(30); expect(most, id).toBeLessThan(5); expect(alarms, id).toBe(0);
    }
  });
  it('works on a slow screen', () => { expect(dive('f35', 200, 30, 70, 1 / 12).crash).toBeNull(); });
  it('lets a jet with its flaps out settle on the runway on its belly, but not beside it', () => {
    const settle = (x: number) => {
      const f = new Flight(), g = new Guard(); f.spec = PLANES.f16.flight; f.startInAir(20, 80, 0.1); f.unrest = 0; f.flaps = f.controls.flaps = 1; f.pos.set(x, 14, 900); let took = false;
      for (let t = 0; t < 12 && !f.crash; t += D) { f.controls.pitch = f.controls.roll = 0; f.vel.y = -3.2; if (g.fly(f, D)) { took = true; break; } f.update(D); }
      return { took, crash: f.crash };
    };
    expect(settle(0)).toEqual({ took: false, crash: 'gear' }); expect(settle(300).took).toBe(true);
  });
  it('the jets without it, and all with the wheels out, are left alone', () => {
    expect(dive('f18', 200, 20, 0).took).toBe(0); expect(dive('f22', 200, 20, 0).took).toBe(0);
    expect(dive('f16', 90, 5, 0, D, (f) => { f.controls.gearDown = true; }).took).toBe(0);
  });
  it('level flight at 30 m does not wake it', () => {
    const f = new Flight(), g = new Guard(); f.spec = PLANES.f35.flight; f.startInAir(32, 220, 0.8); f.pos.z = -500; f.unrest = 0; let took = 0;
    for (let t = 0; t < 8; t += D) { f.controls.pitch = Math.max(-0.3, Math.min(0.3, (32 - f.pos.y) * 0.02 - f.vel.y * 0.05)); if (g.fly(f, D)) took++; f.update(D); }
    expect(took).toBe(0);
  });
});
