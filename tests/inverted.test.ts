import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PLANES, type PlaneId } from '../src/planes';
import { Flight, clamp } from '../src/sim/flight';
import { urgent } from '../src/ui/coach';

const DT = 1 / 60;
/** Upside down and level for so many seconds, by a steady hand; then the seconds upright that follow */
function hang(id: PlaneId, seconds: number, upright = 0) {
  const f = new Flight(); f.spec = PLANES[id].flight; f.startInAir(4000, 230, 0.7); f.controls.throttle = 0.7;
  f.quat.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI));
  for (let t = 0; t < seconds; t += DT) { f.controls.pitch = clamp(-0.3 + f.vel.y * 0.03, -0.7, 0.3); f.update(DT); }
  const low = f.rpm, starved = f.starved;
  if (upright) f.quat.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI));
  for (let t = 0; t < upright; t += DT) { f.controls.pitch = 0; f.update(DT); }
  return { f, low, starved };
}

describe('hanging upside down', () => {
  it.each(Object.keys(PLANES) as PlaneId[])('%s: a few seconds cost nothing, longer than ten the engine fades', (id) => {
    expect(hang(id, 7).low).toBeGreaterThan(0.65);
    const long = hang(id, 15, 6);
    expect(long.starved).toBe(true); expect(long.low).toBeLessThan(0.25);
    expect(long.f.starved).toBe(false); expect(long.f.rpm).toBeGreaterThan(0.6);
  });
  it('shows its warning in red', () => { expect(urgent('Roll upright! No fuel reaches the engine')).toBe(true); expect(urgent('Stop pushing! No fuel reaches the engine')).toBe(true); });
});
