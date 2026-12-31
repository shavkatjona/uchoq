import { describe, expect, it } from 'vitest';
import { Tape } from '../src/film';
import { Flight } from '../src/sim/flight';
import { heat, wayOf } from '../src/ui/track';

describe('the picture of the way', () => {
  it('follows the flight from its beginning to its end', () => {
    const f = new Flight(), r = new Tape(); f.startInAir(500, 200, 0.7);
    for (let i = 0; i < 300; i++) { f.update(1 / 30); r.push(i / 30, f); }
    const way = wayOf(r, 50), a = way[0], b = way[49];
    expect(way).toHaveLength(50); expect(Math.abs(b.far - Math.hypot(b.x - a.x, b.z - a.z))).toBeLessThan(30);
    expect(b.far).toBeGreaterThan(1500); expect(b.speed).toBeGreaterThan(100);
  });
  it('has a colour for every height', () => { for (const h of [-5, 0, 60, 300, 2000, 20000]) expect(heat(h)).toMatch(/^rgb\(\d+,\d+,\d+\)$/); });
});
