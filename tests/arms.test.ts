import { expect, it } from 'vitest';
import { PLANES } from '../src/planes';
import { Flight } from '../src/sim/flight';

const jet = (id: 'f18' | 'f35') => { const f = new Flight(); f.spec = PLANES[id].flight; f.startInAir(2500, 230, 0.8); f.unrest = 0; f.stores = id === 'f18' ? 2 : 0; return f; };
const fly = (f: Flight, s: number, each = () => {}) => { for (let t = 0; t < s; t += 1 / 60) { f.update(1 / 60); each(); } };

it('a bomb gone from one wing rolls the jet to the other side and lifts it, and it is caught again', () => {
  const f = jet('f18'); fly(f, 3); const load = f.load; f.shed(1);
  let bank = 0, most = 0; fly(f, 1.5, () => { bank = Math.min(bank, f.attitude().bank); most = Math.max(most, f.load); });
  expect(f.stores).toBe(1); expect(bank * 57.3).toBeLessThan(-4); expect(bank * 57.3).toBeGreaterThan(-16); expect(most).toBeGreaterThan(load + 0.03);
  expect(Math.abs(f.rates.roll)).toBeLessThan(0.03);
});

it('the gun slows the jet a little', () => {
  const a = jet('f35'), b = jet('f35'); b.recoil = PLANES.f35.gun.recoil; fly(a, 2); fly(b, 2);
  expect(a.speed - b.speed).toBeGreaterThan(1); expect(a.speed - b.speed).toBeLessThan(2.5);
});
