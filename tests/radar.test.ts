import { expect, test } from 'vitest';
import { Vector3 } from 'three';
import { echo } from '../src/ui/radar';
import { Flight } from '../src/sim/flight';

test('the radar shows what flies ahead, and nothing behind or too far', () => {
  const f = new Flight(); f.startInAir(1500, 200, 0.8);
  const ahead = f.vel.clone().setY(0).normalize(), right = new Vector3(-ahead.z, 0, ahead.x), at = (far: number, side: number) => f.pos.clone().addScaledVector(ahead, far).addScaledVector(right, side);
  const e = echo(at(5000, 0), f, 10_000)!; expect(e[0]).toBeCloseTo(0, 1); expect(e[1]).toBeCloseTo(0.5, 1);
  expect(echo(at(3000, 2000), f, 10_000)![0]).toBeGreaterThan(0.2);
  expect(echo(at(-5000, 0), f, 10_000)).toBeNull(); expect(echo(at(12_000, 0), f, 10_000)).toBeNull();
});
