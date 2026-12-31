import { FEET, KNOTS, type Flight } from '../sim/flight';

/** How often the figures on the glass change, in seconds: any faster and nobody could read them. By judgement. */
const HOLD = 0.14;
/** Seconds a hand takes to follow its value. Air pressure has to go through pipes, a turbine's gauge is electric. By judgement. */
const LAG = { kt: 0.22, ft: 0.3, fpm: 0.8, rpm: 0.12 };
/** The most load of the flight is written on the glass from here on */
export const PEAK_FROM = 4;

/** What the instruments show, which is not quite what the jet does: hands swing after their value, figures stand still long enough to be read. */
export class Readings {
  /** Hands of the round gauges */
  kt = 0; ft = 0; fpm = 0; rpm = 0;
  /** Figures on the glass: load, angle of attack in radians, Mach, metres a second over the ground and upwards, height over the ground in metres */
  load = 1; alpha = 0; mach = 0; ground = 0; climb = 0; above = 0; speed = 0; height = 0;
  /** The most load since the start of the flight */
  peak = 1;
  /** Seconds since the screens got current */
  awake = 1e3;
  private left = 0;

  /** A new flight: everything stands at once where it belongs. */
  reset(f: Flight) { this.peak = 1; this.awake = f.power > 0 ? 1e3 : 0; this.settle(f); }

  update(dt: number, f: Flight) {
    if (dt <= 0) return;
    this.awake = f.power > 0 ? this.awake + dt : 0;
    if (!f.onGround) this.peak = Math.max(this.peak, f.load);
    const now = { kt: f.indicated * KNOTS, ft: f.altitude * FEET, fpm: f.vel.y * FEET * 60, rpm: f.turns() };
    if (this.check(f)) return;
    for (const k of ['kt', 'ft', 'fpm', 'rpm'] as const) this[k] += (now[k] - this[k]) * (1 - Math.exp(-dt / LAG[k]));
    if ((this.left -= dt) <= 0) { this.left = Math.max(this.left + HOLD, 0); this.write(f); }
  }

  /** A jet that was put somewhere else shows its new values at once, also while time stands still. */
  check(f: Flight) {
    const moved = Math.abs(f.altitude * FEET - this.ft) > 3000 || Math.abs(f.indicated * KNOTS - this.kt) > 150;
    if (moved) this.settle(f);
    return moved;
  }

  private settle(f: Flight) {
    this.kt = f.indicated * KNOTS; this.ft = f.altitude * FEET; this.fpm = f.vel.y * FEET * 60; this.rpm = f.turns(); this.left = HOLD; this.write(f);
  }

  private write(f: Flight) {
    this.load = f.load; this.alpha = f.alpha; this.mach = f.mach; this.ground = Math.hypot(f.vel.x, f.vel.z); this.climb = f.vel.y; this.above = f.heightAboveGround;
    this.speed = f.indicated; this.height = f.altitude;
  }
}

/** Those of the jet that is flown */
export const readings = new Readings();
