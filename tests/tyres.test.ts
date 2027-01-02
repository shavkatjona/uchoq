import { Points, Texture, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createVapour } from '../src/jet/vapour';
import { PLANES } from '../src/planes';
import { Flight } from '../src/sim/flight';

const roll = (wet: boolean) => {
  const f = new Flight(), v = createVapour(new Texture()), eye = new Vector3(0, 5, 1020), smoke = v.group.children.find((m) => m instanceof Points) as Points;
  f.spec = PLANES.f35.flight; v.fit(PLANES.f35.look); f.pos.set(0, 2, 1000); f.vel.set(0, 0, -70); f.wet = wet; v.touch(f, 1);
  const many: number[] = [], from: number[] = [];
  for (let t = 0; t < 3.6; t += 1 / 30) { f.pos.addScaledVector(f.vel, 1 / 30); v.update(1 / 30, f, eye, t); many.push(smoke.visible ? smoke.geometry.drawRange.count : 0); if (many.length === 15) for (let i = 0; i < many[14]; i++) from.push(smoke.geometry.getAttribute('position').getZ(i)); }
  return { many, from };
};

it('leaves a bank of tyre smoke some twenty metres long where the wheels met the runway, and it is gone after three seconds', () => {
  const { many, from } = roll(false);
  expect(Math.max(...many)).toBeGreaterThan(25); expect(Math.max(...many)).toBeLessThanOrEqual(72);
  expect(Math.max(...from) - Math.min(...from)).toBeGreaterThan(15); expect(Math.max(...from) - Math.min(...from)).toBeLessThan(40);
  expect(many.at(-1)).toBe(0);
});

it('has none on a wet runway', () => { expect(Math.max(...roll(true).many)).toBe(0); });
