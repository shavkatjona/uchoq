import { GEAR_LENGTH, clamp, type Flight } from '../sim/flight';
import { inbound } from '../sim/terrain-height';

/** Lined up to land with the wheels out: how far the jet is off the beams, -1 to 1. `high` above the glide path, `right` of the centre line; null when there is nothing to follow. */
export function beam(f: Flight, heading: number): { high: number; right: number } | null {
  const { togo, side, dir, lined } = inbound(f.pos, f.vel, heading), coming = dir > 0 ? Math.abs(side) < togo * 0.5 && Math.cos(heading) > 0.5 : lined;
  if (!(togo > 300 && togo < 16_000 && coming && !f.onGround && f.controls.gearDown)) return null;
  const deg = 180 / Math.PI;
  return { high: clamp((Math.atan2(f.pos.y - GEAR_LENGTH, togo) * deg - 3) / 1.2, -1, 1), right: clamp(Math.atan2(side, togo + 1500) * deg / 2.5, -1, 1) };
}
