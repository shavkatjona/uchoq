import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PLANES } from '../src/planes';
import { Radio } from '../src/radio';
import { Flight, clamp } from '../src/sim/flight';
import { Meet } from '../src/sim/meet';
import { Range } from '../src/sim/range';
import { Strike } from '../src/sim/strike';
import { groundHeight, setRelief } from '../src/sim/terrain-height';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));

/** Carried to its place, then held there with the hands off */
function talk(kind: 'escort' | 'refuel') {
  const f = new Flight(), m = new Meet(), r = new Radio(), to = new Vector3(), dt = 1 / 30, range = new Range(groundHeight), strike = new Strike();
  f.spec = PLANES.f35.flight; m.start(f, kind); r.start();
  for (let t = 0; t < 300 && m.phase !== 'done' && m.phase !== 'lost'; t += dt) {
    const c = f.controls; m.spot(to); c.pitch = c.roll = 0; c.throttle = 0.5;
    if (m.phase === 'rock') c.roll = clamp((Math.floor(m.time / 1.5) % 2 ? 0.6 : -0.6) - f.attitude().bank, -0.7, 0.7);
    else if (m.phase === 'follow' && kind === 'refuel') { c.throttle = 0; c.pitch = -0.4; }
    else if (to.distanceTo(f.pos) > 100) { f.pos.addScaledVector(to.sub(f.pos).normalize(), 120 * dt); f.vel.copy(m.big.vel); }
    f.update(dt); m.update(dt, f, () => {});
    r.update(dt, { flight: f, plane: PLANES.f35, mission: kind, elapsed: t, range, strike, meet: m });
  }
  for (let i = 0; i < 600; i++) r.update(dt, null);
  return { phase: m.phase, said: r.log.map((l) => l.id) };
}

describe('the radio beside a big aircraft', () => {
  it('tells the pilot what to do with the silent airliner', () => {
    const { phase, said } = talk('escort');
    expect(phase).toBe('done'); expect(said).toEqual(['h_ghost', 'p_ghost', 'p_ghostnear', 'h_ghosthold', 'h_ghostrock', 'p_ghostback', 'h_ghosthome']);
  });
  it('lets the tanker talk the pilot in', () => {
    const { phase, said } = talk('refuel');
    expect(phase).toBe('done'); for (const id of ['t_hi', 'p_tank', 't_on', 't_full', 'p_thanks'] as const) expect(said).toContain(id);
  });
});
