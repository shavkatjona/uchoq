import { describe, expect, it } from 'vitest';
import { GEAR_LENGTH, Flight } from '../src/sim/flight';
import { beam } from '../src/jet/beam';

describe('beams on final', () => {
  const f = new Flight();
  const set = (up: number, side: number) => { f.startOnFinal(5000); f.pos.x = side; f.pos.y = GEAR_LENGTH + up; return beam(f, 0); };
  it('high and low, right and left', () => {
    expect(set(600, 0)!.high).toBe(1); expect(set(50, 0)!.high).toBe(-1);
    expect(Math.sign(set(250, 120)!.right)).toBe(-Math.sign(set(250, -120)!.right));
  });
  it('nothing with the wheels in', () => { set(250, 0); f.controls.gearDown = false; expect(beam(f, 0)).toBeNull(); });
});
