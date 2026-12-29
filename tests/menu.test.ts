import { describe, expect, it } from 'vitest';
import { PLANES, type PlaneId } from '../src/planes';
import { Flight, clamp } from '../src/sim/flight';
import { MISSIONS, TOP_SPEED, figures } from '../src/ui/menu';

describe('the figures in the menu', () => {
  it.each(Object.keys(PLANES) as PlaneId[])('%s really reaches the speed it is shown with', (id) => {
    const f = new Flight(), { flight } = PLANES[id];
    f.spec = flight;
    f.startInAir(1000, 250, 1);
    for (let i = 0; i < 60 * 150; i++) {
      f.fuel = flight.startFuel;
      f.controls.pitch = clamp(-(f.vel.y + (f.pos.y - 1000) * 0.1) * 0.01, -1, 1);
      f.update(1 / 60);
    }
    expect(Math.abs(f.speed * 3.6 - TOP_SPEED[id])).toBeLessThan(15);
  });

  it('fits every bar', () => {
    for (const p of Object.values(PLANES)) for (const [, , share] of figures(p)) { expect(share).toBeGreaterThan(0); expect(share).toBeLessThanOrEqual(1); }
  });

  it('writes with the straight apostrophe', () => { expect(JSON.stringify(MISSIONS)).not.toMatch(/[\u2018\u2019\u02bb\u02bc]/); });
});
