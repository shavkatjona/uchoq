import type { Flight } from './flight';
import { clamp, D2R, turn } from '../maths';

const KT = 1.94384;
/** Holds a course, a height and a speed. Used by the A/P button and by the tests, which fly the whole way with it. */
export class Autopilot {
  hdg = 0; alt = 0; kt = 350; maxBank = 50; private iv = 0; private foot = 0;
  /** `gammaMax`: steepest climb or descent in degrees. */
  fly(f: Flight, dt: number, gammaMax = 12) {
    const s = f.s, dh = turn(f.heading, this.hdg), bank = clamp(dh * 1.6, -this.maxBank, this.maxBank) * D2R; f.c.roll = clamp((bank - f.bank) * 1.5 + f.w.z * .45, -1, 1);
    const g = clamp((this.alt - f.pos.y) * .035, -gammaMax, gammaMax); this.pitchTo(f, g); if (f.engines.some((e) => e.dead)) f.c.yaw = this.straight(f, dt); this.speed(f, dt, this.kt); void s;
  }
  /** The pedal that lets the jet fly straight with one engine gone. */
  straight(f: Flight, dt: number) { this.foot = clamp(this.foot + f.beta * 5 * dt, -1, 1); return clamp(this.foot + f.beta * 3, -1, 1); }
  pitchTo(f: Flight, g: number, k = .045) { f.c.pitch = clamp((g - f.gamma / D2R) * k - f.w.x * .25, -.45, .55); }
  speed(f: Flight, dt: number, kt: number, top = f.engines.some((e) => e.dead) ? 1 : .8) { const e = kt - f.cas * KT; this.iv = clamp(this.iv + e * .0012 * dt * 10, 0, top); f.c.throttle = clamp(this.iv + e * .012 - f.nx * .0, 0, e > 60 ? 1 : top); f.c.speedbrake = e < -35 ? 1 : 0; }
}
