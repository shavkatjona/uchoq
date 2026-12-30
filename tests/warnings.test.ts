import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { PLANES, type PlaneId } from '../src/planes';
import { Radio } from '../src/radio';
import { Flight, clamp, scoreLanding } from '../src/sim/flight';
import { Range } from '../src/sim/range';
import { Strike } from '../src/sim/strike';
import { RUNWAY, groundHeight, setGorge, setRelief } from '../src/sim/terrain-height';
import type { Mission } from '../src/ui/coach';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));
afterEach(() => setGorge(null));
const ALL = Object.keys(PLANES) as PlaneId[], DT = 1 / 60;
const make = (id: PlaneId) => { const f = new Flight(); f.spec = PLANES[id].flight; return f; };

/** Flies down to the runway line at `x`, with a gentle last moment, and brakes */
function land(f: Flight, x: number, fast = 1, each: (f: Flight, t: number) => void = () => {}, seconds = 120) {
  for (let t = 0; t < seconds && !f.crash && !(f.onGround && f.speed < 3); t += DT) {
    const c = f.controls, { bank } = f.attitude(), togo = f.pos.z - RUNWAY.aimZ;
    if (f.onGround) { c.throttle = c.pitch = c.roll = 0; c.brake = true; } else {
      const path = Math.max(togo, 0) * 0.0524 + 2, sink = f.pos.y < 14 ? -1.2 : clamp((path - f.pos.y) * 0.15, -3, 2) - f.speed * 0.0524;
      c.pitch = clamp((sink - f.vel.y) * 0.05 - f.rates.pitch * 2.5, -0.4, 0.6);
      c.roll = clamp((clamp((x - f.pos.x) * 0.01 - f.vel.x * 0.05, -0.3, 0.3) - bank) * 1.5, -1, 1);
      c.throttle = clamp(0.45 + (f.spec.approach.speed * fast - f.indicated) * 0.05, 0.05, 1);
    }
    each(f, t); f.update(DT);
  }
}

function listen(mission: Mission, f: Flight, id: PlaneId) {
  const radio = new Radio(), range = new Range(groundHeight), strike = new Strike();
  radio.start();
  return { radio, each: (_: Flight, t: number) => radio.update(DT, { flight: f, plane: PLANES[id], mission, elapsed: t, range, strike }) };
}

describe('warnings', () => {
  it('warns of high ground ahead early enough for a pull to clear it', () => {
    for (const id of ALL) {
      let met = 0;
      for (let k = 0; k < 12; k++) {
        const begin = () => {
          const f = make(id), course = k / 12 * Math.PI * 2;
          f.startInAir(300, 220, 0.7);
          f.pos.set(0, groundHeight(0, 0) + 300, 0); f.quat.setFromAxisAngle(new Vector3(0, 1, 0), -course);
          f.vel.set(Math.sin(course), 0, -Math.cos(course)).multiplyScalar(220);
          return f;
        };
        const f = begin(); let warned = -1, t = 0;
        for (; t < 150 && !f.crash; t += DT) { f.update(DT); if (f.pullUp && warned < 0) warned = t; }
        if (!f.crash) continue;
        met++;
        expect(warned).toBeGreaterThan(0);
        const g = begin();
        for (let s = 0; s < warned + 10 && !g.crash; s += DT) {
          if (s > warned + 0.7) { g.controls.pitch = g.attitude().pitch < 0.9 ? 1 : 0; g.controls.throttle = 1; }
          g.update(DT);
        }
        expect(g.crash).toBeNull();
      }
      expect(met).toBeGreaterThan(3);
    }
  }, 30_000);

  it('does not cry "too slow" in a hard turn at speed, but does when the jet is really slow', () => {
    for (const id of ALL) {
      const f = make(id); f.startInAir(1500, 165, 1);
      for (let t = 0; t < 8; t += DT) {
        f.controls.roll = clamp((1.3 - f.attitude().bank) * 2, -1, 1); f.controls.pitch = t > 1.5 ? 1 : 0; f.update(DT);
        if (f.load > 2.5) expect(f.stalling).toBe(false);
      }
      const g = make(id); g.startInAir(3000, 130, 0); let slow = 0;
      for (let t = 0; t < 40 && !slow; t += DT) { g.controls.pitch = clamp(-g.vel.y * 0.2, 0, 1); g.update(DT); if (g.stalling) slow = g.indicated; }
      expect(slow).toBeGreaterThan(g.spec.approach.speed * 0.7);
    }
  });

  it('stays quiet on a usual approach', () => {
    for (const id of ALL) {
      const f = make(id); f.startOnFinal(5000); let alarms = 0;
      land(f, 0, 1, () => { if (f.pullUp || f.stalling) alarms++; });
      expect(f.crash).toBeNull(); expect(alarms).toBe(0); expect(scoreLanding(f.touchdown!).fast).toBe(0);
    }
  });
});

describe('landing rules', () => {
  it('does not take grass for a runway, and takes points for too much speed', () => {
    for (const id of ALL) {
      const f = make(id); f.startOnFinal(5000); f.pos.x = 90;
      land(f, 90);
      expect(f.crash).toBe('grass');
    }
    const t = { sinkRate: 1, bank: 0, x: 0, z: RUNWAY.aimZ, speed: 80 };
    expect(scoreLanding({ ...t, fast: 1.05 }).total).toBeGreaterThan(scoreLanding({ ...t, fast: 1.3 }).total + 25);
  });
});

describe('tower', () => {
  it('clears nobody to land with the wheels up, and sends the jet round', () => {
    const f = make('f16'); f.startOnFinal(7000); f.controls.gearDown = false; f.gear = 0;
    const { radio, each } = listen('landing', f, 'f16');
    land(f, 0, 1, (g, t) => { each(g, t); });
    const said = radio.log.map((l) => l.id);
    expect(said).not.toContain('h_cleared'); expect(said).not.toContain('p_opening');
    expect(said).toContain('h_nowheels'); expect(said).toContain('h_waveoff');
  });

  it('talks to a jet that comes back after a take-off', () => {
    const f = make('f35'); f.startOnFinal(8500);
    const { radio, each } = listen('takeoff', f, 'f35');
    land(f, 0, 1, each);
    const said = radio.log.map((l) => l.id);
    for (const id of ['h_land', 'h_five', 'h_cleared', 'h_one'] as const) expect(said).toContain(id);
    expect(said).not.toContain('h_waveoff');
  });
});

describe('gorge mission', () => {
  it('leaves time to take hold of the stick at the start', () => {
    for (const id of ALL) {
      const f = make(id), s = new Strike(); s.start(f); let t = 0, warned = 0;
      for (; t < 40 && !f.crash; t += DT) { f.update(DT); s.update(DT, f, () => {}); if (f.pullUp && !warned) warned = t; }
      expect(t).toBeGreaterThan(12); expect(warned).toBeGreaterThan(0); expect(t - warned).toBeGreaterThan(1.5);
    }
  });
});
