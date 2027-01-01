import { readFileSync, writeFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PLANES, type PlaneId } from '../src/planes';
import { Radio } from '../src/radio';
import { MILES, Route, STOP, WAY, along, bendAhead, blocked, paved } from '../src/sim/field';
import { Flight, clamp } from '../src/sim/flight';
import { Range } from '../src/sim/range';
import { Strike } from '../src/sim/strike';
import { groundHeight, setRelief } from '../src/sim/terrain-height';
import { hint } from '../src/ui/coach';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));

/** Starts the engine and follows the lamps, as a careful player would */
function taxi(id: PlaneId) {
  const f = new Flight(), way = new Route(), plane = PLANES[id], said: string[] = [], radio = new Radio();
  f.spec = plane.flight; f.startParked(); way.start(true); radio.start();
  let t = 0, worst = 0, fastest = 0, warm = 0;
  for (; t < 300 && way.active && !f.crash; t += 1 / 30) {
    const c = f.controls;
    if (t > 6) f.ignite();
    if (f.running) {
      if (!warm) warm = t;
      const bend = bendAhead(way.at), want = bend && bend.far < 45 ? 6 : 12;
      c.brake = f.speed > want + 1.5; c.throttle = f.speed < want ? 0.25 : 0;
      const [x, z] = along(way.at + 4 + f.speed), turn = Math.atan2(x - f.pos.x, -(z - f.pos.z)) - f.attitude().heading;
      c.roll = clamp(Math.atan2(Math.sin(turn), Math.cos(turn)) * 2.5, -1, 1);
    }
    f.update(1 / 30); way.update(f.pos, f.onGround, f.attitude().heading, f.speed);
    worst = Math.max(worst, Math.abs(way.off)); fastest = Math.max(fastest, f.speed);
    const words = hint(f, plane, 'takeoff', t, true, way);
    if (said[said.length - 1] !== words) said.push(words);
    radio.update(1 / 30, { flight: f, plane, mission: 'takeoff', elapsed: t, range: new Range(groundHeight), strike: new Strike(), way });
  }
  if (process.env.TALK) writeFileSync(`${process.env.TALK}/taxi-${id}.txt`, JSON.stringify([id, t, f.crash, worst, fastest, warm, said.slice(0, 60), radio.log], null, 1));
  return { f, t, worst, warm, radio: radio.log.map((l) => l.id) };
}

describe('from the shelter to the runway', () => {
  it.each(['f16', 'f35', 'f18', 'f22'] as PlaneId[])('%s: one who turns late is told to, and gets power only when the runway is ahead', (id) => {
    for (const late of [30, 12, 0]) {
      const f = new Flight(), way = new Route(), plane = PLANES[id]; f.spec = plane.flight; f.startOnRunway(); f.update(1 / 30); const c = f.controls;
      // Rolling across the runway from the taxiway, with the nose at a right angle to it
      f.pos.set(late, f.pos.y, 1303); f.quat.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2 - 0.1); f.vel.set(-6, 0, -0.6); c.brake = false; way.start(true); way.at = MILES[MILES.length - 2] - 3;
      const heard: string[] = []; let t = 0;
      for (; t < 90 && way.active; t += 1 / 30) {
        way.update(f.pos, f.onGround, f.attitude().heading, f.speed); const words = hint(f, plane, 'takeoff', t, true, way); if (heard[heard.length - 1] !== words) heard.push(words);
        c.throttle = f.speed < 5 ? 0.25 : 0; c.roll = /^Turn right/.test(words) ? 1 : /^Turn left/.test(words) ? -1 : 0; f.update(1 / 30);
      }
      const say = `${late}: ${t.toFixed(0)} s, x ${f.pos.x.toFixed(1)}, ${heard.join(' | ')}`;
      expect(way.active, say).toBe(false); expect(heard[0], say).toMatch(/^Turn right/); expect(heard.some((h, i) => i < heard.length - 1 && /Push the throttle/.test(h)), say).toBe(false);
      c.roll = 0; c.throttle = 1; for (let i = 0; i < 180; i++) f.update(1 / 30);
      expect(Math.abs(f.pos.x), say).toBeLessThan(20); if (process.env.TALK) console.log(id, say, f.pos.x.toFixed(1));
    }
  });


  it('leads over paving all the way, past every building', () => {
    for (let m = 0; m < MILES[MILES.length - 1]; m += 5) { const [x, z] = along(m); expect(paved(x, z, 0), `${m}: ${x} ${z}`).toBe(true); expect(blocked(x, z, 6)).toBe(false); }
    expect(along(STOP)[0]).toBeCloseTo(69, 0); expect(WAY[WAY.length - 1][0]).toBe(0);
  });

  it.each(['f16', 'f35', 'f18', 'f22'] as PlaneId[])('%s starts, rolls and lines up', (id) => {
    const { f, t, worst, warm, radio } = taxi(id);
    expect(f.crash).toBeNull(); expect(t).toBeLessThan(170); expect(worst).toBeLessThan(6);
    expect(warm).toBeGreaterThan(15); expect(warm).toBeLessThan(27);
    expect(Math.abs(f.pos.x)).toBeLessThan(6);
    expect(radio.filter((l) => l !== 'h_easy' && l !== 'p_ok3')).toEqual(['p_start', 'h_start', 'p_taxi', 'h_taxi', 'p_go', 'p_short', 'h_lineup', 'p_clear']);
  }, 60_000);

  it('stays where it is until the engine runs, and stops at a wall', () => {
    const f = new Flight(); f.startParked(); f.controls.brake = false; f.controls.throttle = 1;
    for (let i = 0; i < 300; i++) f.update(1 / 30);
    expect(f.speed).toBeLessThan(0.1); expect(f.turns()).toBe(0); expect(f.fuel).toBe(f.spec.startFuel);
    f.controls.throttle = 0; f.ignite(); for (let i = 0; i < 420; i++) f.update(1 / 30);
    expect(f.running).toBe(true); expect(f.power).toBe(1); expect(Math.round(f.turns())).toBe(60);
    f.controls.throttle = 0.4; for (let i = 0; i < 900 && !f.crash; i++) f.update(1 / 30);
    expect(f.crash).toBe('building');
  });
});
