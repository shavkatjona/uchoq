import { describe, expect, it } from 'vitest';
import { OPEN, gates, held, since } from '../src/world/gates';
import { PERIOD, RAIL, SPEED, TRAIN, headAt } from '../src/world/rail';
import { world } from '../src/world/village';

const list = gates(() => 1);
describe('where streets cross the railway', () => {
  it('lies on the line, with room to stop on both sides', () => {
    expect(list.length).toBeGreaterThan(50); expect(list.filter((g) => g.barred).length).toBeGreaterThan(10);
    for (const g of list) { const [x, z] = world(g.along ? g.at : g.line, g.along ? g.line : g.at); expect(RAIL.from(x, z)).toBeLessThan(2.5); expect(g.from).toBeLessThan(g.stop[0]); expect(g.stop[0]).toBeLessThan(g.at); expect(g.at).toBeLessThan(g.stop[1]); expect(g.stop[1]).toBeLessThan(g.to); }
  });
  it('is shut for as long as the train is there', () => {
    for (const s of [500, 4360, 9000]) for (let t = 0; t < PERIOD / SPEED; t += 1) { const head = headAt(t); if (head > s - 20 && head - TRAIN < s + 10) { const e = since(s, head); expect(e).toBeGreaterThan(5); expect(e).toBeLessThan(OPEN); } }
  });
});

describe('a car at the gate', () => {
  it('never drives backwards, never leaps, and is not on the rails while the gate is shut', () => {
    for (const v of [5, 8, 14]) for (const from of [-26, -60, -200, -500]) { let was = held(from, v, 0, 4); for (let t = 0.1; t < 400; t += 0.1) { const x = held(from + v * t, v, t, 4); expect(x).toBeGreaterThan(was - 1e-6); expect(x - was).toBeLessThan(0.1 * v * 1.75); if (t < OPEN) expect(x).toBeLessThan(0); was = x; } expect(held(from + v * 400, v, 400, 4)).toBeCloseTo(from + v * 400, 3); }
  });
  it('lets through who is too near to stop', () => { expect(held(-10 + 8 * 5, 8, 5, 4)).toBe(30); });
  it('keeps the order of the queue', () => { for (let t = 0; t < 250; t++) expect(held(-40 + 8 * t, 8, t, 4) - held(-90 + 8 * t, 8, t, 12.5)).toBeGreaterThan(6); });
});
