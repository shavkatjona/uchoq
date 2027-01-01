import { expect, it } from 'vitest';
import { PLANES } from '../src/planes';
import { Flight } from '../src/sim/flight';

/** Ten seconds with the stick held, then how the jet lies and how fast it is */
function fly(id: 'f35' | 'f16', hurt: number[], pitch: number, seconds: number) {
  const f = new Flight(); f.spec = PLANES[id].flight; f.startInAir(3000, 230, 0.8); hurt.forEach((x, i) => { f.hurt[i] = x; });
  for (let t = 0; t < seconds; t += 1 / 60) { f.controls.pitch = pitch; f.update(1 / 60); }
  return { bank: f.attitude().bank, speed: f.speed, load: f.load };
}

for (const id of ['f35', 'f16'] as const) {
  it(`${id}: a torn wing drops when the jet pulls, and hardly in level flight`, () => {
    expect(Math.abs(fly(id, [0, 0, 0, 0], 0.5, 2).bank)).toBeLessThan(0.05);
    expect(fly(id, [0, 1, 0, 0], 0.5, 2).bank).toBeLessThan(-0.08); expect(fly(id, [0, 0, 1, 0], 0.5, 2).bank).toBeGreaterThan(0.08);
    expect(Math.abs(fly(id, [0, 1, 0, 0], 0, 5).bank)).toBeLessThan(0.15);
  });
  it(`${id}: torn, it is slower`, () => {
    const whole = fly(id, [0, 0, 0, 0], 0, 20).speed;
    expect(fly(id, [0, 1, 1, 0], 0, 20).speed).toBeLessThan(whole - 5); expect(fly(id, [0, 0, 0, 1], 0, 20).speed).toBeLessThan(whole - 5);
  });
}

it('a new flight starts whole', () => { const f = new Flight(); f.hurt.fill(1); f.startInAir(3000, 230, 0.8); expect(f.hurt).toEqual([0, 0, 0, 0]); });
