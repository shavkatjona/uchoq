import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Flight, GEAR_LENGTH } from '../src/sim/flight';
import { CELLS, INNER, drawnHeight, groundHeight, setRelief } from '../src/sim/terrain-height';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));

it('has the height of the land at every corner of the drawn squares', () => {
  for (let i = -100; i < 100; i += 7) {
    const x = i * CELLS.inner, z = (i * 37 % 120) * CELLS.inner;
    expect(drawnHeight(x, z)).toBeCloseTo(groundHeight(x, z), 3);
  }
});

it('runs straight inside a triangle and without a step over its sides', () => {
  const s = CELLS.inner;
  for (let i = 0; i < 60; i++) {
    const a = (i * 29 % 200 - 100) * s, c = (i * 53 % 200 - 100) * s, mid = drawnHeight(a + s / 4, c + s / 4);
    expect(mid).toBeCloseTo((groundHeight(a, c) * 2 + groundHeight(a + s, c) + groundHeight(a, c + s)) / 4, 3);
    expect(drawnHeight(a + s / 2 - 0.001, c + s / 2)).toBeCloseTo(drawnHeight(a + s / 2 + 0.001, c + s / 2), 2);
    expect(drawnHeight(a - 0.001, c + 30)).toBeCloseTo(drawnHeight(a + 0.001, c + 30), 2);
  }
  expect(INNER % CELLS.inner).toBe(0);
  expect(INNER / 2 % CELLS.inner).toBe(0);
});

it('lets a jet touch the land where it is seen', () => {
  // The spot, away from the runway, where the drawn ground lies furthest from the measured one
  let x = 0, z = 0, most = 0;
  for (let i = 0; i < 20_000; i++) { const a = i * 7919 % 16_000 - 8000, c = i * 6007 % 16_000 - 8000, d = Math.abs(drawnHeight(a, c) - groundHeight(a, c)); if (d > most) { most = d; x = a; z = c; } }
  expect(most).toBeGreaterThan(2);
  const f = new Flight(); f.pos.set(x, drawnHeight(x, z) + 50, z); f.gear = 0;
  expect(f.heightAboveGround).toBeCloseTo(50 - GEAR_LENGTH, 3);
  for (let a = -300; a <= 300; a += 30) for (let c = -2200; c <= 2200; c += 50) expect(drawnHeight(a, c)).toBe(0);
});
