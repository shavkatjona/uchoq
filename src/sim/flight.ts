import { Euler, Quaternion, Vector3 } from 'three';
import { RUNWAY, groundHeight } from './terrain-height';

/**
 * Flight model of a light single-engine jet, in SI units.
 * Body axes: +x right wing, +y up, -z nose. World: +y up, heading 0 is -z.
 *
 * Forces (lift, drag, thrust, side force, wheels) are integrated for real. Rotation is
 * rate-commanded, like a fly-by-wire jet: the stick asks for a rate, and the air speed
 * decides how much of it the jet can deliver.
 */
const G = 9.81;
const DRY_MASS = 9200;
const WING_AREA = 28;
const DRY_THRUST = 76_000;
const AB_THRUST = 125_000;
const AB_GATE = 0.92;
const GEAR_LENGTH = 2.0;
const STALL_ALPHA = 0.33;
const STEP = 1 / 120;

export const KNOTS = 1.94384;
export const FEET = 3.28084;

export interface Controls {
  /** -1 nose down .. 1 nose up */
  pitch: number;
  /** -1 left .. 1 right */
  roll: number;
  throttle: number;
  gearDown: boolean;
  /** 0, 0.5 or 1 */
  flaps: number;
  /** Wheel brakes on the ground, air brake in the air. */
  brake: boolean;
}

export interface Touchdown {
  sinkRate: number;
  bank: number;
  speed: number;
  x: number;
  z: number;
}

export type CrashReason = 'terrain' | 'hard' | 'gear' | 'bank' | 'nose' | 'offRunway';

export class Flight {
  pos = new Vector3();
  vel = new Vector3();
  quat = new Quaternion();
  /** pitch up, yaw right, roll right (rad/s) */
  rates = { pitch: 0, yaw: 0, roll: 0 };

  controls: Controls = { pitch: 0, roll: 0, throttle: 0, gearDown: true, flaps: 0, brake: false };
  gear = 1;
  flaps = 0;
  airbrake = 0;
  rpm = 0;
  fuel = 3000;

  alpha = 0;
  beta = 0;
  load = 1;
  mach = 0;
  onGround = false;
  airTime = 0;
  crash: CrashReason | null = null;
  touchdown: Touchdown | null = null;

  private rest = 0;
  private readonly fwd = new Vector3();
  private readonly up = new Vector3();
  private readonly right = new Vector3();
  private readonly euler = new Euler();
  private readonly inv = new Quaternion();
  private readonly dq = new Quaternion();
  private readonly vb = new Vector3();
  private readonly dir = new Vector3();
  private readonly force = new Vector3();
  private readonly tmp = new Vector3();

  get mass() { return DRY_MASS + this.fuel; }
  get speed() { return this.vel.length(); }
  get heightAboveGround() { return this.pos.y - groundHeight(this.pos.x, this.pos.z) - GEAR_LENGTH; }
  get afterburner() { return Math.max(0, (this.rpm - AB_GATE) / (1 - AB_GATE)); }
  get stalling() { return !this.onGround && this.alpha > 0.27 && this.speed > 20; }

  /** pitch and bank in radians, heading 0..2π */
  attitude() {
    this.euler.setFromQuaternion(this.quat, 'YXZ');
    const heading = (-this.euler.y + Math.PI * 2) % (Math.PI * 2);
    return { pitch: this.euler.x, bank: -this.euler.z, heading };
  }

  private reset(controls: Controls) {
    this.controls = controls;
    this.rates = { pitch: 0, yaw: 0, roll: 0 };
    this.gear = controls.gearDown ? 1 : 0;
    this.flaps = controls.flaps;
    this.airbrake = 0;
    this.rpm = controls.throttle;
    this.fuel = 3000;
    this.crash = null;
    this.touchdown = null;
    this.airTime = 0;
    this.rest = 0;
  }

  startOnRunway() {
    this.reset({ pitch: 0, roll: 0, throttle: 0, gearDown: true, flaps: 0.5, brake: false });
    this.pos.set(0, GEAR_LENGTH - 0.15, RUNWAY.halfLength - 112);
    this.vel.set(0, 0, 0);
    this.quat.identity();
    this.onGround = true;
  }

  startOnFinal() {
    this.reset({ pitch: 0, roll: 0, throttle: 0.4, gearDown: true, flaps: 1, brake: false });
    const distance = 7000;
    const slope = 0.0524;
    this.pos.set(60, distance * slope + GEAR_LENGTH, RUNWAY.aimZ + distance);
    this.vel.set(0, -82 * slope, -82);
    this.quat.setFromAxisAngle(new Vector3(1, 0, 0), 0.085);
    this.onGround = false;
    this.airTime = 10;
  }

  startInAir() {
    this.reset({ pitch: 0, roll: 0, throttle: 0.6, gearDown: false, flaps: 0, brake: false });
    this.pos.set(-2500, 1500, 9000);
    this.vel.set(0, 0, -190);
    this.quat.setFromAxisAngle(new Vector3(1, 0, 0), 0.02);
    this.onGround = false;
    this.airTime = 10;
  }

  update(dt: number) {
    this.rest += Math.min(dt, 0.1);
    while (this.rest >= STEP && !this.crash) {
      this.step(STEP);
      this.rest -= STEP;
    }
  }

  private step(dt: number) {
    const c = this.controls;
    const V = this.vel.length();

    // Systems
    this.gear = approach(this.gear, c.gearDown ? 1 : 0, dt / 4);
    this.flaps = approach(this.flaps, c.flaps, dt / 3);
    this.airbrake = approach(this.airbrake, c.brake && !this.onGround ? 1 : 0, dt / 0.8);
    this.rpm += ((this.fuel > 0 ? c.throttle : 0) - this.rpm) * dt / 1.3;
    this.fuel = Math.max(0, this.fuel - (0.1 + 0.9 * this.rpm + 3.5 * this.afterburner) * dt);

    // Air data
    const rho = 1.225 * Math.exp(-this.pos.y / 9000);
    const q = 0.5 * rho * V * V;
    this.inv.copy(this.quat).invert();
    this.vb.copy(this.vel).applyQuaternion(this.inv);
    const moving = V > 3;
    this.alpha = moving ? Math.atan2(-this.vb.y, Math.max(-this.vb.z, 0.01)) : 0;
    this.beta = moving ? Math.atan2(this.vb.x, Math.max(-this.vb.z, 0.01)) : 0;
    this.mach = V / (340 - 0.004 * Math.min(this.pos.y, 11000));

    this.fwd.set(0, 0, -1).applyQuaternion(this.quat);
    this.up.set(0, 1, 0).applyQuaternion(this.quat);
    this.right.set(1, 0, 0).applyQuaternion(this.quat);

    // Aerodynamic coefficients
    let cl = 0.12 + 4.0 * this.alpha + 0.42 * this.flaps;
    const over = Math.max(0, Math.abs(this.alpha) - STALL_ALPHA);
    cl *= Math.max(0.3, 1 - over * 4);
    cl = clamp(cl, -1.1, 1.9);
    const waveDrag = 0.045 * clamp((this.mach - 0.88) / 0.17, 0, 1);
    const cd = 0.02 + 0.125 * cl * cl + 0.022 * this.gear + 0.035 * this.flaps
      + 0.07 * this.airbrake + waveDrag + 1.6 * over;

    this.force.set(0, 0, 0);
    if (moving) {
      this.dir.copy(this.vel).divideScalar(V);
      this.force.addScaledVector(this.dir, -q * WING_AREA * cd);
      this.tmp.crossVectors(this.right, this.dir).normalize();
      this.force.addScaledVector(this.tmp, q * WING_AREA * cl);
      this.force.addScaledVector(this.right, -q * WING_AREA * 1.1 * clamp(this.beta, -0.5, 0.5));
    }
    const lapse = Math.pow(rho / 1.225, 0.7);
    const dry = Math.min(this.rpm / AB_GATE, 1);
    const thrust = (this.fuel > 0 ? 2500 : 0) + (DRY_THRUST - 2500) * Math.pow(dry, 1.4)
      + (AB_THRUST - DRY_THRUST) * this.afterburner;
    this.force.addScaledVector(this.fwd, thrust * lapse);

    // Wheels
    const ground = groundHeight(this.pos.x, this.pos.z);
    const squash = ground + GEAR_LENGTH - this.pos.y;
    const m = this.mass;
    const touching = squash > 0 && this.gear > 0.95;
    if (touching) {
      if (!this.onGround && this.airTime > 1) this.land();
      if (this.crash) return;
      const normal = Math.max(0, squash * 785_000 - this.vel.y * 136_000);
      this.force.y += normal;
      const paved = this.onPavement();
      const flatF = this.tmp.set(this.fwd.x, 0, this.fwd.z).normalize();
      const vf = this.vel.x * flatF.x + this.vel.z * flatF.z;
      const mu = (paved ? 0.02 : 0.14) + (c.brake ? 0.42 : 0);
      const roll = Math.min(mu * normal, m * Math.abs(vf) / dt) * Math.sign(vf);
      const sx = -flatF.z, sz = flatF.x;
      const vs = this.vel.x * sx + this.vel.z * sz;
      const side = clamp(vs * m * 8, -0.8 * normal, 0.8 * normal);
      this.force.x -= roll * flatF.x + side * sx;
      this.force.z -= roll * flatF.z + side * sz;
      this.airTime = 0;
      if (!paved && V > 25 && !this.onAirfield()) this.crash = 'offRunway';
    } else {
      this.airTime += dt;
      if (this.pos.y - ground < 1.0) {
        this.crash = this.gear < 0.95 && this.onAirfield() && this.vel.y > -8 ? 'gear' : 'terrain';
        return;
      }
    }
    this.onGround = touching;

    // Felt load factor, before gravity
    this.load += (this.force.dot(this.up) / (m * G) - this.load) * dt * 8;

    this.vel.addScaledVector(this.force, dt / m);
    this.vel.y -= G * dt;
    this.pos.addScaledVector(this.vel, dt);

    this.rotate(dt, V, q);
  }

  private rotate(dt: number, V: number, q: number) {
    const c = this.controls;
    const { pitch, bank } = this.attitude();
    const authority = clamp(q / 2600, 0, 1);
    let qc: number, pc: number, rc: number;

    if (this.onGround) {
      qc = c.pitch * 0.16 * clamp((V - 45) / 20, 0, 1);
      if (c.pitch < 0.15) qc -= pitch * 1.2;
      if (pitch <= 0) qc = Math.max(qc, -pitch * 5);
      if (pitch > 0.21) qc = Math.min(qc, 0);
      pc = -bank * 5;
      rc = c.roll * 0.45 * clamp(V / 6, 0, 1) * clamp(1.05 - V / 70, 0.07, 1);
    } else {
      const maxPitchRate = Math.min(0.36, (7.5 * G) / Math.max(V, 60));
      qc = c.pitch * maxPitchRate * authority;
      if (qc > 0) qc *= clamp((STALL_ALPHA - 0.02 - this.alpha) / 0.08, 0, 1);
      pc = c.roll * 1.6 * authority * (1 - 0.35 * this.gear);

      // Turn coordination: a banked jet keeps turning level, as fly-by-wire jets do.
      const help = clamp((1.75 - Math.abs(bank)) / 0.5, 0, 1) * authority;
      const turn = (G * Math.tan(clamp(bank, -1.15, 1.15)) / Math.max(V, 50)) * help * Math.cos(pitch);
      qc += turn * Math.sin(bank);
      rc = turn * Math.cos(bank);

      // The nose follows the air, and drops when the wing stops flying.
      rc += this.beta * 1.4 * authority;
      if (this.alpha > 0.29) qc -= (this.alpha - 0.29) * 3;
      qc -= (1 - authority) * 0.3 * Math.cos(pitch);
    }

    const k = dt / (this.onGround ? 0.12 : 0.2);
    this.rates.pitch += (qc - this.rates.pitch) * k;
    this.rates.roll += (pc - this.rates.roll) * k;
    this.rates.yaw += (rc - this.rates.yaw) * k;

    this.dq.set(this.rates.pitch * dt / 2, -this.rates.yaw * dt / 2, -this.rates.roll * dt / 2, 1);
    this.quat.multiply(this.dq).normalize();
  }

  private land() {
    const { bank, pitch } = this.attitude();
    const sinkRate = -this.vel.y;
    if (!this.onAirfield()) this.crash = 'terrain';
    else if (sinkRate > 6) this.crash = 'hard';
    else if (Math.abs(bank) > 0.3) this.crash = 'bank';
    else if (pitch < -0.05) this.crash = 'nose';
    // After a bounce the hardest contact counts.
    if (!this.touchdown || sinkRate > this.touchdown.sinkRate) {
      this.touchdown = { sinkRate, bank, speed: this.speed, x: this.pos.x, z: this.pos.z };
    }
  }

  onPavement() {
    return Math.abs(this.pos.x) < RUNWAY.halfWidth + 3 && Math.abs(this.pos.z) < RUNWAY.halfLength + 60;
  }

  private onAirfield() {
    return Math.abs(this.pos.x) < 160 && Math.abs(this.pos.z) < RUNWAY.halfLength + 500;
  }
}

export interface LandingScore { total: number; sink: number; centre: number; zone: number }

/** 0..100: half for softness, the rest for the centre line and the touchdown zone. */
export function scoreLanding(t: Touchdown): LandingScore {
  const sink = Math.round(50 * clamp(1 - (t.sinkRate - 0.8) / 4.2, 0, 1));
  const centre = Math.round(25 * clamp(1 - (Math.abs(t.x) - 2) / 18, 0, 1));
  const zone = Math.round(25 * clamp(1 - (Math.abs(t.z - RUNWAY.aimZ) - 120) / 900, 0, 1));
  return { total: sink + centre + zone, sink, centre, zone };
}

export function clamp(x: number, a: number, b: number) { return Math.min(b, Math.max(a, x)); }

function approach(x: number, target: number, step: number) {
  return x < target ? Math.min(target, x + step) : Math.max(target, x - step);
}
