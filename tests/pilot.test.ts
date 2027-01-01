import { describe, expect, it } from 'vitest';
import { Flight } from '../src/sim/flight';
import { Pilot, wobble } from '../src/sim/pilot';

function under(load: number, seconds: number, p = new Pilot(), dt = 1 / 60) {
  const f = new Flight(); f.startInAir(); f.load = load;
  for (let t = 0; t < seconds; t += dt) p.update(dt, f);
  return p;
}

describe('the pilot', () => {
  it('sees well in ordinary turns', () => { expect(under(4.5, 10).grey).toBe(0); });
  it('loses sight little by little at nine G, never all at once, and gets it back', () => {
    expect(under(9, 0.5).grey).toBeLessThan(0.3);
    const fresh = under(9, 4).grey, p = under(9, 12);
    expect(fresh).toBeGreaterThan(0.35); expect(fresh).toBeLessThan(0.65); // straining holds the middle of the picture
    expect(p.out).toBe(0); expect(p.grey).toBeGreaterThan(0.8); // and it closes in before the pilot faints
    expect(under(9, 15).out).toBeGreaterThan(0);
    expect(under(1, 3, p).grey).toBeLessThan(0.05);
  });
  it('loses sight sooner when a hard pull follows a push, and not in an ordinary turn', () => {
    const after = under(6.5, 2, under(-1.5, 5)).grey;
    expect(after).toBeGreaterThan(under(6.5, 2).grey + 0.15); expect(under(6.5, 2, under(1, 30, under(-1.5, 5))).grey).toBeLessThan(under(6.5, 2).grey + 0.06);
    expect(under(3, 3, under(-1, 3)).grey).toBe(0);
  });
  it('nods at touchdown and comes to rest, in slow frames too', () => {
    for (const dt of [1 / 60, 0.5]) {
      const p = new Pilot(), f = new Flight(); f.startInAir(); f.load = 1;
      p.knock(2); p.update(dt === 0.5 ? dt : 0.06, f);
      expect(Math.abs(p.jolt)).toBeLessThan(60);
      for (let i = 0; i < 6 / dt; i++) p.update(dt, f);
      expect(Math.abs(p.jolt)).toBeLessThan(0.05);
    }
  });
  it('feels every joint once with each pair of wheels', () => {
    const p = new Pilot(), f = new Flight(); f.startOnRunway(); p.reset(f); f.vel.set(0, 0, -60);
    let n = 0;
    for (let i = 0; i < 600; i++) { f.pos.z -= 1; p.update(1 / 60, f, () => n++); }
    expect(n).toBeGreaterThanOrEqual(26); expect(n).toBeLessThanOrEqual(28);
  });
  it('trembles within bounds', () => { for (let t = 0; t < 50; t += 0.13) expect(Math.abs(wobble(t, 3))).toBeLessThanOrEqual(1); });
});
