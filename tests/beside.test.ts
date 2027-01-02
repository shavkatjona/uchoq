import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PLANES, type PlaneId } from '../src/planes';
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

describe('the lever behind the tanker', () => {
  const beside = (id: PlaneId, lever: number, seconds: number, full = false) => {
    const f = new Flight(), m = new Meet(), to = new Vector3(); f.spec = PLANES[id].flight; m.start(f, 'refuel');
    m.spot(to); f.pos.copy(to).sub(new Vector3(0, 1, -2)); f.vel.copy(m.big.vel); f.rpm = f.controls.throttle = lever; if (full) { m.phase = 'follow'; f.controls.throttle = f.rpm = 0; }
    const z0 = m.missing.z; let far = 0;
    for (let t = 0; t < seconds && m.phase !== 'done' && m.phase !== 'lost'; t += 1 / 60) { f.controls.pitch = f.controls.roll = 0; f.update(1 / 60); m.update(1 / 60, f, () => {}); far = m.missing.z; }
    return { m, far, z0 };
  };
  it.each(Object.keys(PLANES) as PlaneId[])('%s: 40%% holds the place, idle drops back, the burner runs ahead', (id) => {
    const hold = beside(id, 0.4, 25); expect(['follow', 'done']).toContain(hold.m.phase);
    expect(beside(id, 0, 9).far).toBeLessThan(-6);
    expect(beside(id, 1, 4).far).toBeGreaterThan(5);
  });
  it.each(Object.keys(PLANES) as PlaneId[])('%s: with the tank full, idle takes the jet away', (id) => { expect(beside(id, 0, 20, true).m.phase).toBe('done'); });
});

describe('the silent airliner', () => {
  const at = (far: number) => {
    const f = new Flight(), m = new Meet(); f.spec = PLANES.f35.flight; m.start(f, 'escort'); m.phase = 'rock';
    m.spot(f.pos); f.pos.x -= far; f.vel.copy(m.big.vel);
    for (let t = 0; t < 8 && m.phase === 'rock'; t += 1 / 30) { f.quat.setFromAxisAngle(new Vector3(0, 0, 1), 0.6 * Math.sin(t * 3)); m.update(1 / 30, f, () => {}); }
    return m;
  };
  it('sees the wings rock from beside it only, and asks a pilot who strayed to come back', () => {
    expect(at(0).phase).toBe('follow');
    const lost = at(2500); expect(lost.phase).toBe('rock'); expect(lost.swings).toBe(0); expect(lost.hint(false)).toContain('qaytib');
  });
  it('says when to slow down, not before', () => {
    const f = new Flight(), m = new Meet(); f.spec = PLANES.f35.flight; m.start(f, 'escort'); m.time = 20; m.update(1 / 30, f, () => {});
    expect(m.hint(false)).toContain('saqlang');
    f.pos.copy(m.big.pos).z += 1000; f.vel.copy(m.big.vel).multiplyScalar(1.5); m.update(1 / 30, f, () => {}); expect(m.hint(false)).toContain('tushiring');
    f.controls.brake = true; f.vel.copy(m.big.vel); m.update(1 / 30, f, () => {}); expect(m.hint(false)).toContain("o'chiring");
  });
});

it('the big aircraft breathes in the air, gently enough to stay beside', () => {
  for (const [kind, least, most] of [['escort', 0.4, 2], ['refuel', 0.2, 1]] as const) {
    const f = new Flight(), m = new Meet(); m.start(f, kind); const y: number[] = [], rise: number[] = [];
    for (let t = 0; t < 60; t += 1 / 30) { m.update(1 / 30, f, () => {}); y.push(m.big.pos.y); rise.push(Math.abs(m.big.vel.y)); }
    const span = Math.max(...y) - Math.min(...y); expect(span, kind).toBeGreaterThan(least); expect(span, kind).toBeLessThan(most); expect(Math.max(...rise)).toBeLessThan(0.4);
  }
});
