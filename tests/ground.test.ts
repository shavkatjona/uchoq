import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLANES, type PlaneId } from '../src/planes';
import { clamp, Flight, KNOTS } from '../src/sim/flight';
import { CROSS } from '../src/sim/trial';
import { RUNWAY, setRelief } from '../src/sim/terrain-height';
import { hint } from '../src/ui/coach';

setRelief(JSON.parse(readFileSync('public/terrain.json', 'utf8')));
const dt = 1 / 120;

/** Full stop on the brakes, then the stick held half or right back from the speed at which the nose is raised */
const go = (id: PlaneId, power: number, stick: number) => {
  const f = new Flight(); f.spec = PLANES[id].flight; f.startOnRunway(); const c = f.controls;
  c.brake = true; c.throttle = power; for (let i = 0; i < 600; i++) f.update(dt); c.brake = false; const from = f.pos.z;
  for (let t = 0; t < 60 && f.onGround; t += dt) { c.pitch = f.indicated * KNOTS > PLANES[id].rotate ? stick : 0; f.update(dt); }
  return { f, speed: f.indicated * KNOTS, run: from - f.pos.z };
};

describe('lifting off', () => {
  // F-16: 70 kt and 3 for every 1000 lb is the pilots' rule of thumb: 150 kt at the weight the game starts with.
  it('F-16 leaves the ground at the speed its weight asks for', () => { const { f, speed } = go('f16', 0.8, 0.5); expect(Math.abs(speed - (70 + 3 * f.mass * 2.2046 / 1000))).toBeLessThan(6); });
  // Flight International: nose up at 120 kt, off at about 125, in a jet a little heavier than this one
  it('F/A-18E leaves it soon after the nose is raised', () => { expect(go('f18', 0.8, 1).speed).toBeLessThan(132); expect(go('f18', 1, 1).speed).toBeLessThan(141); });
});

describe('after touchdown', () => {
  // Flight International: 121 kt, 8 kt of wind from ahead, brakes at 100 kt, stopped within 610 m
  it('F/A-18E stops as short as the real one, nearly', () => {
    const f = new Flight(); f.spec = PLANES.f18.flight; f.setWind(4, 0); f.startOnFinal(300); f.fuel = 1090; f.pos.set(0, 5, f.pos.z); f.vel.y = -1; let from = 0;
    f.controls.throttle = 0.05;
    for (let t = 0; t < 60 && !f.crash && !(f.touchdown && f.speed < 2); t += dt) { if (f.touchdown && !from) from = f.pos.z; f.controls.brake = !!from && f.indicated * KNOTS < 100; f.update(dt); }
    expect(f.crash).toBe(null); expect(from - f.pos.z).toBeLessThan(680);
  });
  it('rain makes the stop longer, on the pedals the jet stays on the runway in a side wind', () => {
    const stop = (id: PlaneId, wet: boolean) => {
      const f = new Flight(); f.spec = PLANES[id].flight; f.wet = wet; f.setWind(CROSS.speed, CROSS.from); f.startOnFinal(300); f.pos.set(0, 5, f.pos.z); f.vel.y = -1; let from = 0, aside = 0;
      for (let t = 0; t < 90 && !f.crash && !(f.touchdown && f.speed < 2); t += dt) {
        const c = f.controls; c.throttle = 0.05;
        if (f.touchdown) { from ||= f.pos.z; c.brake = true; c.yaw = clamp(-f.pos.x * 0.004 - f.vel.x * 0.04, -0.4, 0.4); aside = Math.max(aside, Math.abs(f.pos.x)); }
        f.update(dt);
      }
      expect(f.crash).toBe(null); expect(aside).toBeLessThan(RUNWAY.halfWidth - 5); return from - f.pos.z;
    };
    for (const id of ['f16', 'f35', 'f18', 'f22'] as PlaneId[]) { const dry = stop(id, false), wet = stop(id, true); expect(wet / dry).toBeGreaterThan(1.35); expect(wet / dry).toBeLessThan(2.3); }
  });
  it('the tail scrapes when the nose is pulled too high too soon, and not when it is raised in time', () => {
    const lift = (id: PlaneId, early: number) => {
      const f = new Flight(); f.spec = PLANES[id].flight; f.startOnRunway(); f.controls.throttle = 1; let hit = false;
      for (let t = 0; t < 60 && f.onGround && !f.crash; t += dt) { f.controls.pitch = f.indicated * KNOTS > PLANES[id].rotate - early ? 1 : 0; f.update(dt); hit ||= f.scraping; }
      expect(f.crash).toBe(null); return hit;
    };
    for (const id of ['f16', 'f35', 'f18', 'f22'] as PlaneId[]) expect(lift(id, 0)).toBe(false);
    expect(lift('f16', 45)).toBe(true);
  });
  it('after landing the nose held too high costs a scraped tail, held at ten degrees it does not', () => {
    const roll = (nose: number) => {
      const f = new Flight(); f.spec = PLANES.f18.flight; f.startOnFinal(300); f.pos.set(0, 5, f.pos.z); f.vel.y = -1; f.controls.throttle = 0;
      for (let t = 0; t < 25 && !f.crash && !(f.touchdown && f.indicated * KNOTS < 70); t += dt) { f.controls.pitch = f.touchdown ? (nose > 1 ? 1 : clamp((nose - f.attitude().pitch) * 8, 0.16, 1)) : 0; f.update(dt); }
      expect(f.crash).toBe(null); return f.touchdown!.tail;
    };
    expect(roll(0.17)).toBe(false); expect(roll(2)).toBe(true);
  });
  it('on the grass a jet ploughs on and comes to rest upright', () => {
    const f = new Flight(); f.spec = PLANES.f35.flight; f.startOnFinal(300); f.pos.set(60, 4, f.pos.z); f.vel.y = -2;
    for (let t = 0; t < 10 && !f.crash; t += dt) f.update(dt);
    expect(f.crash).toBe('grass'); const at = f.pos.clone(); let t = 0; for (; t < 40 && f.skate(1 / 60) > 0; t += 1 / 60);
    expect(f.pos.distanceTo(at)).toBeGreaterThan(200); expect(t).toBeLessThan(20); expect(Math.abs(f.attitude().bank)).toBeLessThan(0.1); expect(Math.abs(f.attitude().pitch)).toBeLessThan(0.1);
  });
});

it('the coach speaks up when a gust makes the jet sink close to the ground', () => {
  const f = new Flight(); f.spec = PLANES.f35.flight; f.startOnFinal(900); f.controls.flaps = 1; f.controls.gearDown = true;
  for (let i = 0; i < 5; i++) f.update(1 / 60);
  f.vel.y = -6.5; expect(hint(f, PLANES.f35, 'landing', 30)).toMatch(/Tez pasayapsiz/); f.vel.y = -4; expect(hint(f, PLANES.f35, 'landing', 30)).not.toMatch(/Tez pasayapsiz/);
});

it('the coach never takes power away from a jet that falls because it is slow', () => {
  const f = new Flight(); f.spec = PLANES.f35.flight; f.startOnFinal(300); f.controls.flaps = 1; f.controls.gearDown = true; f.update(1 / 60);
  f.pos.x = 0; f.pos.y = 12; f.indicated = 107 / KNOTS; f.vel.y = -7; expect(hint(f, PLANES.f35, 'landing', 30)).toMatch(/throttle up/); f.vel.y = -2; f.pos.y = 8; expect(hint(f, PLANES.f35, 'landing', 30)).toMatch(/throttle back/);
});

it('the coach stands by a pilot who goes around', () => {
  const f = new Flight(); f.spec = PLANES.f35.flight; f.startOnFinal(900); f.controls.throttle = 1; f.update(1 / 60);
  f.vel.y = 5; f.pos.y = 90; f.indicated = 175 / KNOTS; expect(hint(f, PLANES.f35, 'landing', 30)).toMatch(/Going around/);
  // Low, slow and still sinking on full power: not a word about taking it away
  f.vel.y = -2.5; f.pos.y = 9; f.indicated = 108 / KNOTS; expect(hint(f, PLANES.f35, 'landing', 30)).toMatch(/keep the power/);
});

it('the coach does not praise a way that ends beside the runway', () => {
  const f = new Flight(); f.spec = PLANES.f16.flight; f.startOnFinal(900); f.pos.x = 30;
  for (let i = 0; i < 5; i++) f.update(1 / 60);
  expect(hint(f, PLANES.f16, 'landing', 30)).toMatch(/chapga/); f.pos.x = -30; expect(hint(f, PLANES.f16, 'landing', 30)).toMatch(/o'ngga/);
  expect(RUNWAY.halfWidth).toBeLessThan(30);
});

it('the coach counts the runway that is left', () => {
  const f = new Flight(); f.spec = PLANES.f35.flight; f.startOnFinal(300); f.controls.throttle = 0.1; f.controls.flaps = 1; f.controls.gearDown = true; f.update(1 / 60);
  // Floating: early it may still settle, late it has to go around, and on a wet runway sooner
  f.vel.set(0, -0.5, -62); f.pos.set(0, 6, 700); expect(hint(f, PLANES.f35, 'landing', 30)).toMatch(/Settle down/);
  f.pos.y = 30; expect(hint(f, PLANES.f35, 'landing', 30)).toMatch(/Come down gently/); f.pos.y = 6;
  f.pos.z = -700; expect(hint(f, PLANES.f35, 'landing', 30)).toMatch(/Not enough runway/);
  f.pos.z = -300; expect(hint(f, PLANES.f35, 'landing', 30)).toMatch(/Settle down/); f.wet = true; expect(hint(f, PLANES.f35, 'landing', 30)).toMatch(/Not enough runway/);
});

it('at flying speed the coach says rotate, also beside the centerline', () => {
  const f = new Flight(); f.spec = PLANES.f16.flight; f.startOnRunway(); f.controls.throttle = 1; f.controls.brake = false; f.update(1 / 60); f.pos.x = 12;
  f.vel.set(0, 0, -50); f.update(1 / 60); expect(hint(f, PLANES.f16, 'takeoff', 30)).toMatch(/Off the centerline/);
  f.vel.set(0, 0, -80); f.update(1 / 60); expect(hint(f, PLANES.f16, 'takeoff', 30)).toMatch(/^Rotate/);
});

it.each(['f16', 'f35', 'f18', 'f22'] as const)('%s: one who does what the words say takes off with the nose at a sane angle', (id) => {
  const f = new Flight(), plane = PLANES[id], heard: string[] = []; f.spec = plane.flight; f.startOnRunway(); const c = f.controls; c.throttle = 1; c.brake = false; let steep = 0, t = 0;
  for (; t < 60 && f.heightAboveGround < 40; t += 1 / 60) {
    const h = hint(f, plane, 'takeoff', t); if (heard[heard.length - 1] !== h) heard.push(h);
    c.pitch = h.startsWith('Rotate') ? 0.6 : h.startsWith('Hold the nose') ? 0.2 : f.onGround ? 0 : 0; f.update(1 / 60); steep = Math.max(steep, f.attitude().pitch);
  }
  const say = `${id} ${t.toFixed(0)} s, ${(steep * 57.3).toFixed(0)} deg: ${heard.join(' | ')}`;
  expect(f.crash, say).toBeFalsy(); expect(f.heightAboveGround, say).toBeGreaterThan(39); expect(steep * 57.3, say).toBeLessThan(22);
});

it('a skip after touchdown does not change the words', () => {
  const f = new Flight(); f.spec = PLANES.f35.flight; f.startOnFinal(300); f.controls.throttle = 0; f.controls.flaps = 1; f.controls.gearDown = true; f.update(1 / 60);
  f.vel.set(0, 0.2, -60); f.pos.set(0, 3, 700); f.onGround = false; f.airTime = 0.4; f.touchdown = { sinkRate: 1 } as NonNullable<typeof f.touchdown>;
  expect(hint(f, PLANES.f35, 'landing', 30)).toMatch(/Tap Brake/);
  f.airTime = 1.5; const late = hint(f, PLANES.f35, 'landing', 30); expect(late).toMatch(/settle/i); expect(late).not.toMatch(/throttle/);
});

it('without an engine the coach asks for no power', () => {
  const f = new Flight(); f.spec = PLANES.f16.flight; f.startGliding(); f.controls.gearDown = true; f.controls.throttle = 0.4;
  f.vel.set(0, -0.5, -70); f.pos.set(0, 6, 700); const early = hint(f, PLANES.f16, 'landing', 30); expect(early).toMatch(/Settle down gently: hold/);
  f.pos.z = -700; expect(hint(f, PLANES.f16, 'landing', 30)).toMatch(/Put it down now/);
});

it('the F-16 is slowed by its wing first', () => {
  const f = new Flight(); f.spec = PLANES.f16.flight; f.startOnFinal(300); const c = f.controls; c.throttle = 0.3; const heard = new Set<string>();
  for (let t = 0; t < 60 && !f.crash && !(f.touchdown && f.speed < 30); t += 1 / 60) {
    if (!f.touchdown) { c.pitch = Math.max(-1, Math.min(1, (f.heightAboveGround < 12 ? -1 - f.vel.y : (-3.5 - f.vel.y) * 0.6) * 0.35)); if (f.heightAboveGround < 8) c.throttle = 0; }
    else { const h = hint(f, PLANES.f16, 'landing', 30); heard.add(h.slice(0, 20)); c.pitch = f.indicated * KNOTS > 90 ? 0.5 : 0; if (h.startsWith('Tap Brake')) c.brake = true; }
    f.update(1 / 60);
  }
  expect(f.crash).toBeFalsy(); expect([...heard].join('|')).toMatch(/Hold the nose up.*Let the nose down.*Tap Brake/);
});
