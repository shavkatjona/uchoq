import { Vector3 } from 'three';
import { clamp, GEAR_LENGTH, type Flight } from './flight';
import { groundHeight } from './terrain-height';

const G = 9.81;
/** Load of the recovery and how fast it comes: 5 g at 4 g a second (Lockheed Martin F-16 pilots, theaviationist.com, "F-16's automatic ground collision avoidance system") */
const PULL = 5, ONSET = 4;
/** Seconds left to the pilot when it takes over: 0.25 to 0.8 in the real one (airandspaceforces.com, "The Science of Avoidance") */
const SPARE = 0.4;
/** With more seconds than this to spare the ground is no longer in the way and the stick is given back */
const CLEAR = 1.6;

/**
 * Automatic ground collision avoidance, as the F-16 and the F-35 have it: when only an immediate recovery still clears the ground and the
 * pilot does nothing about it, the computer rolls the wings level and pulls. It works the stick and leaves the throttle alone. With the
 * wheels out it sleeps, and over the runway with the flaps out. The pilot may pull harder than it does.
 */
export class Guard {
  /** It has the stick */
  on = false;
  /** Seconds since it gave the stick back */
  since = 99;
  private load = 1;
  private readonly way = new Vector3(); private readonly lift = new Vector3(); private readonly side = new Vector3();
  reset() { this.on = false; this.since = 99; this.load = 1; }

  /** Radians to roll, right is more than 0, until the wing lifts straight away from the ground */
  private lean(f: Flight) {
    const n = this.way.copy(f.vel).normalize(); n.set(-n.x * n.y, 1 - n.y * n.y, -n.z * n.y);
    return n.length() < 0.05 ? 0 : Math.atan2(this.side.set(1, 0, 0).applyQuaternion(f.quat).dot(n), this.lift.set(0, 1, 0).applyQuaternion(f.quat).dot(n));
  }

  /** Flying low is the task: on a gentle path it then waits for the very last moment and passes closer over the ground */
  low = false;
  private bold = 0;

  /** Does the recovery still clear the ground if it begins after so many seconds? */
  private clears(f: Flight, wait: number, lean: number) {
    let V = f.vel.length();
    const jet = f.spec, dt = 0.1, course = Math.atan2(f.vel.x, -f.vel.z), sin = Math.sin(course), cos = Math.cos(course);
    // A stick held forward goes on taking load off until then.
    const V0 = V, push = f.controls.pitch < -0.05 ? f.controls.pitch * (1 - jet.minLoad) + 1 : null, rate = (jet.roll[0] + jet.roll[1] * clamp((0.61 * f.indicated ** 2 - 4000) / 8000, 0, 1)) * 0.95, room = Math.min(6 + 0.03 * f.heightAboveGround, f.heightAboveGround * 0.4) * (1 - 0.4 * this.bold);
    let { x, y, z } = f.pos, climb = Math.asin(clamp(f.vel.y / V, -1, 1)), load = f.load, left = Math.abs(lean);
    // What the engine gives now beyond the drag, and in a dive the weight, go on adding speed: the faster, the wider the way out.
    const gain = Math.max(f.force.dot(f.vel) / V / f.mass, 0);
    wait += Math.max(jet.answer[0] * Math.min(left * 2, 1), jet.answer[1]);
    for (let t = 0; t < 12; t += dt) {
      if (t < wait) { if (push !== null) load = Math.max(Math.min(load, push), load - 2 * ONSET * dt); } else {
        left = Math.max(0, left - rate * dt);
        load = left > 0.7 ? load + clamp(1 - load, -ONSET * dt, ONSET * dt) : Math.min(PULL, f.most * (V / V0) ** 2, load + ONSET * dt);
      }
      climb += (load * Math.cos(left) - Math.cos(climb)) * G / V * dt;
      V += (gain - 1.3 * Math.max(load - 1, 0) - Math.sin(climb) * G) * dt;
      const flat = Math.cos(climb) * V * dt; x += sin * flat; z -= cos * flat; y += Math.sin(climb) * V * dt;
      if (y - GEAR_LENGTH < groundHeight(x, z) + room) return false;
      if (climb > 0.6) return true;
    }
    return true;
  }

  /** After the hand has set the stick. True while the computer flies. */
  fly(f: Flight, dt: number) {
    const c = f.controls;
    if (!this.on) this.since += dt;
    // Flaps out, slow and sinking gently over the concrete: whoever does that means to land, if need be on the belly.
    const belly = f.flaps > 0.4 && f.heightAboveGround < 25 && f.vel.y > -5 && f.indicated < f.spec.approach.speed * 1.3 && f.onPavement();
    if (!f.spec.guard || f.onGround || c.gearDown || belly || f.crash || f.indicated < 75) { if (this.on) { this.on = false; this.since = 0; } return false; }
    const lean = this.lean(f);
    this.bold = this.low ? clamp(2 + f.vel.y / f.speed * 11.5, 0, 1) * clamp(2 - Math.abs(lean) * 1.3, 0, 1) : 0; // whole to 5 degrees down, none from 10 on
    if (!this.on) {
      if (this.clears(f, SPARE * (1 - 0.7 * this.bold) + dt, lean)) return false;
      this.on = true; this.load = f.load;
    } else if (f.vel.y > 0 && this.clears(f, CLEAR - this.bold, lean)) { this.on = false; this.since = 0; return false; }
    c.roll = clamp(lean * 3 - f.rates.roll * 0.35, -1, 1); c.yaw = 0;
    this.load = Math.abs(lean) > 0.7 ? this.load + clamp(1 - this.load, -ONSET * dt, ONSET * dt) : Math.min(PULL, this.load + ONSET * dt);
    const level = Math.cos(f.attitude().bank), ask = (this.load - level) / Math.max(this.load > level ? f.most - level : level - f.spec.minLoad, 1);
    c.pitch = clamp(Math.abs(lean) < 0.7 ? Math.max(ask + (this.load - f.load) * 0.05, c.pitch) : ask, -1, 1);
    return true;
  }
}
