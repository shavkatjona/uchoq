import { expect, it } from 'vitest';
import { patter } from '../src/audio';
import { PLANES } from '../src/planes';
import { Flight } from '../src/sim/flight';

/** How much the load wanders in half a minute of level flight, in G */
function shaken(unrest: number, cloud: number, height: number, wet = false) {
  const f = new Flight(); f.spec = PLANES.f35.flight; f.startInAir(height, 210, 0.75); f.unrest = unrest; f.cloud = cloud; f.wet = wet;
  let n = 0, sum = 0, squares = 0;
  for (let i = 0; i < 40 * 60; i++) {
    f.controls.roll = -f.attitude().bank * 2; f.controls.pitch = Math.max(-1, Math.min(1, -f.vel.y * 0.02)); f.update(1 / 60);
    if (i > 600) { n++; sum += f.load; squares += f.load ** 2; }
  }
  expect(f.crash).toBeNull();
  return Math.sqrt(squares / n - (sum / n) ** 2);
}

it('fog lies still, rain is rough and a cloud is rougher, yet none of it throws the jet about', () => {
  const fog = shaken(0.35, 0, 1500), clear = shaken(1, 0, 1500), rain = shaken(1.45, 0, 1500), cloud = shaken(1, 1, 2200);
  expect(fog).toBeLessThan(clear * 0.6); expect(rain).toBeGreaterThan(clear * 1.3);
  expect(cloud).toBeGreaterThan(shaken(1, 0, 2200) * 2); expect(Math.max(rain, cloud)).toBeLessThan(0.3);
});

it('over the roof of the rain the air is still', () => {
  const inside = shaken(1.45, 0.5, 2900, true), above = shaken(1.45, 0, 3700, true);
  expect(above).toBeLessThan(inside * 0.3); expect(above).toBeLessThan(shaken(1.45, 0, 3700) * 0.7);
});

it('rain on the canopy is single taps with quiet between them', () => {
  const d = new Float32Array(44_100); patter(d, 44_100);
  let loud = 0, power = 0; for (const v of d) { loud = Math.max(loud, Math.abs(v)); power += v * v; }
  expect(loud).toBeGreaterThan(0.4); expect(loud).toBeLessThan(3); expect(loud / Math.sqrt(power / d.length)).toBeGreaterThan(5);
});

it('wheels tremble the jet while they swing out, and not once they hang still; the air brake as long as it is open', () => {
  const f = new Flight(); f.spec = PLANES.f35.flight; f.startInAir(1500, 120, 0.5); f.update(1 / 60); expect(f.dragged).toBe(0);
  let most = 0; f.controls.gearDown = true; for (let i = 0; i < 300; i++) { f.update(1 / 60); most = Math.max(most, f.dragged); }
  expect(f.gear).toBe(1); expect(most).toBeGreaterThan(0.4); expect(f.dragged).toBe(0);
  f.startInAir(1500, 220, 0.5); f.controls.brake = true; for (let i = 0; i < 120; i++) f.update(1 / 60); expect(f.dragged).toBeGreaterThan(0.4);
});
