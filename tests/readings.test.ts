import { expect, test } from 'vitest';
import { Readings } from '../src/jet/readings';
import { FEET, KNOTS, Flight } from '../src/sim/flight';

const flying = () => { const f = new Flight(); f.startInAir(1500, 200, 0.8); return f; };

test('the hands swing after their value and get there', () => {
  const f = flying(), r = new Readings(); r.reset(f);
  const before = r.ft; f.pos.y += 100;
  r.update(1 / 60, f); expect(r.ft).toBeGreaterThan(before); expect(r.ft).toBeLessThan(before + 100 * FEET * 0.2);
  for (let i = 0; i < 180; i++) r.update(1 / 60, f);
  expect(r.ft).toBeCloseTo(f.altitude * FEET, 0); expect(r.kt).toBeCloseTo(f.indicated * KNOTS, 0);
});

test('figures stand still for a moment, then show the value', () => {
  const f = flying(), r = new Readings(); r.reset(f);
  f.load = 3; r.update(0.05, f); expect(r.load).not.toBe(3);
  let changes = 0, last = r.load;
  for (let i = 0; i < 60; i++) { f.load = 3 + i / 60; r.update(1 / 60, f); if (r.load !== last) { changes++; last = r.load; } }
  expect(changes).toBeGreaterThan(4); expect(changes).toBeLessThan(10);
});

test('the most load is kept until the next flight', () => {
  const f = flying(), r = new Readings(); r.reset(f);
  f.load = 7.2; r.update(0.02, f); f.load = 1; r.update(0.02, f);
  expect(r.peak).toBe(7.2); r.reset(f); expect(r.peak).toBe(1);
});

test('a jet put elsewhere shows its new height at once', () => {
  const f = flying(), r = new Readings(); r.reset(f);
  f.pos.y += 3000; r.update(1 / 60, f); expect(r.ft).toBeCloseTo(f.altitude * FEET, 0);
});

test('the screens wake when the current comes, and are awake in a flight that starts in the air', () => {
  const f = flying(), r = new Readings(); r.reset(f); expect(r.awake).toBeGreaterThan(100);
  f.power = 0; r.reset(f); r.update(1, f); expect(r.awake).toBe(0);
  f.power = 0.2; r.update(0.5, f); expect(r.awake).toBe(0.5);
});

test('while time stands still a new flight has its values already', () => {
  const f = flying(), r = new Readings(); r.check(f);
  expect(r.speed).toBeCloseTo(f.indicated, 5); expect(r.height).toBeCloseTo(f.altitude, 5);
});
