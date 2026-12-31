import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { afterEach, expect, it } from 'vitest';
import { PLANES } from '../src/planes';
import { Flight, clamp } from '../src/sim/flight';
import { Low } from '../src/sim/low';
import { Strike } from '../src/sim/strike';
import { setGorge, setRelief } from '../src/sim/terrain-height';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));
afterEach(() => setGorge(null));

it('low flying: never "go lower" right after the alarm for the ground, and a hill ahead is told before it', () => {
  const f = new Flight(), low = new Low(); f.spec = PLANES.f35.flight; low.start(f);
  let alarm = -99, alarms = 0, told = 0, wrong = 0, hill = -99;
  for (let t = 0; t < 88 && !f.crash; t += 1 / 60) {
    const { bank } = f.attitude(), h = f.heightAboveGround, text = low.hint(f, false);
    if (f.pullUp) { if (t - alarm > 4) { alarms++; if (t - hill < 4) told++; } alarm = t; }
    if (text.includes('tepalik')) hill = t;
    if (t - alarm < 3.5 && /pastroq|balandsiz/.test(text)) wrong++;
    f.controls.roll = clamp(-bank * 2, -1, 1); f.controls.throttle = 0.8;
    f.controls.pitch = t - alarm < 1 ? 0.9 : clamp((clamp((90 - h) * 0.3, -14, 14) - f.vel.y) * 0.04, -0.4, 0.6);
    f.update(1 / 60); low.update(1 / 60, f, () => {});
  }
  expect(f.crash).toBeNull(); expect(alarms).toBeGreaterThan(0); expect(wrong).toBe(0); expect(told).toBeGreaterThanOrEqual(alarms / 2);
});

it('bombing run: past the target it says which way to turn back', () => {
  const f = new Flight(), s = new Strike(); f.spec = PLANES.f35.flight; s.start(f, 0); s.phase = 'attack';
  f.pos.copy(s.target).add(new Vector3(200, 300, 900)); f.vel.set(0, 0, 220); // flying towards +z, so +x lies to the left
  expect(s.hint(f, false, 60)).toContain("o'ngga"); f.pos.x -= 400; expect(s.hint(f, false, 60)).toContain('chapga');
  f.pos.z -= 2500; expect(s.hint(f, false, 60)).toContain('Doirachani');
});
