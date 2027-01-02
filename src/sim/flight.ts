import { Euler, Quaternion, Vector3 } from 'three';
import { PLANES, type FlightSpec } from '../planes';
import { PARKING, blocked, paved } from './field';
import { RUNWAY, drawnHeight, groundHeight } from './terrain-height';

/**
 * Flight model of a single-engine jet, in SI units. What differs between aircraft is in planes.ts.
 * Body axes: +x right wing, +y up, -z nose. World: +y up, heading 0 is -z.
 *
 * Forces (lift, drag, thrust, side force, wheels) are integrated for real. Rotation is
 * rate-commanded, like a fly-by-wire jet: the stick asks for a rate, and the air speed
 * decides how much of it the jet can deliver.
 */
const G = 9.81;
const SLAT = 0.42;
const smooth = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const FIELD_ELEVATION = 669;
export const AB_GATE = 0.92;
export const GEAR_LENGTH = 2.0;
/** Half the height of a main wheel */
const TYRE = 0.38;
const STEP = 1 / 120;
/** kg */
const BOMB = 920;

export const KNOTS = 1.94384;
export const FEET = 3.28084;

export interface Controls {
  /** -1 nose down .. 1 nose up */
  pitch: number;
  /** -1 left .. 1 right */
  roll: number;
  /** -1 nose to the left .. 1 to the right: the pedals */
  yaw: number;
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
  /** From the far end of the runway, which has its own touchdown marks */
  south?: boolean;
  /** Speed against the jet's usual approach speed */
  fast: number;
  /** Metres a second at which this jet's legs still take the ground softly */
  soft?: number;
  /** The nose was so high that the tail scraped the runway */
  tail?: boolean;
}

export type CrashReason = 'terrain' | 'hard' | 'gear' | 'bank' | 'nose' | 'offRunway' | 'grass' | 'bridge' | 'building';

/** So much of the jet's tilt the springs of the legs take up, the wheels staying on the ground */
export const GIVE = (pitch: number, bank: number) => ({ pitch: clamp(pitch, -0.032, 0.007), bank: clamp(bank, -0.035, 0.035) });

/** How fast the air swings the nose round to the path: radians a second for each metre a second. By judgement, near what a fighter does at 100 m/s. */
const SWING = 0.021;
/** What ends a landing without breaking the jet to pieces: it slides on */
const SLIDES: CrashReason[] = ['grass', 'offRunway', 'gear', 'bank', 'nose', 'hard'];

/** The trial with a dead engine: how far out and how high it begins, in metres, and how fast */
export const GLIDE = { far: 9500, height: 1450, speed: 130 };

/** Seconds of fuel for the engines under negative load */
export const FEED = 10;

export class Flight {
  spec: FlightSpec = PLANES.f16.flight;
  pos = new Vector3();
  vel = new Vector3();
  quat = new Quaternion();
  /** pitch up, yaw right, roll right (rad/s) */
  rates = { pitch: 0, yaw: 0, roll: 0 };

  controls: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 0, gearDown: true, flaps: 0, brake: false };
  gear = 1;
  flaps = 0;
  airbrake = 0;
  rpm = 0;
  /** Seconds that fuel has been sprayed into the burner */
  private catching = 0;
  fuel = 3000;
  /** How far each engine has been started, 0 cold to 1 idling. With one engine both numbers are the same. */
  spool: [number, number] = [1, 1];
  starting = false;
  /** Current for the screens: 0 without a generator, 1 when they are awake */
  power = 1;
  /** The gear doors were torn at speed: the wheels stay out until the next flight. */
  gearJammed = false;
  /** Where the control surfaces stand now, in radians. Positive turns a trailing edge down. */
  surfaces = { flap: 0, aileron: 0, elevator: 0, rudder: 0, slat: 0 };
  /** What the bent leading edge gives in lift, 0 to SLAT */
  private bow = 0;
  /** How far the wheels are pushed up into the legs, in metres. */
  strut = 0;

  alpha = 0;
  beta = 0;
  load = 1;
  mach = 0;
  /** Air speed as the instruments show it, in m/s. Lower than the true speed where the air is thin. */
  indicated = 0;
  /** Air density in kg/m3. */
  density = 1.15;
  onGround = false;
  private ahead = false;
  /** Seconds since the last alarm of ground ahead: advice to go lower waits for a while after it */
  warned = 99;
  /** Seconds since the last stall in which the jet still falls nose down: what comes after it is a dive that has to be ended */
  fell = 99;
  private lookout = 0;
  airTime = 0;
  crash: CrashReason | null = null;
  touchdown: Touchdown | null = null;

  private time = 0;
  /** Where in the uneven air a flight begins, so that no two are alike */
  phase = 0;
  /** The engine has failed for good: the jet only glides. Its generator is driven by the air, so the screens stay on. */
  flameout = false;
  /**
   * Seconds of negative load so far. The feed tank holds fuel for about ten of them, then the engines run dry: the F-15E's manual and a card of a
   * Marine fighter squadron both allow 10 s, the card with 10 s between two such spells. That the thrust fades to idle and comes back by itself is a choice.
   */
  drained = 0;
  /** No fuel reaches the engines, because the jet has hung upside down for too long */
  starved = false;
  /** Bombs under the wings: their weight, their drag, and a slower roll */
  stores = 0;
  /** Missiles aboard: kilograms, and how many of them hang outside in the air */
  cargo = 0; rails = 0;
  /** How far the doors of the weapon bays stand open, 0 to 1 each, added up: the air tears at them and roars in the hollow. Strength by judgement. */
  doors = 0;
  /** Steady wind 10 m above the runway, m/s: where the air moves to. */
  readonly breeze = new Vector3();
  /** Rain on the runway: the tyres hold less */
  wet = false;
  /** How uneven the air of this weather is, 1 on a clear day; and how deep the jet is inside a cloud, 0 to 1 */
  unrest = 1; cloud = 0;
  /** The tail drags along the runway */
  scraping = false;
  private overspeed = 0;
  /** Angle between the nose and the path over the ground, positive when sliding right */
  private skid = 0;
  /** What the wing carries this moment, in g, and how much more one radian of angle to the air would add */
  private carried = 1; private perAngle = 20;
  private readonly gust = new Vector3();
  private readonly wind = new Vector3();
  private readonly fwd = new Vector3();
  readonly up = new Vector3();
  private readonly right = new Vector3();
  private readonly euler = new Euler();
  private readonly inv = new Quaternion();
  private readonly dq = new Quaternion();
  private readonly vb = new Vector3();
  private readonly dir = new Vector3();
  /** All that the air and the engine push, without the weight */
  readonly force = new Vector3();
  private readonly tmp = new Vector3();

  get mass() { return this.spec.dryMass + this.fuel + this.stores * BOMB + this.cargo; }
  get speed() { return this.vel.length(); }
  /** Above the ground as it is drawn, so that the jet touches what the eye sees. */
  get heightAboveGround() { return this.pos.y - drawnHeight(this.pos.x, this.pos.z) - (this.gear > 0.95 ? this.reach() : GEAR_LENGTH); }

  /**
   * How far below the middle of the jet its lowest tyre is. With the nose up the main wheels, which stand behind the middle, hang
   * deeper, and in a bank one of them does. `tail`: the same for the tail pipe, which nothing springs.
   */
  private reach(tail = false) {
    const { pitch: real, bank: tilt } = this.attitude(), given = GIVE(real, tilt), pitch = tail ? real : real - given.pitch, bank = tail ? tilt : tilt - given.bank;
    const s = Math.sin(pitch), c = Math.cos(pitch) * Math.cos(bank), { main, side, nose, tail: [far, deep] } = this.spec.feet;
    if (tail) return far * s + deep * c;
    return TYRE + (GEAR_LENGTH - TYRE) * c + Math.max(main * s + side * Math.abs(Math.sin(bank)), nose * s);
  }
  /** What every altimeter shows: metres above the runway, less than nothing over lower ground. On the wheels it is 0. */
  get altitude() { const h = this.pos.y - GEAR_LENGTH; return this.onGround || Math.abs(h) < 0.5 ? 0 : h; }
  /** Sinking fast with the ground a few seconds away, or high ground ahead that only a pull right now still clears */
  get pullUp() { return !this.onGround && ((this.vel.y < -12 && this.heightAboveGround / -this.vel.y < (this.controls.gearDown ? 9 : 5)) || this.ahead); }
  /** 0 to 1 while the burner's fuel is sprayed but does not burn yet: the nozzle opens before the flame comes */
  get primed() { return this.afterburner > 0.02 ? 0 : Math.min(this.catching / 0.7, 1); }
  get afterburner() { return Math.max(0, (this.rpm - AB_GATE) / (1 - AB_GATE)); }
  /** Wheels out, or on their way out, faster than the legs and doors are built for */
  get gearTooFast() { return !this.onGround && !this.gearJammed && this.controls.gearDown && this.indicated > this.spec.gearSpeed; }
  /** Nobody has pressed the start button yet */
  get cold() { return !this.starting && this.spool[0] === 0; }
  get running() { return this.spool[1] === 1; }
  /** Turns of an engine as a share of its idle: the starter drags it round, then the flame takes over. */
  turning(i: 0 | 1) { const t = this.spool[i], k = clamp((t - 0.3) / 0.7, 0, 1); return t < 0.3 ? t * 0.9 : 0.27 + 0.73 * k * k * (3 - 2 * k); }
  /** The same as the dial shows it, in percent */
  turns(i: 0 | 1 = 0) { return 60 * this.turning(i) + 40 * this.rpm; }
  /** The start button */
  /** The engines are shut down and run out */
  stopping = false;
  cut() { this.starting = false; this.stopping = this.spool[0] > 0; }
  ignite() { if (this.cold && this.fuel > 0) this.starting = true; }
  get lowFuel() { return this.fuel < Math.max(this.spec.fuel * 0.15, 700); }
  /** Faster than the airframe is built for */
  get tooFast() { return this.indicated > this.spec.topSpeed; }
  /** Low, slow and sinking with the wheels still folded: everything points to a landing that would be made on the belly */
  get wheelsForgotten() { return !this.onGround && !this.controls.gearDown && this.heightAboveGround < 250 && this.vel.y < -2 && this.indicated < this.spec.approach.speed * 1.25; }
  /** Too slow to fly on: far below the approach speed, or the wing at its limit and hardly carrying the jet. A hard turn at speed is neither. */
  get stalling() {
    // Almost standing still in the air is the deepest stall of all. Only before the first step is there no speed to read.
    return !this.onGround && ((this.speed > 20 && this.alpha > this.spec.maxAlpha - 0.06 && this.load < 1.5)
      || (this.heightAboveGround > 15 && this.time > this.phase && this.indicated < this.spec.approach.speed * 0.75));
  }

  /** pitch and bank in radians, heading 0..2π */
  attitude() {
    this.euler.setFromQuaternion(this.quat, 'YXZ');
    const heading = (-this.euler.y + Math.PI * 2) % (Math.PI * 2);
    return { pitch: this.euler.x, bank: -this.euler.z, heading };
  }

  /** Wind of so many m/s from an angle to the right of the runway's direction, in radians. */
  setWind(speed: number, from: number) { this.breeze.set(-Math.sin(from) * speed, 0, Math.cos(from) * speed); }

  /** The ground slows the wind: about 1.5 times stronger from 500 m up than on the runway. */
  private windAt(height: number) { return Math.pow(clamp(height, 2, 500) / 10, 0.11); }

  /** Lets a flight begin in moving air: the nose points a little into the wind, the path stays straight. */
  private enterWind() {
    const k = this.windAt(this.heightAboveGround), side = this.breeze.x * k, air = -this.vel.z;
    this.indicated = air; // until the first step measures it
    this.vel.z = this.breeze.z * k - Math.sqrt(Math.max(air * air - side * side, 1));
    this.quat.premultiply(this.dq.setFromAxisAngle(this.tmp.set(0, 1, 0), Math.asin(clamp(side / air, -0.5, 0.5))));
  }

  private reset(controls: Controls, fuel = this.spec.startFuel) {
    this.controls = controls;
    this.hurt.fill(0);
    this.rates = { pitch: 0, yaw: 0, roll: 0 }; this.slope.up = this.slope.torn = this.recoil = this.lurch = this.rolled = this.dump = this.cone = this.pulled = this.eased = 0;
    this.gear = controls.gearDown ? 1 : 0;
    this.flaps = controls.flaps;
    this.airbrake = 0;
    this.rpm = controls.throttle; this.catching = controls.throttle > AB_GATE ? 1 : 0;
    this.fuel = fuel;
    this.spool = [1, 1]; this.starting = this.stopping = false; this.power = 1;
    this.gearJammed = this.flameout = this.starved = false; this.drained = 0;
    this.overspeed = 0;
    this.indicated = 0;
    this.crash = null;
    this.ahead = false; this.lookout = 0; this.warned = this.fell = 99;
    this.touchdown = null;
    this.airTime = 0;
    this.time = this.through = this.phase;
    this.stores = this.cargo = this.rails = this.doors = 0;
    this.strut = 0;
    this.bow = 0; this.surfaces = { flap: this.hang(controls.flaps), aileron: 0, elevator: 0, rudder: 0, slat: 0 };
  }

  startOnRunway() {
    this.reset({ pitch: 0, roll: 0, yaw: 0, throttle: 0, gearDown: true, flaps: 0.5, brake: false });
    this.pos.set(0, GEAR_LENGTH - 0.15, RUNWAY.halfLength - 112);
    this.vel.set(0, 0, 0);
    this.quat.identity();
    this.strut = 0.15;
    this.onGround = true;
  }

  /** In front of a shelter, engine off, wheels braked */
  startParked() {
    this.startOnRunway();
    this.controls.brake = true;
    this.pos.x = PARKING.x; this.pos.z = PARKING.z;
    this.quat.setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2);
    this.spool = [0, 0]; this.power = 0;
  }

  startOnFinal(distance = 7000) {
    const { speed, pitch, throttle, fuel } = this.spec.approach;
    this.reset({ pitch: 0, roll: 0, yaw: 0, throttle, gearDown: true, flaps: 1, brake: false }, fuel);
    const slope = 0.0524;
    this.pos.set(distance > 5000 ? 60 : 20, distance * slope + GEAR_LENGTH, RUNWAY.aimZ + distance);
    this.vel.set(0, -speed * slope, -speed);
    this.quat.setFromAxisAngle(new Vector3(1, 0, 0), pitch);
    this.enterWind();
    this.onGround = false;
    this.airTime = 10;
  }

  /** The engine has just stopped, with enough height to reach the runway for whoever does not waste it */
  startGliding() {
    this.reset({ pitch: 0, roll: 0, yaw: 0, throttle: 0, gearDown: false, flaps: 0, brake: false }, this.spec.approach.fuel);
    this.flameout = true; this.rpm = 0.5;
    this.pos.set(180, GLIDE.height, RUNWAY.aimZ + GLIDE.far);
    this.vel.set(0, -6, -GLIDE.speed);
    this.quat.setFromAxisAngle(new Vector3(1, 0, 0), 0.04);
    this.enterWind();
    this.onGround = false;
    this.airTime = 10;
  }

  startInAir(height = 1500, speed = 190, throttle = 0.6) {
    this.reset({ pitch: 0, roll: 0, yaw: 0, throttle, gearDown: false, flaps: 0, brake: false });
    this.pos.set(-2500, height, 9000);
    this.vel.set(0, 0, -speed);
    this.quat.setFromAxisAngle(new Vector3(1, 0, 0), 0.02);
    this.enterWind();
    this.onGround = false;
    this.airTime = 10;
  }

  update(dt: number) {
    // Equal steps that fill the frame exactly, so the motion is as even as the frames are.
    const time = Math.min(dt, 0.5), n = Math.max(1, Math.ceil(time / STEP - 0.05));
    for (let i = 0; i < n && !this.crash; i++) this.step(time / n);
    if ((this.lookout -= time) <= 0) { this.lookout = 0.1; this.ahead = this.blocked(); }
    this.warned = this.pullUp ? 0 : this.warned + time;
    this.fell = this.stalling ? 0 : this.vel.y < -12 || this.fell < 6 ? this.fell + time : 99;
  }

  /**
   * After a landing that went wrong on the airfield the jet does not stand still at once: it ploughs on through the grass or along the
   * runway, dips its nose and swings a little to the side. Returns its speed; 0 when it stands, or when there is nothing left to slide.
   */
  skate(dt: number) {
    if (!this.crash || !SLIDES.includes(this.crash) || this.vel.x ** 2 + this.vel.z ** 2 < 0.2) return 0;
    const V = Math.hypot(this.vel.x, this.vel.z), slow = Math.max(0, V - (this.onPavement() ? 4.2 : 6.5) * Math.min(dt, 0.1)), soft = this.onPavement() ? 0 : 1;
    this.vel.set(this.vel.x * slow / V, 0, this.vel.z * slow / V);
    this.pos.addScaledVector(this.vel, dt); this.time += dt;
    const low = this.crash === 'gear' ? 0.95 : GEAR_LENGTH - (this.crash === 'hard' ? 0.5 : 0.28 * soft), shake = Math.min(V / 40, 1);
    const at = drawnHeight(this.pos.x, this.pos.z) + low + 0.05 * shake * soft * Math.sin(this.time * 17), k = 1 - Math.exp(-dt * 6);
    this.pos.y += (at - this.pos.y) * k;
    const { pitch, bank } = this.attitude(), lean = this.crash === 'bank' ? Math.sign(bank) * 0.12 : 0.02 * soft * shake * Math.sin(this.time * 6);
    this.quat.multiply(this.dq.set((-0.035 * soft + 0.012 * shake * Math.sin(this.time * 13) - pitch) * k / 2, 0.05 * shake * dt * Math.sin(this.phase + 1), -(lean - bank) * k / 2, 1)).normalize();
    return slow;
  }

  /**
   * As the real ground warning does: follows the path a moment further as it bends now, then a firm pull with level wings,
   * and looks whether that path meets the ground. With the wheels out the jet is meant to come near it.
   */
  private blocked() {
    const V = this.vel.length();
    if (this.onGround || this.controls.gearDown || V < 60) return false;
    const { bank } = this.attitude(), jet = this.spec, dt = 0.2;
    let x = this.pos.x, y = this.pos.y, z = this.pos.z, climb = Math.asin(clamp(this.vel.y / V, -1, 1)), course = Math.atan2(this.vel.x, -this.vel.z);
    // How the path bends now, and how hard this speed lets the jet pull
    const pace = Math.max(Math.hypot(this.vel.x, this.vel.z), 1), turn = this.force.x * Math.cos(course) + this.force.z * Math.sin(course);
    const veer = turn / this.mass / pace, lift = this.force.y / this.mass - G, sink = clamp(lift / V, -0.3, 0.3);
    const pull = Math.min(5, jet.maxLoad, 0.5 * this.density * V * V * jet.wingArea * 1.1 / (this.mass * G));
    const react = 1.2 + 0.35 * Math.min(Math.abs(bank), 2.5), room = Math.min(8, this.heightAboveGround * 0.5);
    for (let t = 0; t < 9; t += dt) {
      if (t < react) { climb += sink * dt; course += veer * dt; } else climb = Math.min(climb + Math.max(pull - Math.cos(climb), 0.3) * G / V * dt, Math.max(climb, 0.95));
      x += Math.sin(course) * Math.cos(climb) * V * dt; z -= Math.cos(course) * Math.cos(climb) * V * dt; y += Math.sin(climb) * V * dt;
      if (y - GEAR_LENGTH < drawnHeight(x, z) + room) return true;
    }
    return false;
  }

  private step(dt: number) {
    const c = this.controls, jet = this.spec;
    const V = this.vel.length();

    // Systems
    // Above the gear's limit speed the air holds the doors shut; well above it, it tears open ones.
    if (this.gearJammed) c.gearDown = true;
    this.overspeed = this.gear > 0.3 && this.indicated > jet.gearSpeed * 1.15 ? this.overspeed + dt : 0;
    if (this.overspeed > 3) this.gearJammed = c.gearDown = true;
    if (!(c.gearDown && this.gear < 0.3 && this.indicated > jet.gearSpeed)) this.gear = approach(this.gear, c.gearDown ? 1 : 0, dt / 4);
    // The flaps fold by themselves as speed grows, whatever the switch says.
    const fold = clamp((jet.flapSpeed[1] - this.indicated) / (jet.flapSpeed[1] - jet.flapSpeed[0]), 0, 1);
    this.flaps = approach(this.flaps, c.flaps * fold, dt / 3);
    this.airbrake = approach(this.airbrake, c.brake && V > 15 ? 1 : 0, dt / 0.8);
    // On the wheels with the engine idling the computer turns the surfaces against the wind by itself: drag, and weight on the tyres.
    this.dump = approach(this.dump, jet.dump && this.onGround && this.touchdown && c.throttle < 0.15 && c.pitch < 0.2 && V > 10 ? 1 : 0, dt / 0.6);
    if (this.starting) {
      const twin = jet.engines === 2, s = this.spool, length = twin ? 9 : 13;
      s[0] = Math.min(1, s[0] + dt / length);
      if (!twin) s[1] = s[0]; else if (s[0] === 1) s[1] = Math.min(1, s[1] + dt / length);
      if (this.running) this.starting = false;
    }
    if (this.stopping) { const left = Math.max(0, this.spool[0] - dt / 7); this.spool = [left, left]; this.stopping = left > 0; }
    this.power = approach(this.power, this.turning(0) > 0.55 ? 1 : 0, dt / 1.6);
    // Near idle a turbine gathers speed slowly, and faster the faster it turns: about four seconds from idle to full dry power, as in the
    // F-16's model by Stevens and Lewis. The burner's fuel then needs a moment to catch (NASA: 4.5 s from idle to a strong flame, high up).
    this.drained = clamp(this.drained + (!this.onGround && this.load < -0.1 ? dt : -dt), 0, FEED);
    this.starved = this.drained >= FEED || (this.starved && this.drained > FEED - 1);
    const lever = this.fuel > 0 && this.running && !this.flameout && !this.starved ? c.throttle : 0;
    this.rpm += (lever - this.rpm) * dt / (lever > this.rpm ? 1.15 + 5 * Math.max(0, 0.3 - this.rpm) : 1.3);
    if (lever > AB_GATE && this.catching < 0.7) this.rpm = Math.min(this.rpm, AB_GATE + 0.001);
    this.catching = lever > AB_GATE && this.rpm > AB_GATE - 0.03 ? this.catching + dt : this.rpm > AB_GATE + 0.004 ? 1 : 0;

    // Air data: standard atmosphere, with the airfield 669 m above the sea
    this.time += dt;
    const altitude = this.pos.y + FIELD_ELEVATION;
    const temperature = 288.15 - 0.0065 * Math.min(altitude, 11_000);
    // Above 11 km the air stays equally cold and only gets thinner.
    const rho = 1.225 * Math.pow(temperature / 288.15, 4.256) * Math.exp(-Math.max(0, altitude - 11_000) / 6342);
    this.density = rho;
    const clearance = this.heightAboveGround;
    this.through += dt * clamp(V / 75, 1, 4);
    this.bumps(clearance);
    this.wind.copy(this.vel).sub(this.gust).addScaledVector(this.breeze, -this.windAt(clearance));
    const Va = this.wind.length();
    const q = 0.5 * rho * Va * Va;
    this.inv.copy(this.quat).invert();
    this.vb.copy(this.wind).applyQuaternion(this.inv);
    const moving = V > 3;
    // A jet that slides back tail first has the air along its body again, from behind: no angle, hardly any drag.
    const along = Math.max(this.onGround ? -this.vb.z : Math.abs(this.vb.z), 0.01);
    this.alpha = moving ? Math.atan2(-this.vb.y, along) : 0;
    this.beta = moving ? Math.atan2(this.vb.x, along) : 0;
    this.mach = Va / Math.sqrt(1.4 * 287.05 * temperature);
    // What the speed needle feels: the pressure of the oncoming air, not the speed over the ground.
    const pressure = rho * 287.05 * temperature / 101_325;
    // Air from behind does not press on it at all.
    const ahead = this.onGround ? 1 : clamp(-this.vb.z / Math.max(Va, 1) * 3, 0, 1);
    this.indicated = ahead * 340.29 * Math.sqrt(5 * (Math.pow(pressure * (Math.pow(1 + 0.2 * this.mach ** 2, 3.5) - 1) + 1, 2 / 7) - 1));

    this.fwd.set(0, 0, -1).applyQuaternion(this.quat);
    this.up.set(0, 1, 0).applyQuaternion(this.quat);
    this.right.set(1, 0, 0).applyQuaternion(this.quat);

    // Aerodynamic coefficients
    // Air squeezes together near the speed of sound: more lift per degree, then less beyond it.
    const squeeze = this.mach < 0.9 ? 1 / Math.sqrt(1 - this.mach ** 2 * 0.62) : clamp(1.42 - (this.mach - 0.9) * 1.1, 0.75, 1.42);
    // Within a wing span of the ground the tip vortices are cut short: a cushion before touchdown.
    const near = (16 * Math.max(clearance + 1.9, 0.5) / jet.wingSpan) ** 2, cushion = near / (1 + near);
    // The sharp edges ahead of the wing hold a vortex that keeps lifting at high angles.
    // Past about 26 degrees the flow lets go of the wing: no more lift, a great deal of drag.
    const past = Math.max(0, this.alpha - 0.45), bent = this.alpha - past;
    const strakes = jet.vortexLift * Math.max(0, bent - 0.14);
    let cl = 0.12 + (jet.liftSlope * squeeze * (1 + 0.1 * (1 - cushion))) * bent + strakes + jet.flapLift * this.flaps * (2 - this.flaps) - 0.4 * this.dump + 0.10 * this.bow / SLAT;
    const over = Math.max(0, Math.abs(this.alpha) - jet.maxAlpha);
    cl *= Math.max(0.3, 1 - over * 4) * (1 - 0.8 * past);
    cl = clamp(cl, -1.1, 1.9) * (1 - 0.08 * (this.hurt[1] + this.hurt[2]));
    const rise = clamp((this.mach - jet.dragRise) / 0.2, 0, 1);
    const waveDrag = jet.waveDrag * rise * rise * (3 - 2 * rise) / Math.max(1, 1 + (this.mach - 1.06) * (jet.waveFall ?? 0.6));
    const cd = jet.drag + 0.003 * this.stores + 0.0006 * this.rails + 0.005 * this.doors + (this.gearJammed ? 0.01 : 0) + jet.liftDrag * cushion * cl * cl + 0.022 * this.gear + 0.035 * this.flaps
      + jet.brakeDrag * this.airbrake + (jet.dump ?? 0) * this.dump + waveDrag + 0.012 * (this.hurt[1] + this.hurt[2]) + 0.005 * (this.hurt[0] + this.hurt[3]) + 1.6 * over + 2.2 * past;

    this.carried = q * jet.wingArea * cl / (this.mass * G);
    this.perAngle = q * jet.wingArea * (jet.liftSlope * squeeze + (bent > 0.14 ? jet.vortexLift : 0)) / (this.mass * G);
    this.force.set(0, 0, 0);
    if (moving) {
      this.dir.copy(this.wind).divideScalar(Math.max(Va, 1));
      this.force.addScaledVector(this.dir, -q * jet.wingArea * cd);
      this.tmp.crossVectors(this.right, this.dir).normalize();
      this.force.addScaledVector(this.tmp, q * jet.wingArea * cl);
      this.force.addScaledVector(this.right, -q * jet.wingArea * 1.1 * clamp(this.beta, -0.5, 0.5));
    }
    // Thin air feeds the engine less. Speed rams some of it back in, most of all high up.
    const sigma = rho / 1.225, thin = Math.max(0, 1 - sigma), M = this.mach;
    const ram = M < 1 ? M * M : 1 + 1.1 * (M - 1) - 0.9 * (M - 1) ** 2;
    const dryLapse = Math.pow(sigma, 1.15) * Math.max(0.2, 1 + (0.75 * thin - 0.05) * ram) * (1 + (jet.cruise ?? 0) * thin * clamp((M - 0.9) / 0.6, 0, 1));
    const wetLapse = Math.pow(sigma, 1.05) * Math.max(0.2, 1 + ((jet.ram?.[0] ?? 0.17) + (jet.ram?.[1] ?? 1.1) * thin) * ram);
    // Less air through the engine, less fuel to burn with it.
    const lit = (this.turning(0) + this.turning(1)) / 2;
    this.fuel = Math.max(0, this.fuel - lit * (jet.burn[0] + jet.burn[1] * this.rpm + jet.burn[2] * this.afterburner) * dryLapse * dt);
    const dry = Math.min(this.rpm / AB_GATE, 1);
    // A dead engine gives nothing at all: it only turns in the wind.
    const military = ((this.fuel > 0 && !this.flameout ? 2500 * lit : 0) + (jet.dryThrust - 2500) * Math.pow(dry, 1.4)) * dryLapse, sound = 1 - 0.3 * this.hurt[3];
    this.force.addScaledVector(this.fwd, (military + (jet.burnerThrust * wetLapse - military) * this.afterburner) * sound);

    if (this.recoil) this.force.addScaledVector(this.fwd, -this.recoil);

    // Wheels
    const ground = drawnHeight(this.pos.x, this.pos.z);
    const press = ground + this.reach() - this.pos.y, squash = Math.max(press, ground + this.reach(true) + 0.12 - this.pos.y);
    const m = this.mass;
    const touching = squash > 0 && this.gear > 0.95;
    if (touching) {
      if (!this.onGround && this.airTime > 1) this.land();
      if (this.crash) return;
      const normal = Math.max(0, (squash * 64.3 - this.vel.y * 11.1) * (jet.dryMass + jet.fuel));
      this.force.y += normal;
      const hard = this.onPavement();
      const flatF = this.tmp.set(this.fwd.x, 0, this.fwd.z).normalize();
      const vf = this.vel.x * flatF.x + this.vel.z * flatF.z;
      // NASA measured 0.44 to 0.47 for tyres on a dry runway, and on a wet one far less, falling with speed; how much less is set by judgement.
      const grip = this.wet ? clamp(0.3 - 0.0022 * Math.abs(vf), 0.13, 0.3) : 0.42, mu = (hard ? 0.02 : 0.14) + (c.brake ? (hard ? grip : 0.2) : 0);
      const roll = Math.min(mu * normal, m * Math.abs(vf) / dt) * Math.sign(vf);
      const sx = -flatF.z, sz = flatF.x;
      const vs = this.vel.x * sx + this.vel.z * sz;
      this.skid = vf > 5 ? Math.atan2(vs, vf) : 0;
      const hold = hard && this.wet ? 0.5 : 0.8, side = clamp(vs * m * 8, -hold * normal, hold * normal);
      this.force.x -= roll * flatF.x + side * sx;
      this.force.z -= roll * flatF.z + side * sz;
      this.drags = roll / (m * G); this.leans = side / (m * G);
      this.airTime = 0;
      if (!hard && V > 25 && !this.onAirfield()) this.crash = 'offRunway';
      if (this.pos.x > 170 && V > 0.5 && (blocked(this.pos.x, this.pos.z, 4.5) || blocked(this.pos.x + flatF.x * 7, this.pos.z + flatF.z * 7, 1.2))) { this.crash = 'building'; return; }
    } else {
      this.airTime += dt;
      if (this.pos.y - ground < 1.0) {
        this.crash = this.gear < 0.95 && this.onAirfield() && this.vel.y > -8 ? 'gear' : 'terrain';
        return;
      }
    }
    this.onGround = touching;
    // On the ground the wheels stay on it exactly; in the air the legs stretch out again.
    if (touching) this.strut = clamp(press, 0, 0.32); else this.strut += (-0.04 - this.strut) * Math.min(1, dt * 25);

    // Felt load factor, before gravity
    this.load += (this.force.dot(this.up) / (m * G) - this.load) * dt * 8;

    this.vel.addScaledVector(this.force, dt / m);
    this.vel.y -= G * dt;
    this.pos.addScaledVector(this.vel, dt);

    this.rotate(dt, V, q);
  }

  /** How rough the wind runs over the ground: in the last few hundred metres it breaks up on trees and houses. Gone on the wheels. */
  private rough = 0;
  /** Uneven air stands in the sky and the jet flies through it: this runs with the distance, and as fast as the time on final approach. */
  private through = 0;
  /** Rougher and calmer stretches, one to three kilometres long */
  private patch = 1;
  /** Light, uneven air: strongest over warm ground and gone high up. Near the ground it is the wind that makes it: a still day is smooth, a windy one is work. */
  private bumps(clearance: number) {
    // Fog and night air lie still, a rain cloud is rough up to its base and beyond, and inside any big cloud the air goes up and down.
    // All of it stays within what forecasters call light, 1.5 to 6 m/s (Bureau of Meteorology); how much for each weather is a guess.
    const t = this.through, k = t * 0.06, p = 0.5 + 0.28 * Math.sin(k + 1) + 0.22 * Math.sin(k * 2.7 + 3);
    this.patch = 1 + (1.5 * p * p - 0.6) * clamp((clearance - 30) / 90, 0, 1); // the last metres before the runway stay as they were
    // Over the roof of the rain, 3,300 m up, the air lies still in the sun.
    const unrest = this.wet ? this.unrest + (0.5 - this.unrest) * clamp((this.pos.y - 3300) / 200, 0, 1) : this.unrest;
    this.patch *= 1 + (unrest - 1) * clamp((clearance - 30) / 90, 0, 1);
    const strength = 0.9 * this.patch * clamp(clearance / 120, 0, 1) * clamp(1.25 - clearance / (2600 * Math.max(1, unrest)), 0.12, 1) + 0.9 * this.cloud;
    this.gust.set(
      Math.sin(t * 0.83 + 1) + 0.5 * Math.sin(t * 2.17),
      Math.sin(t * 1.31) + 0.55 * Math.sin(t * 3.7 + 2) + 0.3 * Math.sin(t * 7.9),
      0.6 * Math.sin(t * 0.57 + 4),
    ).multiplyScalar(strength);
    // A breeze hardly breaks up, a strong wind does. Up and down it is weaker than sideways, and weaker still close to the runway.
    const wind = Math.hypot(this.breeze.x, this.breeze.z), blow = this.rough = this.onGround ? 0 : wind * clamp(wind / 8, 0, 1) * clamp(1.4 - clearance / 350, 0, 1);
    this.hills(clearance);
    this.gust.y += this.wash * 7 * (Math.sin(this.time * 11) + 0.6 * Math.sin(this.time * 17.3 + 1));
    if (!blow) return;
    this.gust.x += blow * 0.2 * (Math.sin(t * 1.13 + 2) + 0.7 * Math.sin(t * 2.9 + 1) * Math.sin(t * 0.37));
    this.gust.y += blow * 0.12 * clamp(clearance / 25, 0.15, 1) * (Math.sin(t * 1.77 + 4) + 0.7 * Math.sin(t * 4.3) * Math.sin(t * 0.53 + 1));
    this.gust.z += blow * 0.18 * (Math.sin(t * 0.91) + 0.6 * Math.sin(t * 2.3 + 3));
  }

  /** What the slopes below do to the wind: how fast it goes up, m/s, and how broken it is behind a ridge, 0 to 1 */
  private slope = { up: 0, torn: 0 };
  /**
   * Wind that meets a mountain has to go up along it, and comes down behind it, torn: close to the ground its rise is the wind times the slope.
   * It fades with height. Over a crest it blows up to twice as strong as on the plain. How quickly it fades and how torn it is, is by judgement.
   */
  private hills(clearance: number) {
    const s = this.slope, near = this.onGround ? 0 : Math.exp(-clearance / 350) * clamp((clearance - 15) / 40, 0, 1), { x, z } = this.pos;
    let up = 0, torn = 0;
    if (near > 0.03) {
      const d = 110, sx = (groundHeight(x + d, z) - groundHeight(x - d, z)) / (2 * d), sz = (groundHeight(x, z + d) - groundHeight(x, z - d)) / (2 * d), steep = Math.hypot(sx, sz);
      // Gentle fields leave the wind alone.
      const k = clamp((steep - 0.06) / 0.12, 0, 1) * Math.min(1, 0.7 / Math.max(steep, 0.01));
      up = (this.breeze.x * sx + this.breeze.z * sz) * 2 * k * near; torn = clamp(-up / 3, 0, 1);
    }
    // The jet meets it over some tens of metres, not at one blow.
    const soon = 1 - Math.exp(-this.speed * 0.016 / 70);
    s.up += (up - s.up) * soon; s.torn += (torn - s.torn) * soon;
    const t = this.through;
    this.gust.y += s.up + s.torn * 1.6 * (Math.sin(t * 2.3) + 0.7 * Math.sin(t * 5.1 + 1)); this.gust.x += s.torn * 1.3 * Math.sin(t * 1.9 + 2);
  }

  /** How far the flaps hang, radians: the first half of the way takes them through three quarters of the angle where they go down far */
  private hang(flaps: number) { const { droop } = this.spec; return droop ? droop * flaps * (2 - flaps) : flaps * 0.35; }

  /** The flight computer moves the surfaces at the speed of real hydraulics. */
  private steer(dt: number, want: { pitch: number; roll: number; yaw: number }, V: number, q: number) {
    const s = this.surfaces, gain = clamp(9000 / Math.max(q, 2500), 0.16, 1.6), step = 1.1 * dt;
    const slow = clamp(1 - q / 9000, 0, 1);
    // The leading edge goes down with the angle to the air and up again with speed: the F-16's own rule, 1.38 a - 9.05 q/p + 1.45
    // degrees (Stevens and Lewis). The F/A-18's reaches 34 degrees at 26 (NASA), which is the same slope; for the other two it is a guess.
    const { lead, trail } = this.spec, deg = this.alpha * 57.3, still = this.onGround && V < 30;
    s.slat = approach(s.slat, still ? -0.03 : clamp((1.38 * deg - 6.3 * this.mach ** 2 + 1.45 + (this.gear > 0.5 ? 5 * this.flaps : 0)) / 57.3, -0.035, lead), 0.3 * dt);
    // The trailing edge helps in the middle of the range and is flat again above 26 degrees (NASA); how much it helps is by judgement.
    const help = this.onGround ? 0 : trail * smooth((deg - 3) / 7) * smooth((26 - deg) / 10) * clamp((0.9 - this.mach) / 0.2, 0, 1);
    s.flap = approach(s.flap, Math.max(this.hang(this.flaps), help), (this.spec.droop ?? 0.35) * 0.9 * dt);
    this.bow = approach(this.bow, clamp(Math.max(this.alpha - 0.05, 0) * 2.2 + (this.gear > 0.5 ? 0.18 * this.flaps : 0) - (this.onGround && V < 30 ? 0.03 : 0), -0.03, SLAT), 0.5 * dt);
    s.aileron = approach(s.aileron, clamp((want.roll * 0.17 + (want.roll - this.rates.roll) * 0.25) * gain, -0.36, 0.36), step);
    // Right roll: the right trailing edge goes up.
    const trim = 0.02 - this.alpha * 0.25 * slow;
    s.elevator = approach(s.elevator, clamp(trim - (want.pitch * 0.55 + (want.pitch - this.rates.pitch) * 0.9) * gain
      - (this.onGround ? this.controls.pitch * 0.3 : 0), -0.42, 0.42), step);
    s.rudder = approach(s.rudder, clamp((want.yaw * 0.5 + (want.yaw - this.rates.yaw)) * gain * (this.onGround ? 1.2 : 0.8), -0.5, 0.5), 1.6 * dt);
  }

  private readonly seen = new Quaternion();
  /**
   * For a jet that is moved along a path instead of flown: its surfaces stand as a flight computer would have set them for the way it
   * turns, and its wing carries the load. They lead the turn a little, because the surface moves first and the jet follows.
   */
  mime(quat: Quaternion, load: number | null, alpha: number, speed: number, dt: number) {
    if (dt <= 0) return;
    const d = this.dq.copy(this.seen).invert().multiply(quat), k = 2 * (d.w < 0 ? -1 : 1) / dt, r = this.rates, now = { pitch: d.x * k, yaw: -d.y * k, roll: -d.z * k };
    this.seen.copy(quat); this.quat.copy(quat);
    // Another jet has taken its place, or it was set down somewhere else: that is not a turn.
    if (Math.abs(now.pitch) > 2 || Math.abs(now.yaw) > 2 || Math.abs(now.roll) > 9) now.pitch = now.yaw = now.roll = r.pitch = r.yaw = r.roll = 0;
    const ease = Math.min(1, dt / 0.08), want = { pitch: 0, yaw: 0, roll: 0 };
    for (const a of ['pitch', 'yaw', 'roll'] as const) { const gain = (now[a] - r[a]) * ease; r[a] += gain; want[a] = r[a] + clamp(gain / dt * 0.15, -1.5, 1.5); }
    want.yaw = 0; // it turns by banking: the yaw of a level turn is no work for the rudder
    r.yaw = 0;
    const held = load ?? clamp(this.up.set(0, 1, 0).applyQuaternion(quat).y + r.pitch * speed / G, -1, 9);
    this.load += (held - this.load) * ease; this.alpha = alpha || 0.03 * this.load;
    this.vel.set(0, 0, -speed).applyQuaternion(quat); this.mach = speed / 320;
    this.steer(dt, want, speed, 0.5 * speed * speed);
  }

  private paced = 0; private gained = 0;
  /**
   * The engine of a jet moved along a path, after `mime`: the thrust that its climb, its gain of speed and the drag of its turn ask for, with
   * an engine that needs its time to answer. Drag from common figures (0.022 without lift, 0.7 of the ideal wing), by judgement.
   */
  labour(speed: number, dt: number) {
    if (dt <= 0) return;
    const s = this.spec, m = s.dryMass + s.startFuel, q = 0.5 * speed * speed, rise = this.vel.y / Math.max(speed, 1);
    const gain = Math.abs(speed - this.paced) > 20 ? 0 : (speed - this.paced) / dt; this.paced = speed; this.gained += (clamp(gain, -8, 8) - this.gained) * Math.min(1, dt / 0.6);
    const drag = 0.022 * q * s.wingArea + (this.load * m * G) ** 2 / (q * 0.7 * Math.PI * s.wingSpan ** 2), need = drag + m * (G * rise + this.gained);
    const want = need <= s.dryThrust ? clamp(need / s.dryThrust, 0.3, 1) * (AB_GATE - 0.01) : AB_GATE + (1 - AB_GATE) * clamp((need - s.dryThrust) / (s.burnerThrust - s.dryThrust), 0.15, 1);
    this.rpm = approach(this.rpm, want, 0.45 * dt);
  }

  /** The most load the wing can give at this moment */
  get most() { return Math.min(this.spec.maxLoad, this.carried + (Math.min(0.45, this.spec.maxAlpha) - this.alpha) * Math.max(this.perAngle, 2)); }

  /** The jet on the springs of its legs: the pull of the tyres on the ground, and how far the nose and the wings have given way to it */
  private drags = 0; private leans = 0;
  private readonly rock = { pitch: 0, bank: 0, dp: 0, db: 0 };
  /** Brakes press the nose down, and it comes up again when they let go or the jet stands. In a turn the jet leans outwards. */
  private sway(dt: number) {
    const r = this.rock, down = clamp(-0.055 * this.drags, -0.028, 0.006), over = clamp(0.075 * this.leans, -0.032, 0.032);
    r.dp += ((down - r.pitch) * 42 - r.dp * 4.2) * dt; r.pitch += r.dp * dt;
    r.db += ((over - r.bank) * 42 - r.db * 4.6) * dt; r.bank += r.db * dt;
  }

  /** How far the surfaces stand against the wind after touchdown, 0 to 1 */
  private dump = 0;
  /** How far the surfaces stand against the wind, by the pilot's air brake or by themselves after touchdown */
  get against() { return Math.max(this.airbrake, this.dump); }
  /** How fast the pedals swing the nose round at a steep angle, radians a second */
  private cone = 0;
  /** What the ailerons ask for by now */
  private rolled = 0;
  private readonly jolt = { pitch: 0, roll: 0, yaw: 0 };
  /**
   * Things that stand out into the air: the wheels while they swing out or in, one leg before the other with the doors open, and the
   * air brake. The jet trembles with them, the more the faster it flies; wheels that hang still leave the final approach as it was. By judgement.
   */
  get dragged() {
    if (this.onGround) return 0;
    const swing = clamp(Math.min(this.gear, 1 - this.gear) * 8, 0, 1);
    return 0.9 * swing * Math.min(this.indicated / 130, 1.2) ** 2 + 0.8 * this.airbrake * Math.min(this.indicated / 220, 1.2) ** 2;
  }
  /** Uneven air also turns the jet a little, quicker the faster it flies through it. Without this it runs as if on rails. */
  private jostle(clearance: number, dt: number) {
    const t = this.time * clamp(this.speed / 160, 0.6, 1.9), k = this.spec.ride!.chop * (this.patch * clamp(clearance / 60, 0, 1) * clamp(1.2 - clearance / 5500, 0.3, 1) + 0.6 * this.cloud + this.rough * 0.2 * clamp(clearance / 30, 0.1, 1) + this.slope.torn + this.dragged + 0.5 * (this.hurt[1] + this.hurt[2]) * Math.min(this.indicated / 220, 1.2) ** 2);
    this.jolt.pitch = k * 0.011 * (Math.sin(t * 5.3 + 1) + 0.7 * Math.sin(t * 8.9) * Math.sin(t * 0.71) + 0.5 * Math.sin(t * 2.3 + 2));
    this.jolt.roll = k * 0.022 * (Math.sin(t * 3.1) + 0.8 * Math.sin(t * 6.7 + 1) * Math.sin(t * 0.47 + 1) + 0.5 * Math.sin(t * 1.3 + 4));
    this.jolt.yaw = k * 0.004 * (Math.sin(t * 2.7 + 3) + 0.6 * Math.sin(t * 6.1));
    // Far beyond the angle where the wing gives up the air tears off it in big lumps, and the jet wallows on them (by judgement).
    const s = this.time, w = clamp((this.alpha - 0.38) / 0.17, 0, 1) * clamp(this.speed / 80, 0, 1) * (1 - this.gear);
    this.jolt.roll += w * 0.075 * (Math.sin(s * 2.6) + 0.7 * Math.sin(s * 4.3 + 2) * Math.sin(s * 0.6));
    this.jolt.pitch += w * 0.024 * (Math.sin(s * 3.3 + 1) + 0.6 * Math.sin(s * 5.9));
    this.jolt.yaw += w * 0.02 * Math.sin(s * 2.1 + 2);
    // The whirls behind a jet grip one wing and then the other; the computer holds against it. Strength by judgement.
    this.jolt.roll += this.lurch; this.lurch *= Math.exp(-dt / 0.3);
    this.jolt.roll += this.wash * 0.6 * (Math.sin(s * 7.3) + 0.6 * Math.sin(s * 12.1 + 1));
    this.jolt.pitch += this.wash * 0.05 * Math.sin(s * 9.7 + 2);
  }

  /** Stirred air behind another jet, or the jet's own after a full circle, 0 to 1: the game says it from outside */
  wash = 0;
  /**
   * How badly the nose, the left wing, the right wing and the tail are torn by rounds, 0 to 1: the game says it from outside. A hole of a fifth of
   * the wing's depth, tried in a wind tunnel, took up to 0.15 of lift and added up to 0.03 of drag (ICAS 2012, paper 273, read from its plots).
   * Seven rounds in one place count as about that here, one as a third of it. What the computer leaves of the roll, and what the engine loses, are guesses.
   */
  readonly hurt = [0, 0, 0, 0];
  /** What the gun pushes back with at this moment, N */
  recoil = 0;
  /** How fast the jet is rolled by a bomb that has just left one wing, radians a second */
  private lurch = 0;
  /**
   * A bomb leaves the right (1) or the left (-1) wing: the jet rolls at once towards the one still hanging on the other side. A pilot who let go
   * one of a pair of 2,000 lb bombs found it more violent than expected (Land, Fly or Die, "Bullets, bombs and rockets"); how much the
   * computer of this jet leaves of it is a guess.
   */
  shed(side: number) { this.stores--; this.lurch = -0.95 * side; }


  /** The easy controls work the stick in this moment: they know themselves how to let go of a load */
  guided = false;
  /** The strongest pull of the last second, and whether the stick has just been let out of it, 0 to 1 */
  private pulled = 0; private eased = 0;
  /**
   * The turning speed of the nose that brings the wing to the load the stick asks for: the bend of the path itself, and on top of it
   * what is still missing in angle to the air. Let go, and the nose gives that angle back instead of drifting on.
   */
  private bend(dt: number, stick: number, hold: number, V: number) {
    const { maxLoad, minLoad, ride, maxAlpha, cone } = this.spec, perG = G / Math.max(V, 60), lean = this.up.y, slope = Math.max(this.perAngle, 2);
    // A firm push after a pull is an order to unload at once.
    const was = this.pulled * (1 - dt / 0.9), sense = Math.sign(was);
    this.pulled = stick * sense > Math.abs(was) || stick * sense < -0.15 || !was || this.guided ? stick : was; this.eased = clamp((Math.abs(this.pulled) - Math.abs(stick)) / 0.06, 0, 1); this.guided = false;
    const most = this.most, least = Math.max(minLoad, this.carried - (this.alpha + 0.2) * slope);
    const level = lean + hold / perG, load = clamp(level + stick * (stick > 0 ? Math.max(most - level, 0) : Math.max(level - least, 0)), minLoad, maxLoad);
    // Held right back while slow, the nose goes on up to the angle the computer allows: the jet brakes on its own wing.
    // Nozzles that steer push the nose much further than the tail alone can.
    // A pedal pushed down with it asks for the turn on the spot, and the F-35 puts its nose up there too.
    const beyond = (maxAlpha > 1 ? 1.2 : 0.3 + (cone ? 0.55 * Math.min(1, Math.abs(this.controls.yaw) * 1.5) : 0)) * clamp((stick - 0.85) / 0.15, 0, 1) * clamp((maxLoad - most) / 3, 0, 1), miss = clamp((load - this.carried) / slope, -0.3, 0.3);
    // Easier out than in, so that the nose does not spring back. Let go after a gentle pull it stays where it was put and the path comes up to it.
    // Pilots call a nose that falls back by up to a quarter of a second's turning exact, and one that falls back further restless (Gibson's
    // rule, as Gawtrey's Cranfield report 9701 gives it). After a hard pull the load goes first, as before.
    return clamp((load - lean) * perG + miss / (miss * this.carried < 0 ? ride!.settle * (1.4 + ride!.hold * this.eased * clamp(1.8 - Math.abs(miss) / 0.1, 0, 1)) : ride!.settle) + beyond, -0.7, 0.7);
  }

  /** 0 to 1: how far the jet is out of its pilot's hands, because it has no speed left or the air comes at it from behind */
  private loose() {
    const Va = this.wind.length();
    return Math.max(clamp((28 - Va) / 10, 0, 1), clamp((this.vb.z / Math.max(Va, 1) + 0.3) * 4, 0, 1));
  }

  private rotate(dt: number, V: number, q: number) {
    const c = this.controls, jet = this.spec;
    const { pitch, bank } = this.attitude();
    // A jet built to land slowly has full command of its nose at that speed: it stays where it is put.
    const authority = clamp(q / Math.min(2600, 0.48 * jet.approach.speed ** 2), 0, 1);
    let qc: number, pc: number, rc: number;

    if (this.onGround) {
      // The nose comes up at the speed this wing needs, sooner in a wind from ahead.
      qc = Math.sign(c.pitch) * Math.abs(c.pitch) ** 0.7 * 0.19 * clamp((this.indicated - jet.approach.speed * 0.6) / 20, 0, 1);
      this.sway(dt);
      const rock = this.rock, high = pitch - rock.pitch;
      if (c.pitch < 0.15) qc -= high * 1.2;
      if (high <= 0) qc = Math.max(qc, -high * 9 + rock.dp); else if (high < 0.01 && qc <= 0) qc = -high * 9 + rock.dp;
      // A moderate pull holds the nose at twelve degrees, where the wing brakes best. A hard one, too early or too long, lays the tail on the runway.
      this.scraping = pitch > jet.tail && V > 15;
      if (pitch > (c.pitch > 0.7 ? jet.tail + 0.004 : 0.21)) qc = Math.min(qc, 0);
      if (this.scraping && this.touchdown) this.touchdown.tail = true;
      // Too slow for the tail to carry the nose: it comes down even with the stick held back.
      if (pitch > 0) qc -= 0.12 * clamp((46 - this.indicated) / 8, 0, 1);
      pc = (rock.bank - bank) * 7 + rock.db;
      rc = clamp(c.roll + c.yaw, -1, 1) * 0.45 * clamp(V / 4.5, 0, 1) * clamp(1.05 - V / 70, 0.07, 1);
      // After a landing with the nose into the wind the tyres swing it round to where the jet is going.
      if (this.touchdown && V > 10) rc += clamp(this.skid * 3, -0.35, 0.35);
    } else {
      this.scraping = false;
      Object.assign(this.rock, { pitch: 0, bank: 0, dp: 0, db: 0 });
      const maxPitchRate = Math.min(0.36, (8 * G) / Math.max(V, 60));
      qc = c.pitch * maxPitchRate * authority;
      if (qc > 0) qc *= clamp((jet.maxAlpha - 0.02 - this.alpha) / 0.08, 0, 1);
      if (qc < 0) qc *= clamp((this.alpha + 0.24) / 0.08, 0, 1);
      const asked = qc;
      pc = c.roll * (jet.roll[0] + jet.roll[1] * clamp((q - 4000) / 8000, 0, 1)) * authority * (1 - 0.5 * this.gear) * (1 - 0.165 * this.stores) * clamp(1.6 - 0.924 * this.alpha / jet.maxAlpha, 0.5, 1)
        // Far beyond the angle where the wing gives up the ailerons have little air to work with (by judgement).
        * (1 - 0.6 * clamp((this.alpha - 0.6) / 0.25, 0, 1));

      // Turn coordination: a banked jet keeps turning level, as fly-by-wire jets do.
      const steep = jet.cone ? clamp((this.alpha - 0.42) / 0.14, 0, 1) * (1 - this.gear) : 0;
      const help = clamp((1.75 - Math.abs(bank)) / 0.5, 0, 1) * authority * (1 - steep);
      const turn = (G * Math.tan(clamp(bank, -1.15, 1.15)) / Math.max(V, 50)) * help * Math.cos(pitch);
      qc += turn * Math.sin(bank);
      rc = turn * Math.cos(bank);
      pc -= turn * Math.tan(clamp(pitch, -1.2, 1.2));
      // Beyond that, with the stick let go, the computer holds one g towards the jet's own roof: on its back the nose falls to the ground.
      qc += (1 - this.up.y) * G / Math.max(V, 60) * (1 - help) * authority * (1 - Math.min(Math.abs(c.pitch) * 2, 1));
      // With the wheels out the nose stays where it is put, which is what a landing needs.
      if (jet.ride) {
        const k = (1 - this.gear) * authority;
        let free = this.bend(dt, c.pitch, qc - asked, V);
        if (free > 0) free *= clamp((jet.maxAlpha - 0.02 - this.alpha) / 0.08, 0, 1);
        qc += (free - qc) * k;
      }
      // The computer trims for a steady path only up to about twenty degrees: beyond that the nose stays up only while the stick is
      // held back, and comes down by itself when it is let go. So letting go is the way out of a stall.
      const kept = 0.36 + Math.max(jet.maxAlpha - 0.36, 0) * clamp(c.pitch / 0.5, 0, 1);
      if (this.alpha > kept) qc = Math.min(qc, Math.max((kept - this.alpha) * 1.6, -0.35) * authority * (1 - this.gear));
      // Pedals: the nose goes aside until the air pushes it back. It takes a little roll with it.
      rc += c.yaw * 0.3 * clamp(9000 / Math.max(q, 1), 0.25, 1) * authority * (1 + ((jet.pedal ?? 1.8) - 1) * clamp((this.alpha - 0.24) / 0.14, 0, 1));
      pc += c.yaw * 0.07 * authority;
      // Held far above the angle where the wing gives up, the pedals swing the nose round the way the jet is falling: the pedal turn of the
      // air shows. The nose goes round while the jet sinks almost on the spot.
      // Where the pedals alone give little, stick and pedal to the same side together give all of it.
      const alone = jet.alone ?? 1, joined = c.yaw * c.roll > 0 && alone < 1 ? Math.sign(c.yaw) * Math.min(Math.abs(c.yaw), Math.abs(c.roll)) * Math.max(0, 0.4 - alone) : 0;
      const round = steep * clamp(alone * c.yaw + 0.6 * c.roll + joined, -1, 1) * (jet.cone ?? 0);
      this.cone += (round - this.cone) * Math.min(1, dt / 0.7);
      if (steep || Math.abs(this.cone) > 0.01) {
        const part = Math.max(steep, Math.min(1, Math.abs(this.cone) * 4)), a = clamp(this.alpha, 0, 1.2);
        pc += (this.cone * Math.cos(a) - pc) * part;
        rc += (this.cone * Math.sin(a) * (1 - authority) + this.beta * 1.4 * (1 - authority) - rc) * part;
      }
      // At its limit the wing does not let go evenly: one side drops first.
      if (this.alpha > jet.maxAlpha - 0.02 && authority < 0.8) pc += Math.sin(this.time * 1.7 + this.phase) * 0.5;
      pc += this.gust.x * 0.012 * authority;

      // The flight computer keeps the load within the airframe's limits, -3 to +9 g.
      const lean = this.up.y, perG = G / Math.max(V, 60);
      const most = clamp(qc, (jet.minLoad * clamp((q - 3000) / 7000, 0, 1) - lean) * perG, (jet.maxLoad - lean) * perG);
      // `bend` has kept those limits already, and may turn the nose faster than the path for a moment.
      qc = jet.ride ? qc + (most - qc) * this.gear : most;

      // In a fast roll with the stick held right back or forward the air comes at the wing from a new side, and the load would run one or two g past
      // the limit. The computer takes the angle back as soon as it does.
      const past = this.carried - clamp(this.carried, jet.minLoad - 0.1, jet.maxLoad + 0.1);
      qc -= clamp(past / Math.max(this.perAngle, 2) / 0.07, -0.6, 0.6);

      // The nose follows the air, and drops when the wing stops flying.
      // Rolling turns the jet about its path, not about its nose, so it does not slide sideways.
      rc += (this.beta * 1.4 + this.rates.roll * Math.tan(clamp(this.alpha, -0.3, 0.9))) * authority;
      if (this.alpha > jet.maxAlpha - 0.04) qc -= Math.min((this.alpha - jet.maxAlpha + 0.04) * 3, 1.2);
      if (this.alpha < -0.26) qc += Math.min(1, (-0.26 - this.alpha) * 3);
      qc -= (1 - authority) * 0.3 * this.up.y;
      // The torn wing carries less and drops, the more the harder the jet pulls. In level flight the computer holds it.
      pc += (this.hurt[2] - this.hurt[1]) * (0.012 + 0.05 * Math.max(0, this.load - 1.5)) * authority;
      if (jet.ride) this.jostle(this.heightAboveGround, dt);
      pc += this.jolt.roll; qc += this.jolt.pitch; rc += this.jolt.yaw;
      rc -= (1 - authority) * 0.3 * this.right.y;
    }

    this.steer(dt, { pitch: qc, roll: pc, yaw: rc }, V, q);
    const loose = this.onGround ? 0 : this.loose(), { pitch: wasPitch, roll: wasRoll, yaw: wasYaw } = this.rates;
    const k = dt / (this.onGround ? 0.12 : jet.answer[1]);
    this.rates.pitch += (qc - this.rates.pitch) * k;
    // The ailerons need a moment to reach out, so a roll gathers way instead of starting at once. To stop it the air helps them: that goes quicker.
    if (this.onGround) { this.rolled = pc; this.rates.roll += (pc - this.rates.roll) * k; } else {
      this.rolled += (pc - this.rolled) * Math.min(1, dt / 0.035);
      this.rates.roll += (this.rolled - this.rates.roll) * dt / jet.answer[0] * (this.rolled * this.rates.roll < this.rates.roll ** 2 ? 1.7 : 1);
    }
    this.rates.yaw += (rc - this.rates.yaw) * k;
    if (loose) {
      // Nothing steers a jet that hangs in the air without speed: it keeps the turn it has. The air, once there is some, swings the nose round
      // to where the jet is going, weakly at first and harder with the square of the speed, and the nose swings past and back like a pendulum.
      const Va = this.wind.length(), push = (SWING * Va) ** 2, bite = (0.05 + 0.7 * SWING * Va) * dt, by = this.vb.y / Math.max(Va, 1), bx = this.vb.x / Math.max(Va, 1);
      // Nozzles that swing up and down turn the jet without any air.
      const jets = jet.steered ? this.rpm ** 2 * clamp((c.pitch * 0.6 - wasPitch) * 2, -1.2, 1.2) : 0;
      this.rates.pitch += (wasPitch + (push * by + jets) * dt - wasPitch * bite - this.rates.pitch) * loose;
      this.rates.yaw += (wasYaw + push * bx * dt - wasYaw * bite - this.rates.yaw) * loose;
      this.rates.roll += (wasRoll - wasRoll * (0.3 * dt + bite) - this.rates.roll) * loose;
    }

    this.dq.set(this.rates.pitch * dt / 2, -this.rates.yaw * dt / 2, -this.rates.roll * dt / 2, 1);
    this.quat.multiply(this.dq).normalize();
  }

  private land() {
    const { bank, pitch } = this.attitude();
    const sinkRate = -this.vel.y, jet = this.spec;
    if (!this.onAirfield()) this.crash = 'terrain';
    // Grass does not carry the narrow wheels of a jet that comes down on it at full weight and speed.
    else if (!this.onRunway()) this.crash = 'grass';
    else if (sinkRate > jet.hard) this.crash = 'hard';
    else if (Math.abs(bank) > 0.3) this.crash = 'bank';
    else if (pitch < -0.05) this.crash = 'nose';
    // After a bounce the hardest contact counts, but another try is a new landing.
    if (!this.touchdown || this.airTime > 8 || sinkRate > this.touchdown.sinkRate) {
      this.touchdown = { sinkRate, bank, speed: this.indicated, x: this.pos.x, z: this.pos.z, fast: this.indicated / this.spec.approach.speed, soft: jet.soft, tail: pitch > jet.tail, south: this.vel.z > 0 };
    }
  }

  onPavement() { return this.onRunway() || paved(this.pos.x, this.pos.z, 1); }

  private onRunway() {
    return Math.abs(this.pos.x) < RUNWAY.halfWidth + 3 && Math.abs(this.pos.z) < RUNWAY.halfLength + 60;
  }

  private onAirfield() {
    return Math.abs(this.pos.x) < 160 && Math.abs(this.pos.z) < RUNWAY.halfLength + 500;
  }
}

export interface LandingScore { total: number; sink: number; centre: number; zone: number; fast: number; tail: number }

/** 0..100: half for softness, the rest for the centre line and the touchdown zone. Too much speed takes up to 40 away: it wears brakes and tyres. A scraped tail costs 20. */
export function scoreLanding(t: Touchdown): LandingScore {
  const sink = Math.round(50 * clamp(1 - (t.sinkRate - (t.soft ?? 0.8)) / 4.2, 0, 1));
  const centre = Math.round(25 * clamp(1 - (Math.abs(t.x) - 2) / 18, 0, 1));
  const zone = Math.round(25 * clamp(1 - (Math.abs((t.south ? -t.z : t.z) - RUNWAY.aimZ) - 120) / 900, 0, 1));
  const fast = Math.round(40 * clamp((t.fast - 1.1) / 0.25, 0, 1));
  const tail = t.tail ? 20 : 0;
  return { total: Math.max(0, sink + centre + zone - fast - tail), sink, centre, zone, fast, tail };
}

export function clamp(x: number, a: number, b: number) { return Math.min(b, Math.max(a, x)); }

function approach(x: number, target: number, step: number) {
  return x < target ? Math.min(target, x + step) : Math.max(target, x - step);
}
