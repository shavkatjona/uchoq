import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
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
