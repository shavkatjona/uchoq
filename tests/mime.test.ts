import { Euler, Quaternion } from 'three';
import { expect, it } from 'vitest';
import { PLANES } from '../src/planes';
import { Flight } from '../src/sim/flight';
import { Duel } from '../src/sim/duel';

/** The same dice every time */
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
/** A jet moved along a path: bank and nose over time */
function moved(at: (t: number) => [pitch: number, bank: number], load: number | null, seconds = 2) {
  const f = new Flight(), out: Record<'t' | 'ail' | 'tail' | 'load', number>[] = []; f.startInAir(3000, 240, 1); f.gear = 0;
  for (let t = 0; t < seconds; t += 1 / 60) { const [p, b] = at(t); f.mime(new Quaternion().setFromEuler(new Euler(p, 0, -b, 'YXZ')), load, 0.1, 240, 1 / 60); out.push({ t, ail: f.surfaces.aileron, tail: f.surfaces.elevator, load: f.load }); }
  return out;
}
it('works its ailerons while it rolls, the right way round, and rests them in a steady bank', () => {
  const s = moved((t) => [0, Math.min(t, 0.6) * 2], 1);
  expect(Math.max(...s.filter((x) => x.t < 0.6).map((x) => x.ail))).toBeGreaterThan(0.08);
  expect(Math.abs(s.at(-1)!.ail)).toBeLessThan(0.01);
  expect(Math.min(...moved((t) => [0, -Math.min(t, 0.6) * 2], 1).map((x) => x.ail))).toBeLessThan(-0.08);
});
it('carries the load of its turn, told or read from the path', () => {
  expect(moved(() => [0, 1.2], 6).at(-1)!.load).toBeCloseTo(6, 1);
  const level = moved(() => [0, 0], null).at(-1)!; expect(level.load).toBeCloseTo(1, 1);
  expect(moved((t) => [t * 0.1, 0], null).at(-1)!.load).toBeGreaterThan(3);
});
it('does not take a jet that appears elsewhere for a turn', () => {
  const s = moved((t) => t < 1 ? [0, 0] : [0, 3], 1); for (const x of s) expect(Math.abs(x.ail)).toBeLessThan(0.02);
});
it('keeps the surfaces of the jets in the air fight busy without shaking', () => {
  let most = 0, jerk = 0; const me = new Flight(); me.startInAir(3000, 240, 1);
  const d = new Duel(() => -1e5, dice(3)); me.spec = PLANES.f35.flight; d.start(me, PLANES.f35.gun);
  const f = new Flight(); f.startInAir(3000, 240, 1); f.gear = 0; let was = 0, steps = 0;
  const e = d.foes[0];
  for (let t = 0; t < 30; t += 1 / 60) { me.update(1 / 60); d.update(1 / 60, me, false, () => {}, () => {}); if (!e || e.life <= 0) break; f.mime(e.quat, e.load, e.tilt, e.vel.length(), 1 / 60); const a = f.surfaces.aileron; most = Math.max(most, Math.abs(a)); jerk += Math.abs(a - was); was = a; steps++; }
  expect(steps).toBeGreaterThan(300); expect(most).toBeGreaterThan(0.03); expect(jerk / steps).toBeLessThan(0.012);
});
