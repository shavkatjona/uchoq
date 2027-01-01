import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { PLANES } from '../src/planes';
import { Flight } from '../src/sim/flight';
import { groundHeight, setRelief } from '../src/sim/terrain-height';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));
const D = 110, slope = (x: number, z: number) => (groundHeight(x + D, z) - groundHeight(x - D, z)) / (2 * D);
/** How fast the air rises and how torn it is, 150 m over this place, with the wind towards +x */
function air(x: number, z: number, wind = 5) {
  const f = new Flight(); f.spec = PLANES.f35.flight; f.startInAir(1000, 220, 0.8); f.breeze.set(wind, 0, 0);
  for (let i = 0; i < 90; i++) { f.pos.set(x, groundHeight(x, z) + 150, z); f.update(1 / 60); }
  return (f as unknown as { slope: { up: number; torn: number } }).slope;
}

it('wind rises on the slope it meets, sinks and breaks up behind it, and leaves the plain of the airfield alone', () => {
  let rise = [0, 0, 0], fall = [0, 0, 0];
  for (let x = -26000; x < 26000; x += 1000) for (let z = -26000; z < 26000; z += 1000) { const s = slope(x, z); if (s > rise[0]) rise = [s, x, z]; if (s < fall[0]) fall = [s, x, z]; }
  const front = air(rise[1], rise[2]), lee = air(fall[1], fall[2]);
  expect(front.up).toBeGreaterThan(1.5); expect(front.up).toBeLessThan(6); expect(front.torn).toBe(0);
  expect(lee.up).toBeLessThan(-1.5); expect(lee.up).toBeGreaterThan(-6); expect(lee.torn).toBeGreaterThan(0.4);
  for (const z of [1500, 3000, 5000, 8000, -3000]) expect(Math.abs(air(0, z).up)).toBeLessThan(0.05);
});
