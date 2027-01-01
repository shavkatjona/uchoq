import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { PLANES } from '../src/planes';
import { Flight, clamp } from '../src/sim/flight';
import { Wakes } from '../src/sim/wake';

const DT = 1 / 60;
const jet = () => { const f = new Flight(); f.spec = PLANES.f35.flight; f.startInAir(3000, 220, 0.8); f.unrest = 0; return f; };
const hold = (f: Flight, bank: number, pull: number) => { f.controls.roll = clamp((bank - f.attitude().bank) * 1.6, -1, 1); f.controls.pitch = pull; };

describe('the air behind a jet', () => {
  it('shakes the one who follows close behind, and nobody a little aside', () => {
    const wakes = new Wakes(), up = new Vector3(0, 1, 0), lead = { pos: new Vector3(0, 3000, 0), vel: new Vector3(0, 0, -220), load: 5 };
    for (let t = 0; t < 3; t += DT) { lead.pos.addScaledVector(lead.vel, DT); wakes.leave(DT, lead, up); }
    const behind = (x: number, y: number, z: number) => wakes.felt({ pos: lead.pos.clone().add(new Vector3(x, y, z)) });
    expect(behind(0, -12, 250)).toBeGreaterThan(0.4);
    expect(behind(40, 0, 250)).toBe(0);
    expect(behind(0, 0, -50)).toBe(0);
  });

  it('is choppy far behind a tanker, light in the place under its tail, and still beside it', () => {
    const wakes = new Wakes(), up = new Vector3(0, 1, 0), big = { pos: new Vector3(0, 5000, 0), vel: new Vector3(0, 0, -172), load: 1 };
    for (let t = 0; t < 8; t += DT) { big.pos.addScaledVector(big.vel, DT); wakes.leave(DT, big, up, true); }
    const at = (x: number, y: number, z: number) => wakes.felt({ pos: big.pos.clone().add(new Vector3(x, y, z)) });
    expect(at(0, -4, 700)).toBeGreaterThan(0.3);
    const place = at(0, -11.5, 38); expect(place).toBeGreaterThan(0.03); expect(place).toBeLessThan(0.2);
    expect(at(-46, 4, 32)).toBe(0);
  });

  it('is not felt by the jet that makes it, flying straight or turning', () => {
    const f = jet(), wakes = new Wakes();
    for (let t = 0; t < 12; t += DT) { hold(f, t > 5 ? 1.3 : 0, t > 5 ? 0.6 : 0); f.update(DT); wakes.leave(DT, f, f.up); expect(wakes.felt(f)).toBe(0); }
  });

  it('rocks the wings and the load, but the jet stays in hand', () => {
    const f = jet(); let bank = 0, load = 0;
    for (let t = 0; t < 4; t += DT) { f.wash = t > 1 && t < 2.5 ? 0.8 : 0; f.update(DT); bank = Math.max(bank, Math.abs(f.attitude().bank)); load = Math.max(load, Math.abs(f.load - 1)); }
    expect(bank).toBeGreaterThan(0.02);
    expect(bank).toBeLessThan(0.3);
    expect(load).toBeGreaterThan(0.15);
    expect(load).toBeLessThan(2);
  });
});
