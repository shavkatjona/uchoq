import type { Line } from '../radio';
import { GEAR_LENGTH, clamp, type Flight } from './flight';
import { RUNWAY } from './terrain-height';

/** Rounding out begins at this height over the runway, in metres. The voice says so a moment earlier. */
export const ROUND = 10;
/** Rounding out carries the jet this much farther than the circle on the glass pointed, in metres, at 80 m/s */
const FLOAT = 150;

/** Where the jet's circle, or another sign on the glass, is spoken of */
export const SHOWN: Partial<Record<Line, string>> = { u_path: 'path', u_aim: 'path', u_centre: 'centre', u_speed: 'bracket', u_slope: 'slope' };

/**
 * The instructor: lands the jet with the same stick and lever as the player has, and nothing else.
 * Small movements, like those the voice describes, so that they can be copied.
 */
export class Teacher {
  /** What is being asked of stick and lever, before the hand has carried it out */
  private power = 0;
  private lift = 0;

  /** Far enough out for all that has to be said on the way in */
  begin(f: Flight) { f.startOnFinal(Math.max(7000, f.spec.approach.speed * 95)); this.power = f.controls.throttle; this.lift = 0; }

  fly(dt: number, f: Flight) {
    const c = f.controls, { pitch, bank } = f.attitude(), hand = 1 - Math.exp(-dt * 9);
    const push = (to: { pitch: number; roll: number; throttle: number }) => {
      c.pitch += (clamp(to.pitch, -1, 1) - c.pitch) * hand; c.roll += (clamp(to.roll, -1, 1) - c.roll) * hand;
      c.throttle = clamp(c.throttle + clamp(to.throttle - c.throttle, -dt * 0.45, dt * 0.45), 0, 0.95); c.yaw = 0;
    };
    if (f.onGround) {
      // The nose comes down by itself, then the brakes.
      push({ pitch: 0, roll: 0, throttle: 0 });
      c.yaw = clamp((f.pos.x * 0.004 + f.vel.x * 0.03), -0.3, 0.3);
      c.brake = pitch < 0.03 && f.speed < f.spec.approach.speed * 0.93;
      return;
    }
    const { speed, angle } = f.spec.approach, h = f.heightAboveGround, slow = speed - f.indicated + (f.alpha - angle) * speed * 0.4, pace = Math.max(-f.vel.z, 30);
    // A straight line down to a point short of the thick white bars, then ever flatter towards the runway.
    const togo = f.pos.z - RUNWAY.aimZ - FLOAT * (speed / 80) ** 2 * clamp(1.6 - (f.pos.z - RUNWAY.aimZ) / 2500, 0, 1), line = togo * 0.0524 + GEAR_LENGTH;
    const glide = -pace * 0.0524 + clamp((line - f.pos.y) * 0.09, -1.5, 1.5), sink = h < ROUND ? Math.max(glide, -(0.6 + h * 0.36)) : glide;
    // The wing needs a larger angle as the speed runs out over the runway. What is still missing is added little by little.
    const low = h < ROUND, miss = sink - f.vel.y, need = angle * clamp(speed / f.indicated, 0.9, 1.15) ** 2;
    this.lift = clamp(this.lift + miss * dt * (low ? 0.022 : 0.004), -0.06, 0.08);
    const want = clamp(need + sink / pace + this.lift + miss * (low ? 0.035 : 0.014), -0.06, Math.min(angle + 0.09, f.spec.tail - 0.03));
    this.power = clamp(this.power + slow * dt * 0.006, 0.1, 0.8);
    push({
      pitch: (want - pitch) * 5,
      roll: (clamp(-f.pos.x * 0.0035 - f.vel.x * 0.045, -0.22, 0.22) * clamp(h / 12, 0.25, 1) - bank) * 1.5,
      throttle: h < ROUND * 0.4 ? 0.1 : this.power + slow * 0.03,
    });
  }
}
