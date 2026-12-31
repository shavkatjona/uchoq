import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PLANES, type PlaneId } from '../src/planes';
import { Flight } from '../src/sim/flight';
import { PARTS, STEPS, partOf } from '../src/ui/lesson';

describe('the lesson', () => {
  it('writes with the straight apostrophe', () => { expect(JSON.stringify(STEPS)).not.toMatch(/[\u2018\u2019\u02bb\u02bc]/); });

  it('has parts that follow one another', () => {
    expect(PARTS).toHaveLength(5);
    PARTS.forEach((p, i) => {
      expect(p.from).toBe(i ? PARTS[i - 1].from + PARTS[i - 1].count : 0);
      expect(partOf(p.from)).toBe(i); expect(partOf(p.from + p.count - 1)).toBe(i);
    });
    // A first flight, not a lecture
    expect(PARTS[0].count).toBeLessThanOrEqual(7);
  });

  it('points only at things that exist', () => {
    const hud = readFileSync('src/ui/hud.ts', 'utf8'), page = readFileSync('index.html', 'utf8');
    for (const { spot } of STEPS) {
      if (spot && 'hud' in spot) expect(hud).toContain(`places.${spot.hud} =`);
      if (spot && 'button' in spot) expect(page).toContain(`id="${spot.button}"`);
    }
  });

  it.each(Object.keys(PLANES) as PlaneId[])('%s: no task is done before the pilot has touched anything', (id) => {
    for (const s of STEPS.filter((x) => x.done && x.set)) {
      const f = new Flight(); f.spec = PLANES[id].flight;
      f.startInAir(1400, s.set === 'slow' ? 125 : 200, s.set === 'slow' ? 0.5 : 0.65);
      if (s.set === 'climb') f.vel.set(0, f.speed * 0.17, -f.speed * 0.985);
      f.update(1 / 30);
      expect(s.done!(f, { x: 0, y: 0 }), s.title).toBe(false);
    }
  });

  it.each(Object.keys(PLANES) as PlaneId[])('%s: the wheels may come out at the speed of that step', (id) => {
    expect(125).toBeLessThan(PLANES[id].flight.gearSpeed);
    const f = new Flight(); f.spec = PLANES[id].flight; f.startInAir(1400, 125, 0.5); f.controls.gearDown = true;
    for (let i = 0; i < 60 * 8; i++) f.update(1 / 60);
    expect(f.gear).toBe(1); expect(f.gearJammed).toBe(false);
  });
});
