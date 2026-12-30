import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Tape, createCameras, cut, find, hold, lengthOf, type Pose } from '../src/film';
import { PLANES } from '../src/planes';
import { Flight, KNOTS, clamp } from '../src/sim/flight';
import { RUNWAY, groundHeight } from '../src/sim/terrain-height';

const DT = 1 / 60;
/** Flies and writes down, as the game does. */
function shoot(f: Flight, tape: Tape, seconds: number, fly: (t: number) => void, from = 0) {
  let was = f.onGround, t = from;
  for (; t < from + seconds; t += DT) { fly(t); f.update(DT); tape.push(t, f); if (f.onGround && !was) tape.notes.push({ t, kind: 'touch', hard: f.touchdown?.sinkRate ?? 1 }); was = f.onGround; if (f.crash) break; }
  return t;
}
function landing(tape: Tape) {
  const f = new Flight(); f.spec = PLANES.f18.flight; f.startOnFinal();
  shoot(f, tape, 170, () => {
    const c = f.controls, { pitch, bank } = f.attitude();
    if (f.onGround) { c.throttle = 0; c.pitch = 0; c.roll = 0; c.brake = pitch < 0.02; return; }
    const togo = f.pos.z - RUNWAY.aimZ, h = f.heightAboveGround, sink = h < 14 ? -1.3 : -3.5 + clamp((togo * 0.0524 - h) * 0.12, -3, 3);
    c.pitch = clamp((clamp(0.09 + (sink - f.vel.y) * 0.03, -0.02, 0.2) - pitch) * 5, -1, 1);
    c.throttle = clamp(0.5 + (67 - f.speed) * 0.08, 0, 0.9);
    c.roll = clamp((clamp(-f.pos.x * 0.004 - f.vel.x * 0.04, -0.3, 0.3) - bank) * 1.5, -1, 1);
  });
  return f;
}

describe('the film of a flight', () => {
  it('gives back where the jet was between two notes', () => {
    const tape = new Tape(), f = new Flight(), g = new Flight(), p = new Vector3(); f.startInAir(1000, 220, 0.8);
    const real: [number, Vector3][] = [];
    shoot(f, tape, 6, (t) => { f.controls.roll = t < 1 ? 1 : 0; f.controls.pitch = 0.6; real.push([t - DT, f.pos.clone()]); });
    for (const [t, at] of real.slice(30, 300)) expect(tape.at(t, p).distanceTo(at)).toBeLessThan(0.05);
    tape.put(2.5, g); expect(g.quat.length()).toBeCloseTo(1, 5); expect(g.speed).toBeGreaterThan(100);
  });

  it('gives the jet back unharmed', () => {
    const f = new Flight(), tape = new Tape(); f.startInAir(1000, 220, 0.8); shoot(f, tape, 3, () => { f.controls.pitch = 0.3; });
    const at = f.pos.clone(), q = f.quat.clone(), back = hold(f);
    tape.put(0.5, f); expect(f.pos.distanceTo(at)).toBeGreaterThan(100);
    back(); expect(f.pos.equals(at)).toBe(true); expect(f.quat.angleTo(q)).toBeLessThan(1e-6);
  });

  it('shows a landing with the touchdown slowed down, from cameras that stand clear of ground and jet', () => {
    const tape = new Tape(), f = landing(tape), shots = cut(tape);
    expect(f.crash).toBeNull();
    const touch = tape.notes.find((n) => n.kind === 'touch')!;
    expect(shots.some((s) => s.rate < 1 && s.from < touch.t && s.to > touch.t)).toBe(true);
    expect(lengthOf(shots)).toBeGreaterThan(25); expect(lengthOf(shots)).toBeLessThan(60);
    for (let i = 1; i < shots.length; i++) expect(shots[i].from).toBeGreaterThanOrEqual(shots[i - 1].to - 1e-6);
    const cameras = createCameras(tape), out: Pose = { pos: new Vector3(), look: new Vector3(), up: new Vector3(), fov: 0 }, g = new Flight();
    for (const aspect of [16 / 9, 9 / 16]) for (let at = 0; at < lengthOf(shots); at += 0.25) {
      const { shot, t } = find(shots, at); tape.put(t, g); cameras(shots, shot, t, aspect, g, out);
      expect(Number.isFinite(out.pos.x + out.look.y + out.fov)).toBe(true);
      expect(out.pos.y).toBeGreaterThan(groundHeight(out.pos.x, out.pos.z) + 0.4);
      expect(out.pos.distanceTo(g.pos)).toBeGreaterThan(9);
    }
  });

  it('picks the lift-off and the hardest turn of a flight without a landing', () => {
    const tape = new Tape(), f = new Flight(); f.startOnRunway(); f.controls.throttle = 1;
    let up = 0;
    shoot(f, tape, 90, (t) => {
      const { pitch, bank } = f.attitude(); if (!f.onGround && !up) up = t;
      f.controls.pitch = f.indicated * KNOTS > 140 ? clamp((0.15 - pitch) * 3, -1, 1) : 0; f.controls.roll = clamp(-bank * 2, -1, 1);
      if (t > 50 && t < 56) { f.controls.pitch = 1; f.controls.throttle = 0.8; }
    });
    const shots = cut(tape);
    expect(shots.some((s) => s.from < up && s.to > up)).toBe(true);
    expect(shots.some((s) => s.from < 55 && s.to > 52)).toBe(true);
  });
});
