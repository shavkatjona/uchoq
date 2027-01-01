import { describe, expect, it } from 'vitest';
import { PLANES, type PlaneId } from '../src/planes';
import { Flight } from '../src/sim/flight';
import { hint } from '../src/ui/coach';

describe('the nose held up until the speed is gone', () => {
  it.each(Object.keys(PLANES) as PlaneId[])('%s: the warning stays as long as the jet hangs there, however slow', (id) => {
    const f = new Flight(); f.spec = PLANES[id].flight; f.startInAir(4500, 150, 0);
    expect(f.stalling).toBe(false);
    // At the top of a climb straight up: no speed left, just beginning to fall
    f.vel.set(0, -4, 0);
    let slowest = 999, quiet = 0;
    for (let t = 0; t < 30; t += 1 / 60) {
      f.controls.throttle = 0; f.controls.pitch = 1; f.controls.yaw = t > 8 ? 1 : 0; f.update(1 / 60);
      slowest = Math.min(slowest, f.indicated);
      if (f.indicated < f.spec.approach.speed * 0.7 && !hint(f, PLANES[id], 'free', 10 + t, false).startsWith('Low speed!')) quiet++;
    }
    expect(slowest).toBeLessThan(10); expect(quiet).toBe(0);
  });
});
