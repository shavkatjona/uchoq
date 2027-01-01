import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLANES, type PlaneId } from '../src/planes';
import { Flight, scoreLanding } from '../src/sim/flight';
import { Teacher } from '../src/sim/teacher';
import { setRelief } from '../src/sim/terrain-height';
import { CROSS, glidePilot } from '../src/sim/trial';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));
const all = Object.keys(PLANES) as PlaneId[], dt = 1 / 30;

describe('the harder landings', () => {
  it.each(all)('%s can be glided to the runway without its engine', (id) => {
    const f = new Flight(); f.spec = PLANES[id].flight; f.setWind(3, 0.6); f.startGliding();
    let t = 0; for (; t < 200 && !f.crash && !(f.touchdown && f.speed < 3); t += dt) { glidePilot(f, dt); f.update(dt); }
    expect([f.crash, Math.round(f.touchdown?.sinkRate ?? 99) < 5, f.speed < 3]).toEqual([null, true, true]);
    expect(f.rpm).toBeLessThan(0.05);
  });
  it.each(all)('%s sinks faster with a dead engine than with an idling one', (id) => {
    const down = (dead: boolean) => { const f = new Flight(); f.spec = PLANES[id].flight; f.startInAir(4000, 150, 0); f.rpm = 0; f.flameout = dead; for (let t = 0; t < 30; t += dt) { f.controls.pitch = 0; f.update(dt); } return f.pos.y * 9.81 + f.speed ** 2 / 2; };
    expect(down(true)).toBeLessThan(down(false) - 300);
  });
  it.each(all)('%s can be landed in the strong side wind', (id) => {
    for (const side of [1, -1]) {
      const f = new Flight(), who = new Teacher(); f.spec = PLANES[id].flight; f.setWind(CROSS.speed, side * CROSS.from); who.begin(f);
      for (let t = 0; t < 200 && !f.crash && !(f.touchdown && f.speed < 3); t += dt) { who.fly(dt, f); f.update(dt); }
      expect(f.crash).toBe(null); expect(scoreLanding(f.touchdown!).total).toBeGreaterThan(50);
    }
  });
});
